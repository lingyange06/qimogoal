import { list } from '@vercel/blob';

// 读共享照片索引：任何手机打开网站都调这个接口，看到所有已上传的照片。
// 索引文件 photos-index.json 由 /api/upload 每次上传时更新。

const INDEX_PATH = 'photos-index.json';

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'GET') {
    res.status(405).setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ error: '只支持 GET' }));
    return;
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    res.status(200).setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ photos: [], unconfigured: true }));
    return;
  }
  const { blobs } = await list({ prefix: INDEX_PATH });
  const found = blobs.find((b) => b.pathname === INDEX_PATH);
  if (!found) {
    res.status(200).setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ photos: [] }));
    return;
  }
  const r = await fetch(`${found.url}?v=${Date.now()}`);
  const data = await r.json();
  res.status(200).setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ photos: Array.isArray(data.photos) ? data.photos : [] }));
}
