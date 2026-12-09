import { put, list } from '@vercel/blob';

// 上传一张任务记录照片：浏览器先在本地压缩好再发过来。
// 依赖 Vercel 后台的环境变量 BLOB_READ_WRITE_TOKEN（建 Blob store 并关联本项目后自动生成）。

const INDEX_PATH = 'photos-index.json';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 压缩后的图一般 < 500KB，5MB 只是安全上限

function sendJson(res, status, body) {
  res.status(status).setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

// 读共享照片索引（所有手机都通过 /api/photos 读它）。
// 只有"索引还不存在"才返回 []；索引存在但读不到/解析失败就抛错，
// 调用方绝不能拿 [] 去覆盖写回，否则一次抖动就能清空整个照片画廊。
async function readIndex() {
  const { blobs } = await list({ prefix: INDEX_PATH });
  const found = blobs.find((b) => b.pathname === INDEX_PATH);
  if (!found) return [];
  const r = await fetch(`${found.url}?v=${Date.now()}`);
  if (!r.ok) throw new Error('索引读取失败');
  let data;
  try {
    data = await r.json();
  } catch {
    throw new Error('索引解析失败');
  }
  return Array.isArray(data.photos) ? data.photos : [];
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: '只支持 POST' });
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return sendJson(res, 500, {
      error: 'BLOB_READ_WRITE_TOKEN 未配置：请先在 Vercel 后台建一个 Blob store 并关联本项目，再重新部署一次',
    });
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  } catch {
    return sendJson(res, 400, { error: '请求格式不对' });
  }
  const { image, goalId, date, title, subject } = body;
  if (typeof image !== 'string' || !image.startsWith('data:image/')) {
    return sendJson(res, 400, { error: '没有收到图片' });
  }
  const match = image.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
  if (!match) {
    return sendJson(res, 400, { error: '图片格式不支持' });
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > MAX_IMAGE_BYTES) {
    return sendJson(res, 413, { error: '图片太大了' });
  }

  const ext = match[1] === 'png' ? 'png' : match[1] === 'webp' ? 'webp' : 'jpg';
  const key = `${date || 'nodate'}-${String(goalId || 'nogoal')}-${Date.now()}.${ext}`;
  let blob;
  try {
    blob = await put(`photos/${key}`, buffer, {
      access: 'public',
      contentType: `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`,
      addRandomSuffix: false,
    });
  } catch (e) {
    return sendJson(res, 500, { error: '存照片失败：' + (e?.message || e) });
  }

  const entry = {
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    goalId: goalId || null,
    date: date || null,
    title: title || '',
    subject: subject || '',
    url: blob.url,
    createdAt: new Date().toISOString(),
  };

  // 追加到共享索引：读改写；按 URL 去重防重复提交，索引只保留最近 1000 条防无限变大
  // （被截掉的老记录只是不在列表里显示，照片文件本身还留在 Blob 里）
  // 写完重读校验：两边同时上传时，后写者可能覆盖先写者，校验不到就重试，最多 3 次
  let indexed = false;
  let lastError = null;
  for (let attempt = 0; attempt < 3 && !indexed; attempt++) {
    try {
      const photos = await readIndex();
      if (!photos.some((p) => p.url === entry.url)) photos.push(entry);
      const capped = photos.slice(-1000);
      await put(INDEX_PATH, JSON.stringify({ photos: capped }), {
        access: 'public',
        contentType: 'application/json',
        addRandomSuffix: false,
        // 索引文件每次都要覆盖旧的：不加 allowOverwrite，第二次上传就会报 "blob already exists"
        allowOverwrite: true,
      });
      const check = await readIndex();
      indexed = check.some((p) => p.url === entry.url);
    } catch (e) {
      lastError = e;
    }
  }
  if (!indexed) {
    return sendJson(res, 500, {
      error: '写索引失败，请重试' + (lastError?.message ? `（${lastError.message}）` : ''),
    });
  }

  return sendJson(res, 200, { url: blob.url, entry });
}
