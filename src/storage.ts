import type { ExamSubject, PlanStore } from './types';

export const STORAGE_KEY = 'plan_store_v2';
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
        startTime: '09:00',
        endTime: '10:00',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'g-2',
        date: todayKey,
        title: '完成离散数学命题逻辑与谓词推理 10 道典型题',
        subject: '离散数学',
        completed: false,
        startTime: '10:30',
        endTime: '11:45',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'g-3',
        date: todayKey,
        title: '复习计组定点原码/补码加减乘除与 IEEE 754 浮点数表示',
        subject: '计算机组成原理',
        completed: false,
        startTime: '14:00',
        endTime: '15:30',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

export function createEmptyStore(): PlanStore {
  return {
    version: 2,
    isDemoData: false,
    exams: FIXED_EXAMS,
    goals: [],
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

// 删掉的目标 id：另一份客户端（装好的 App / 浏览器标签页）还留着它时，
// 会把它推回云端；本地从云端拉回来时要跳过这些 id，免得删掉的目标复活。只记最近 200 个。
const DELETED_GOAL_IDS_KEY = 'plan_deleted_goal_ids_v1';

export function getDeletedGoalIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_GOAL_IDS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function recordDeletedGoalIds(ids: string[]): void {
  try {
    const set = getDeletedGoalIds();
    ids.forEach((id) => set.add(id));
    localStorage.setItem(DELETED_GOAL_IDS_KEY, JSON.stringify([...set].slice(-200)));
  } catch {
    // 记不住也不影响使用
  }
}

// 锁屏密码 hash（每台设备自己设；没有存过时走内置密码，见 LockScreen）
const PASSCODE_HASH_KEY = 'plan_passcode_hash_v1';

export function getStoredPasscodeHash(): string | null {
  try {
    return localStorage.getItem(PASSCODE_HASH_KEY);
  } catch {
    return null;
  }
}

export function setStoredPasscodeHash(hash: string): void {
  try {
    localStorage.setItem(PASSCODE_HASH_KEY, hash);
  } catch {
    // Ignore storage errors
  }
}
