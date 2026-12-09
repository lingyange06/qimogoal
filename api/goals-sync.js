import { put, list } from '@vercel/blob';

// 今日目标同步：手机上的 Plan 每改一次目标就把当天的目标推到这里，
// 定时提醒任务和监控 Space 都读这个文件才知道今天有什么目标、几点截止。
// 依赖 BLOB_READ_WRITE_TOKEN（和照片同一个 Blob store）。

const SYNC_PATH = 'goals-sync.json';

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
      const { blobs } = await list({ prefix: SYNC_PATH });
      const found = blobs.find((b) => b.pathname === SYNC_PATH);
      if (!found) return sendJson(res, 200, { date: null, goals: [] });
      const r = await fetch(`${found.url}?v=${Date.now()}`);
      if (!r.ok) throw new Error('同步文件读取失败');
      const data = await r.json();
      return sendJson(res, 200, {
        date: typeof data.date === 'string' ? data.date : null,
        goals: Array.isArray(data.goals) ? data.goals : [],
        longGoals: Array.isArray(data.longGoals) ? data.longGoals : [],
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
      });
    } catch (e) {
      return sendJson(res, 500, { error: '读取今日目标失败：' + (e?.message || e) });
    }
  }

  if (req.method === 'POST') {
    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    } catch {
      return sendJson(res, 400, { error: '请求格式不对' });
    }
    if (typeof body.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      return sendJson(res, 400, { error: '缺少日期' });
    }
    if (!Array.isArray(body.goals)) {
      return sendJson(res, 400, { error: '缺少目标列表' });
    }
    const goals = body.goals
      .filter((g) => g && typeof g.id === 'string' && typeof g.title === 'string')
      .slice(0, 100)
      .map((g) => ({
        id: g.id,
        title: g.title,
        subject: typeof g.subject === 'string' ? g.subject : '',
        startTime: typeof g.startTime === 'string' ? g.startTime : '',
        endTime: typeof g.endTime === 'string' ? g.endTime : '',
        completed: Boolean(g.completed),
      }));
    // 每科长目标：一段日期，不用精确到小时
    const longGoals = Array.isArray(body.longGoals)
      ? body.longGoals
          .filter((g) => g && typeof g.id === 'string')
          .slice(0, 20)
          .map((g) => ({
            id: g.id,
            subject: typeof g.subject === 'string' ? g.subject : '',
            title: typeof g.title === 'string' ? g.title : '',
            startDate: typeof g.startDate === 'string' ? g.startDate : '',
            endDate: typeof g.endDate === 'string' ? g.endDate : '',
            targetScore: typeof g.targetScore === 'string' ? g.targetScore : '',
          }))
      : [];
    try {
      await put(
        SYNC_PATH,
        JSON.stringify({ date: body.date, goals, longGoals, updatedAt: new Date().toISOString() }),
        {
          access: 'public',
          contentType: 'application/json',
          addRandomSuffix: false,
          allowOverwrite: true,
        }
      );
    } catch (e) {
      return sendJson(res, 500, { error: '同步失败：' + (e?.message || e) });
    }
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 405, { error: '只支持 GET / POST' });
}
