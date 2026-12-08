import type { QimoGoalStore } from './types';

const STORAGE_KEY = 'qimogoal_store_v1';

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return formatDateKey(dt);
}

export function diffDaysBetween(fromKey: string, toKey: string): number {
  const [y1, m1, d1] = fromKey.split('-').map(Number);
  const [y2, m2, d2] = toKey.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

export function formatChineseDate(dateKey: string): {
  full: string;
  short: string;
  weekday: string;
} {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return {
    full: `${y}年${m}月${d}日`,
    short: `${m}月${d}日`,
    weekday: weekdays[dt.getDay()],
  };
}

export function createSeedStore(todayKey: string): QimoGoalStore {
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const twoDaysAgoKey = shiftDateKey(todayKey, -2);
  const threeDaysAgoKey = shiftDateKey(todayKey, -3);

  return {
    version: 1,
    isDemoData: true,
    exams: [
      {
        id: 'exam-math',
        name: '高等数学（上）',
        examDate: shiftDateKey(todayKey, 16),
        roomOrNote: '重点：中值定理、定积分应用',
        targetScore: '90+',
      },
      {
        id: 'exam-eng',
        name: '大学英语四级 / 期末',
        examDate: shiftDateKey(todayKey, 20),
        roomOrNote: '每天保持 1 篇阅读 + 听力精听',
        targetScore: '85+',
      },
      {
        id: 'exam-cs',
        name: '数据结构与算法',
        examDate: shiftDateKey(todayKey, 24),
        roomOrNote: '树与图遍历、动态规划模板',
        targetScore: '90+',
      },
    ],
    goals: [
      {
        id: 'g-1',
        date: todayKey,
        title: '完成高数第三章中值定理 12 道典型例题',
        subject: '高等数学（上）',
        completed: true,
        estimatedMinutes: 90,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'g-2',
        date: todayKey,
        title: '精听 2 套英语真题长对话并整理生词',
        subject: '大学英语四级 / 期末',
        completed: true,
        estimatedMinutes: 45,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'g-3',
        date: todayKey,
        title: '手写一遍 Dijkstra 与 Prim 算法代码实现',
        subject: '数据结构与算法',
        completed: false,
        estimatedMinutes: 60,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'g-4',
        date: todayKey,
        title: '整理本周高数错题本（泰勒展开部分）',
        subject: '高等数学（上）',
        completed: false,
        estimatedMinutes: 40,
        createdAt: new Date().toISOString(),
      },
    ],
    logs: [
      {
        id: 'l-1',
        date: todayKey,
        content: '复习罗尔定理、拉格朗日定理构造辅助函数的 5 种常见套路，独立完成课后习题 1-12。',
        subject: '高等数学（上）',
        minutes: 95,
        takeaway: '遇到 f\'(x)+g\'(x)f(x) 形式优先联想指数函数构造法。',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'l-2',
        date: todayKey,
        content: '完成 2024 年 6 月听力 Section A/B 精听与跟读，复盘连读失分点。',
        subject: '大学英语四级 / 期末',
        minutes: 50,
        takeaway: '转折词 but / however 后紧跟的句子基本是选项答案所在。',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'l-3',
        date: yesterdayKey,
        content: '梳理二叉树非递归遍历（前序/中序/后序）与层序遍历模板。',
        subject: '数据结构与算法',
        minutes: 110,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'l-4',
        date: twoDaysAgoKey,
        content: '极限计算七种未定式专项训练（洛必达 + 泰勒公式对比）。',
        subject: '高等数学（上）',
        minutes: 130,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'l-5',
        date: threeDaysAgoKey,
        content: '背诵高频写作模板句型 15 句，完成两篇议论文提纲。',
        subject: '大学英语四级 / 期末',
        minutes: 75,
        createdAt: new Date().toISOString(),
      },
    ],
    unfinished: [
      {
        id: 'u-1',
        originDate: yesterdayKey,
        title: '补做线性代数矩阵特征值课后题 3.4 节第 6、8 题',
        subject: '高等数学（上）',
        reason: '昨晚时间不够，特征向量正交化步骤还需再核对',
        resolved: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'u-2',
        originDate: twoDaysAgoKey,
        title: '复盘 KMP 算法 next 数组推导过程',
        subject: '数据结构与算法',
        reason: '前缀后缀最长公共长度边界条件容易写错',
        resolved: false,
        createdAt: new Date().toISOString(),
      },
    ],
    reflections: {
      [todayKey]: {
        date: todayKey,
        note: '上午高数效率很高，建议明天继续保持早上先啃数学硬骨头；晚上数据结构图论代码要动手敲一遍，不能只看书。',
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

export function createEmptyStore(): QimoGoalStore {
  return {
    version: 1,
    isDemoData: false,
    exams: [],
    goals: [],
    logs: [],
    unfinished: [],
    reflections: {},
  };
}

export function loadStore(todayKey: string): QimoGoalStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedStore(todayKey);
      saveStore(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as QimoGoalStore;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.goals)) {
      return createSeedStore(todayKey);
    }
    return {
      version: 1,
      isDemoData: Boolean(parsed.isDemoData),
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      unfinished: Array.isArray(parsed.unfinished) ? parsed.unfinished : [],
      reflections: parsed.reflections && typeof parsed.reflections === 'object' ? parsed.reflections : {},
    };
  } catch {
    return createSeedStore(todayKey);
  }
}

export function saveStore(store: QimoGoalStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
