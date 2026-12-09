import { put, list } from '@vercel/blob';

// 整库同步：装好的 App 和浏览器标签页各存一份本地数据，只同步今天的目标
// 根本不够——另一份里以前的目标永远合不进来。改成整个 store 都走云端：
// 客户端打开、每 3 分钟拉一次整库合并，改动后 1.5 秒推一次整库。
// 云端只是一个载体：合并只做加法，删掉的目标靠 deletedGoalIds 挡住不会复活。
// 依赖 BLOB_READ_WRITE_TOKEN（和照片同一个 Blob store）。

const STORE_PATH = 'plan-store.json';

function sendJson(res, status, body) {
  res
    .status(status)
    .setHeader('content-type', 'application/json')
    .setHeader('access-control-allow-origin', '*')
    .setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
    .setHeader('access-control-allow-headers', 'content-type');
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res
      .status(204)
      .setHeader('access-control-allow-origin', '*')
      .setHeader('access-control-allow-methods', 'GET, POST, OPTIONS')
      .setHeader('access-control-allow-headers', 'content-type');
    res.end();
    return;
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return sendJson(res, 500, { error: 'BLOB_READ_WRITE_TOKEN 未配置' });
  }

  if (req.method === 'GET') {
    try {
      const { blobs } = await list({ prefix: STORE_PATH });
      const found = blobs.find((b) => b.pathname === STORE_PATH);
      if (!found) return sendJson(res, 200, { store: null, deletedGoalIds: [], updatedAt: null });
      const r = await fetch(`${found.url}?v=${Date.now()}`);
      if (!r.ok) throw new Error('整库文件读取失败');
      const data = await r.json();
      const store = data && typeof data.store === 'object' && data.store !== null ? data.store : null;
      return sendJson(res, 200, {
        store,
        deletedGoalIds: Array.isArray(data.deletedGoalIds) ? data.deletedGoalIds.filter((x) => typeof x === 'string') : [],
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
      });
    } catch (e) {
      return sendJson(res, 500, { error: '读取整库失败：' + (e?.message || e) });
    }
  }

  if (req.method === 'POST') {
    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    } catch {
      return sendJson(res, 400, { error: '请求格式不对' });
    }
    const store = body.store;
    if (!store || typeof store !== 'object' || !Array.isArray(store.goals) || !Array.isArray(store.exams)) {
      return sendJson(res, 400, { error: '缺少完整的 store' });
    }
    const goals = store.goals
      .filter((g) => g && typeof g.id === 'string' && typeof g.title === 'string')
      .slice(0, 500);
    const exams = store.exams.filter((e) => e && typeof e.id === 'string').slice(0, 20);
    const deletedGoalIds = (Array.isArray(body.deletedGoalIds) ? body.deletedGoalIds : [])
      .filter((x) => typeof x === 'string')
      .slice(0, 200);
    try {
      await put(
        STORE_PATH,
        JSON.stringify({
          store: { ...store, goals, exams, isDemoData: false },
          deletedGoalIds,
          updatedAt: new Date().toISOString(),
        }),
        {
          access: 'public',
          contentType: 'application/json',
          addRandomSuffix: false,
          allowOverwrite: true,
        }
      );
    } catch (e) {
      return sendJson(res, 500, { error: '整库同步失败：' + (e?.message || e) });
    }
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 405, { error: '只支持 GET / POST' });
}
