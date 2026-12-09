import type { ExamSubject, PlanStore } from './types';

const STORAGE_KEY = 'plan_store_v2';
const LEGACY_STORAGE_KEY = 'qimogoal_store_v2'; // 旧版数据迁移用，读到后会自动转存到新 key

export const FIXED_EXAMS: ExamSubject[] = [
  {
    id: 'exam-maogai',
    name: '毛泽东思想和中国特色社会主义理论体系概论',
    shortName: '毛概',
    examDate: '2026-12-27',
    timeRange: '14:30-16:30',
    location: '公共教学楼A座408',
    shortLocation: 'A座408',
    seatNumber: '82',
  },
  {
    id: 'exam-discrete',
    name: '离散数学',
    shortName: '离散数学',
    examDate: '2027-01-04',
    timeRange: '14:00-16:00',
    location: '公共教学楼A座407',
    shortLocation: 'A座407',
    seatNumber: '20',
  },
  {
    id: 'exam-arch',
    name: '计算机组成原理',
    shortName: '计算机组成原理',
    examDate: '2027-01-08',
    timeRange: '08:30-10:30',
    location: '公共教学楼A座110',
    shortLocation: 'A座110',
    seatNumber: '118',
  },
];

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

export function createSeedStore(todayKey: string): PlanStore {
  const yesterdayKey = shiftDateKey(todayKey, -1);

  return {
    version: 2,
    isDemoData: true,
    exams: FIXED_EXAMS,
    goals: [
      {
        id: 'g-1',
        date: todayKey,
        title: '整理毛概第 1-4 章核心考点与简答题框架',
        subject: '毛概',
        completed: true,
        estimatedMinutes: 60,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'g-2',
        date: todayKey,
        title: '完成离散数学命题逻辑与谓词推理 10 道典型题',
        subject: '离散数学',
        completed: false,
        estimatedMinutes: 75,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'g-3',
        date: todayKey,
        title: '复习计组定点原码/补码加减乘除与 IEEE 754 浮点数表示',
        subject: '计算机组成原理',
        completed: false,
        estimatedMinutes: 90,
        createdAt: new Date().toISOString(),
      },
    ],
    logs: [
      {
        id: 'l-1',
        date: todayKey,
        content: '背诵并默写毛概前四章重要时间节点与历史意义对照表。',
        subject: '毛概',
        minutes: 65,
        takeaway: '按时间线串联记忆比死记硬背段落效率高很多。',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'l-2',
        date: yesterdayKey,
        content: '梳理计算机组成原理存储系统层次结构与 Cache 地址映射计算题。',
        subject: '计算机组成原理',
        minutes: 100,
        takeaway: '组相联映射的 Tag / Index / Offset 位数切分一定要先看主存块大小。',
        createdAt: new Date().toISOString(),
      },
    ],
    unfinished: [
      {
        id: 'u-1',
        originDate: yesterdayKey,
        title: '补做离散数学图论欧拉图与哈密顿图判定练习题',
        subject: '离散数学',
        reason: '充要条件与必要条件容易混淆，需对照例题再过一遍',
        resolved: false,
        createdAt: new Date().toISOString(),
      },
    ],
    reflections: {
      [todayKey]: {
        date: todayKey,
        note: '距离毛概首场考试还有不到三周，每天保持毛概背诵 + 一门理科刷题的节奏。',
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

export function createEmptyStore(): PlanStore {
  return {
    version: 2,
    isDemoData: false,
    exams: FIXED_EXAMS,
    goals: [],
    logs: [],
    unfinished: [],
    reflections: {},
  };
}

export function loadStore(todayKey: string): PlanStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const legacyRaw = raw ? null : localStorage.getItem(LEGACY_STORAGE_KEY);
    const data = raw ?? legacyRaw;
    if (!data) {
      const seed = createSeedStore(todayKey);
      saveStore(seed);
      return seed;
    }
    const parsed = JSON.parse(data) as PlanStore;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.goals)) {
      return createSeedStore(todayKey);
    }
    const normalized: PlanStore = {
      version: 2,
      isDemoData: Boolean(parsed.isDemoData),
      exams: Array.isArray(parsed.exams) && parsed.exams.length > 0 ? parsed.exams : FIXED_EXAMS,
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      unfinished: Array.isArray(parsed.unfinished) ? parsed.unfinished : [],
      reflections: parsed.reflections && typeof parsed.reflections === 'object' ? parsed.reflections : {},
    };
    if (legacyRaw) {
      // 旧 key 下的数据迁移到新 key，之后不再读旧 key
      saveStore(normalized);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    return normalized;
  } catch {
    return createSeedStore(todayKey);
  }
}

export function saveStore(store: PlanStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
