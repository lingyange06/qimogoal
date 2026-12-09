import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  BookOpen,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Database,
  MapPin,
  Pencil,
  Plus,
  X,
} from 'lucide-react';
import type { ExamSubject, PhotoRecord, PlanStore, StudyGoal } from './types';
import {
  createEmptyStore,
  createSeedStore,
  diffDaysBetween,
  FIXED_EXAMS,
  formatChineseDate,
  formatDateKey,
  getDeletedGoalIds,
  loadStore,
  recordDeletedGoalIds,
  saveStore,
  shiftDateKey,
  STORAGE_KEY,
} from './storage';
import { fetchPhotoIndex, uploadPhoto } from './lib/photos';
import { OverviewTab } from './components/OverviewTab';
import { BackupTab } from './components/BackupTab';

type ActiveTab = 'daily' | 'overview' | 'backup';

// 毛概 13 天晚间计划 v2：12/9–12/21，每晚 18:00–19:30，做题为主。
// 每天两章：第一遍 12/9–12/14（只做选择题），第二遍 12/15–12/20（错题+大题框架），12/21 总复习。
// 固定 id，重复点导入也不会重复加；v2 导入时会替换掉旧版计划任务，导完按钮自己消失。
const maogaiPlanId = (date: string) => `maogai-plan-v2-${date.slice(5).replace('-', '')}`;
const MAOGAI_PLAN: { date: string; title: string }[] = [
  { date: '2026-12-09', title: '新学导论+第1章、第2章' },
  { date: '2026-12-10', title: '新学第3章、第4章' },
  { date: '2026-12-11', title: '新学第5章、第6章' },
  { date: '2026-12-12', title: '新学第7章、第8章上·经济' },
  { date: '2026-12-13', title: '新学第8章中·政治、第8章下' },
  { date: '2026-12-14', title: '新学第9+10章、第11章' },
  { date: '2026-12-15', title: '复习导论+第1章、第2章（错题+大题框架）' },
  { date: '2026-12-16', title: '复习第3章、第4章（错题+大题框架）' },
  { date: '2026-12-17', title: '复习第5章、第6章（错题+大题框架）' },
  { date: '2026-12-18', title: '复习第7章、第8章上（错题+大题框架）' },
  { date: '2026-12-19', title: '复习第8章中、第8章下（错题+大题框架）' },
  { date: '2026-12-20', title: '复习第9+10章、第11章（错题+大题框架）' },
  { date: '2026-12-21', title: '总复习：全部错题+39道大题框架' },
];

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function defaultTimeRange(): { start: string; end: string } {
  const now = new Date();
  // 封顶到 22:30 开始：再晚下一个半点就跨到第二天 00:00 了
  const startMins = Math.min(Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30, 1350);
  const endMins = startMins + 60;
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { start: fmt(startMins), end: fmt(endMins) };
}

// 把当天的目标推到云端，供提醒任务和监控看板读取
async function pushTodayGoals(store: PlanStore, todayKey: string): Promise<void> {
  const goals = store.goals
    .filter((g) => g.date === todayKey)
    .map((g) => ({
      id: g.id,
      title: g.title,
      subject: g.subject,
      startTime: g.startTime || '',
      endTime: g.endTime || '',
      completed: g.completed,
    }));
  // 每科的长目标（一段日期，不用精确到小时）：一起同步上去，看板和提醒都能读到
  const longGoals = store.exams.map((e) => ({
    id: e.id,
    subject: e.shortName,
    title: e.longTermGoal || '',
    startDate: e.goalStartDate || '',
    endDate: e.goalEndDate || '',
    targetScore: e.targetScore || '',
  }));
  await fetch('/api/goals-sync', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ date: todayKey, goals, longGoals, updatedAt: new Date().toISOString() }),
  });
}

// 把整个 store 推到云端，供另一份客户端（装好的 App / 浏览器标签页）拉取合并
async function pushFullStore(store: PlanStore): Promise<void> {
  await fetch('/api/store-sync', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      store,
      deletedGoalIds: [...getDeletedGoalIds()],
      updatedAt: new Date().toISOString(),
    }),
  });
}

function formatTimeRange(goal: StudyGoal): string {
  if (goal.startTime && goal.endTime) return `${goal.startTime}–${goal.endTime}`;
  if (goal.startTime) return `${goal.startTime} 开始`;
  if (goal.endTime) return `至 ${goal.endTime} 完成`;
  return '';
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了';
  if (hour < 11) return '早安';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export function App() {
  const [todayKey, setTodayKey] = useState<string>(() => formatDateKey(new Date()));
  const todayKeyRef = useRef(todayKey);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  // PWA 常驻后台过夜再打开：回到前台时重算"今天"，不然新建目标会记到昨天的日期
  useEffect(() => {
    const refreshToday = () => {
      const key = formatDateKey(new Date());
      if (todayKeyRef.current === key) return;
      const prev = todayKeyRef.current;
      todayKeyRef.current = key;
      setTodayKey(key);
      setSelectedDate((sel) => (sel === prev ? key : sel));
    };
    const onVisible = () => {
      if (!document.hidden) refreshToday();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refreshToday);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refreshToday);
    };
  }, []);
  const [activeTab, setActiveTab] = useState<ActiveTab>('daily');
  const [store, setStore] = useState<PlanStore>(() => loadStore(todayKey));

  const subjectPills = useMemo(
    () => (store.exams.length > 0 ? store.exams : FIXED_EXAMS).map((e) => e.shortName),
    [store.exams]
  );

  // Form states for Daily Workspace
  const [goalFilter, setGoalFilter] = useState<string>('全部');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalSubject, setGoalSubject] = useState<string>(subjectPills[0] || '毛概');
  const [defaultRange] = useState(() => defaultTimeRange());
  const [goalStartTime, setGoalStartTime] = useState(defaultRange.start);
  const [goalEndTime, setGoalEndTime] = useState(defaultRange.end);
  const [goalFormError, setGoalFormError] = useState('');

  // Long-term goal detail modal (opened by tapping an exam strip card)
  const [goalDetailExamId, setGoalDetailExamId] = useState<string | null>(null);
  // 长目标编辑（今日学习目标下面的"长目标"板块，点一行打开）
  const [editingLongGoalExamId, setEditingLongGoalExamId] = useState<string | null>(null);
  const [longDraftGoal, setLongDraftGoal] = useState('');
  const [longDraftStart, setLongDraftStart] = useState('');
  const [longDraftEnd, setLongDraftEnd] = useState('');
  const [longDraftScore, setLongDraftScore] = useState('');
  const [longFormError, setLongFormError] = useState('');
  const [detailEditing, setDetailEditing] = useState(false);
  const [detailDraftScore, setDetailDraftScore] = useState('');
  const [detailDraftGoal, setDetailDraftGoal] = useState('');

  // Task photos (Vercel Blob): local goal.photoUrl + shared index from /api/photos
  const [photoIndex, setPhotoIndex] = useState<PhotoRecord[]>([]);
  const [photoIndexError, setPhotoIndexError] = useState<string | null>(null);
  const [uploadingGoalId, setUploadingGoalId] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [pendingDeleteGoal, setPendingDeleteGoal] = useState<StudyGoal | null>(null);
  const longPressTimer = useRef<number | null>(null);
  // 长按 800ms 才弹出删除确认：平时随手点不到，误删不了
  const cancelLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };
  const startLongPress = (e: React.PointerEvent, goal: StudyGoal) => {
    if ((e.target as HTMLElement).closest('button')) return; // 打勾/相机/照片是按钮，不触发
    cancelLongPress();
    longPressTimer.current = window.setTimeout(() => setPendingDeleteGoal(goal), 800);
  };
  const [pendingPhotoGoalId, setPendingPhotoGoalId] = useState<string | null>(null);
  const [expandedPhotoGoalId, setExpandedPhotoGoalId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);


  useEffect(() => {
    saveStore(store);
  }, [store]);

  useEffect(() => {
    let cancelled = false;
    fetchPhotoIndex()
      .then(({ photos, error }) => {
        if (!cancelled) {
          setPhotoIndex(photos);
          setPhotoIndexError(error || null);
        }
      })
      .catch(() => {
        // 索引读不到（比如本地开发没有 /api）就当作没有照片，不阻塞页面
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 整库云端同步：只同步今天的目标根本不够——另一份客户端里以前的目标
  // 永远合不进来。改成整个 store 都走云端：打开、每 3 分钟拉一次整库合并，
  // 改动后 1.5 秒推一次整库。合并只做加法（云端有、本地没有的加进来；
  // 同一条只要有一边打了勾就算打勾；删掉的目标靠删除列表挡住，不会复活；
  // 已有新版计划时旧版计划任务直接丢掉）。本地还是演示数据、云端已有真实
  // 数据时，整库采用云端那份。
  const pullAndMergeFullStore = async () => {
    try {
      const res = await fetch('/api/store-sync');
      if (!res.ok) return;
      const data = await res.json();
      const cloudStore =
        data && typeof data.store === 'object' && data.store !== null ? (data.store as PlanStore) : null;
      if (!cloudStore || !Array.isArray(cloudStore.goals) || !Array.isArray(cloudStore.exams)) {
        // 云端还没有整库：把本地这份传上去当种子
        const s = storeRef.current;
        if (!s.isDemoData) pushFullStore(s).catch(() => {});
        return;
      }
      const cloudDeleted = new Set<string>(
        (Array.isArray(data.deletedGoalIds) ? data.deletedGoalIds : []).filter(
          (x: unknown): x is string => typeof x === 'string'
        )
      );
      recordDeletedGoalIds([...cloudDeleted]);
      const deleted = new Set([...getDeletedGoalIds(), ...cloudDeleted]);
      const now = new Date().toISOString();
      setStore((prev) => {
        if (prev.isDemoData) {
          return { ...cloudStore, isDemoData: false };
        }
        const byId = new Map<string, StudyGoal>();
        for (const g of prev.goals) byId.set(g.id, g);
        for (const cg of cloudStore.goals) {
          if (!cg || typeof cg.id !== 'string' || typeof cg.title !== 'string') continue;
          if (deleted.has(cg.id)) continue;
          const local = byId.get(cg.id);
          if (!local) {
            byId.set(cg.id, {
              id: cg.id,
              date: typeof cg.date === 'string' ? cg.date : todayKeyRef.current,
              title: cg.title,
              subject: typeof cg.subject === 'string' ? cg.subject : '',
              completed: !!cg.completed,
              startTime: typeof cg.startTime === 'string' ? cg.startTime : undefined,
              endTime: typeof cg.endTime === 'string' ? cg.endTime : undefined,
              createdAt: typeof cg.createdAt === 'string' ? cg.createdAt : now,
              ...(Array.isArray((cg as StudyGoal).photoUrls)
                ? { photoUrls: (cg as StudyGoal).photoUrls }
                : {}),
              ...((cg as StudyGoal).photoUrl ? { photoUrl: (cg as StudyGoal).photoUrl } : {}),
            });
          } else if (cg.completed && !local.completed) {
            byId.set(cg.id, { ...local, completed: true });
          }
        }
        let goals = [...byId.values()].filter((g) => !deleted.has(g.id));
        if (goals.some((g) => g.id.startsWith('maogai-plan-v2-'))) {
          goals = goals.filter((g) => !g.id.startsWith('maogai-plan-') || g.id.startsWith('maogai-plan-v2-'));
        }
        const exams = prev.exams.map((e) => {
          const ce = cloudStore.exams.find((x) => x && x.id === e.id);
          if (!ce) return e;
          return {
            ...e,
            longTermGoal: e.longTermGoal || ce.longTermGoal || undefined,
            goalStartDate: e.goalStartDate || ce.goalStartDate || undefined,
            goalEndDate: e.goalEndDate || ce.goalEndDate || undefined,
            targetScore: e.targetScore || ce.targetScore || undefined,
          };
        });
        const next = { ...prev, goals, exams };
        if (
          JSON.stringify(next.goals) === JSON.stringify(prev.goals) &&
          JSON.stringify(next.exams) === JSON.stringify(prev.exams)
        ) {
          return prev;
        }
        return next;
      });
    } catch {
      // 拉失败不打扰使用
    }
  };

  // 同步今日目标到云端：提醒任务和监控 Space 靠它才知道今天的目标和截止时间。
  // 只推当天的目标；示例数据不同步；同步失败不打扰使用。
  // 两条路：改动目标后 1.5 秒推一次，外加每 3 分钟定时推一次兜底（断网漏推也能补上）。
  const storeRef = useRef(store);
  useEffect(() => {
    storeRef.current = store;
  }, [store]);
  const syncTimer = useRef<number | null>(null);
  useEffect(() => {
    if (store.isDemoData) return;
    if (syncTimer.current !== null) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      pushTodayGoals(store, todayKey).catch(() => {
        // 同步失败不打扰使用：3 分钟定时同步会再试
      });
      pushFullStore(store).catch(() => {
        // 整库同步失败不打扰使用：3 分钟定时同步会再试
      });
    }, 1500);
    return () => {
      if (syncTimer.current !== null) window.clearTimeout(syncTimer.current);
    };
  }, [store, todayKey]);
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = storeRef.current;
      if (s.isDemoData) return;
      pullAndMergeFullStore();
      pushTodayGoals(s, todayKeyRef.current).catch(() => {
        // 同步失败不打扰使用，下个 3 分钟再试
      });
      pushFullStore(s).catch(() => {
        // 同步失败不打扰使用，下个 3 分钟再试
      });
    }, 180000);
    return () => window.clearInterval(id);
  }, []);

  // 打开时从云端拉一次整库：另一份客户端的目标立刻合进来
  useEffect(() => {
    pullAndMergeFullStore();
    // 只在打开时跑一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 另一个标签页 / 装好的 App 改了本地数据时，当前页面跟着更新
  // （同源共享 localStorage 才有效；不同浏览器之间靠上面的云端合并）
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      try {
        setStore(loadStore(todayKeyRef.current));
      } catch {
        // 读失败就保持当前状态
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Derived data for selectedDate
  const dayGoals = useMemo(
    () =>
      store.goals
        .filter((g) => g.date === selectedDate)
        .sort((a, b) =>
          (a.startTime || '99:99').localeCompare(b.startTime || '99:99') ||
          a.createdAt.localeCompare(b.createdAt)
        ),
    [store.goals, selectedDate]
  );
  const visibleGoals = useMemo(
    () =>
      goalFilter === '全部'
        ? dayGoals
        : dayGoals.filter((g) => g.subject === goalFilter),
    [dayGoals, goalFilter]
  );
  const completedGoalsCount = dayGoals.filter((g) => g.completed).length;
  const goalProgressPct =
    dayGoals.length > 0 ? Math.round((completedGoalsCount / dayGoals.length) * 100) : 0;

  const sortedExams = useMemo(
    () =>
      [...store.exams]
        .map((e) => ({ ...e, daysLeft: diffDaysBetween(todayKey, e.examDate) }))
        .sort((a, b) => a.examDate.localeCompare(b.examDate)),
    [store.exams, todayKey]
  );

  const nearestExam = useMemo(
    () => sortedExams.find((e) => e.daysLeft >= 0) || null,
    [sortedExams]
  );

  const dateInfo = formatChineseDate(selectedDate);
  const isToday = selectedDate === todayKey;

  const greetingHeadline = useMemo(() => {
    const greet = getTimeGreeting();
    if (!isToday) {
      return `${dateInfo.short}的备考记录。`;
    }
    if (nearestExam) {
      if (nearestExam.daysLeft === 0) {
        return `${greet}，今天是「${nearestExam.shortName}」考试日，沉着应考。`;
      }
      return `${greet}，距离「${nearestExam.shortName}」还有 ${nearestExam.daysLeft} 天。`;
    }
    return `${greet}，三门考试都结束了，好好休息一下。`;
  }, [isToday, dateInfo.short, nearestExam]);

  // Handlers
  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    if (goalStartTime && goalEndTime && goalEndTime <= goalStartTime) {
      setGoalFormError('结束时间要晚于开始时间');
      return;
    }
    setGoalFormError('');
    const nextGoal: StudyGoal = {
      id: uid('goal'),
      date: selectedDate,
      title: goalTitle.trim(),
      subject: goalSubject || subjectPills[0],
      completed: false,
      startTime: goalStartTime || undefined,
      endTime: goalEndTime || undefined,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      isDemoData: false,
      goals: [nextGoal, ...prev.goals],
    }));
    setGoalTitle('');
  };

  // 一键导入毛概晚间计划：只加还没加过的，导入完按钮自己消失
  const [planImportMsg, setPlanImportMsg] = useState('');
  const maogaiPlanMissing = MAOGAI_PLAN.filter(
    (p) => !store.goals.some((g) => g.id === maogaiPlanId(p.date))
  );
  const handleImportMaogaiPlan = () => {
    const missing = maogaiPlanMissing;
    if (missing.length === 0) return;
    const now = new Date().toISOString();
    const toAdd: StudyGoal[] = missing.map((p) => ({
      id: maogaiPlanId(p.date),
      date: p.date,
      title: p.title,
      subject: '毛概',
      completed: false,
      startTime: '18:00',
      endTime: '19:30',
      createdAt: now,
    }));
    // 替换掉旧版计划任务（maogai-plan-*），只保留新版；用户自己加的目标不受影响
    const newIds = new Set(MAOGAI_PLAN.map((p) => maogaiPlanId(p.date)));
    // 被替换掉的旧版任务记进删除列表，免得云端合并时又复活回来
    recordDeletedGoalIds(
      store.goals.filter((g) => g.id.startsWith('maogai-plan-') && !newIds.has(g.id)).map((g) => g.id)
    );
    setStore((prev) => ({
      ...prev,
      isDemoData: false,
      goals: [...toAdd, ...prev.goals.filter((g) => !g.id.startsWith('maogai-plan-') || newIds.has(g.id))],
    }));
    setPlanImportMsg(`已更新为新版计划：${toAdd.length} 条毛概晚间任务，今晚 18:00–19:30 的已经在列表里了`);
    window.setTimeout(() => setPlanImportMsg(''), 8000);
  };

  const handleToggleGoal = (id: string) => {
    setStore((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g)),
    }));
  };

  const handleDeleteGoal = (id: string) => {
    recordDeletedGoalIds([id]);
    setStore((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));
  };

  // Photos for a goal: this phone's own records + the shared index, deduped by URL.
  // The index keeps every upload, so a photo "lost" from the card by an old single-photo
  // save comes back here automatically.
  const photosForGoal = (goal: StudyGoal): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    const add = (u?: string | null) => {
      if (u && !seen.has(u)) {
        seen.add(u);
        out.push(u);
      }
    };
    (goal.photoUrls || []).forEach(add);
    add(goal.photoUrl); // legacy single-photo field
    photoIndex.filter((p) => p.goalId === goal.id).forEach((p) => add(p.url));
    return out;
  };

  const handlePhotoButton = (goalId: string) => {
    setPendingPhotoGoalId(goalId);
    setPhotoError('');
    fileInputRef.current?.click();
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const goalId = pendingPhotoGoalId;
    if (!file || !goalId) return;
    if (uploadingGoalId !== null) return; // 全 App 同一时间只传一张，防共享索引竞态丢照片
    const goal = store.goals.find((g) => g.id === goalId);
    if (!goal) return;
    setUploadingGoalId(goalId);
    setPhotoError('');
    try {
      const entry = await uploadPhoto(file, {
        goalId: goal.id,
        date: goal.date,
        title: goal.title,
        subject: goal.subject,
      });
      const existing = photosForGoal(goal);
      if (!existing.includes(entry.url)) existing.push(entry.url);
      setStore((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goalId ? { ...g, photoUrls: existing, photoUrl: undefined } : g
        ),
      }));
      setPhotoIndex((prev) => [...prev, entry]);
      setExpandedPhotoGoalId(goalId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '照片上传失败';
      setPhotoError(
        msg.includes('Failed to fetch')
          ? '上传接口没通：请确认网站已部署到 Vercel，且 Blob store 已建好并重新部署过'
          : msg
      );
    } finally {
      setUploadingGoalId(null);
    }
  };

  const handleUpdateExam = (
    id: string,
    patch: { targetScore?: string; longTermGoal?: string; goalStartDate?: string; goalEndDate?: string }
  ) => {
    setStore((prev) => ({
      ...prev,
      isDemoData: false,
      exams: prev.exams.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  };

  const detailExam = goalDetailExamId
    ? store.exams.find((e) => e.id === goalDetailExamId) || null
    : null;
  const detailDaysLeft = detailExam ? diffDaysBetween(todayKey, detailExam.examDate) : null;
  const detailStatus =
    detailDaysLeft === null
      ? ''
      : detailDaysLeft > 0
      ? `剩 ${detailDaysLeft} 天`
      : detailDaysLeft === 0
      ? '今日考试'
      : '已结束';
  const openGoalDetail = (exam: ExamSubject) => {
    setGoalDetailExamId(exam.id);
    setDetailEditing(false);
    setDetailDraftScore(exam.targetScore || '');
    setDetailDraftGoal(exam.longTermGoal || '');
  };
  const saveGoalDetail = () => {
    if (!detailExam) return;
    handleUpdateExam(detailExam.id, {
      targetScore: detailDraftScore.trim() || undefined,
      longTermGoal: detailDraftGoal.trim() || undefined,
    });
    setDetailEditing(false);
  };

  // 长目标的状态：没设时间 / X 天后开始 / 进行中还剩 N 天 / 已结束
  const longGoalStatus = (exam: ExamSubject): string => {
    const start = exam.goalStartDate || '';
    const end = exam.goalEndDate || '';
    if (!start && !end) return '未设时间';
    if (start && diffDaysBetween(todayKey, start) > 0) {
      return `${diffDaysBetween(todayKey, start)} 天后开始`;
    }
    if (end && diffDaysBetween(todayKey, end) < 0) return '已结束';
    if (end) return `进行中 · 还剩 ${diffDaysBetween(todayKey, end)} 天`;
    return '进行中';
  };
  const longGoalRange = (exam: ExamSubject): string => {
    const start = exam.goalStartDate || '';
    const end = exam.goalEndDate || '';
    if (start && end) return `${formatChineseDate(start).short}–${formatChineseDate(end).short}`;
    if (start) return `${formatChineseDate(start).short} 开始`;
    if (end) return `至 ${formatChineseDate(end).short} 结束`;
    return '';
  };
  const openLongGoalEditor = (exam: ExamSubject) => {
    setEditingLongGoalExamId(exam.id);
    setLongDraftGoal(exam.longTermGoal || '');
    setLongDraftStart(exam.goalStartDate || '');
    setLongDraftEnd(exam.goalEndDate || '');
    setLongDraftScore(exam.targetScore || '');
    setLongFormError('');
  };
  const saveLongGoal = () => {
    if (!editingLongGoalExamId) return;
    if (longDraftStart && longDraftEnd && longDraftEnd < longDraftStart) {
      setLongFormError('结束日期不能比开始日期早');
      return;
    }
    handleUpdateExam(editingLongGoalExamId, {
      longTermGoal: longDraftGoal.trim() || undefined,
      goalStartDate: longDraftStart || undefined,
      goalEndDate: longDraftEnd || undefined,
      targetScore: longDraftScore.trim() || undefined,
    });
    setEditingLongGoalExamId(null);
  };
  const editingLongGoalExam = editingLongGoalExamId
    ? store.exams.find((e) => e.id === editingLongGoalExamId) || null
    : null;

  return (
    <div className="app-shell">
      {/* Top Shell Bar */}
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand">
            <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#111111" />
              <path
                d="M9.5 10.5H22.5M9.5 16H18.5M9.5 21.5H15.5"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="21.5" cy="21" r="2.5" fill="#ffffff" />
            </svg>
            <span className="brand-name">Plan</span>
            <span className="brand-tag">三科期末冲刺</span>
          </div>

          <nav className="nav-tabs desktop-nav-tabs" aria-label="主导航">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'daily' ? 'active' : ''}`}
              onClick={() => setActiveTab('daily')}
            >
              今日手账
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'overview' ? 'active' : ''}`}
              onClick={() => setActiveTab('overview')}
            >
              备考总览
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'backup' ? 'active' : ''}`}
              onClick={() => setActiveTab('backup')}
            >
              数据备份
            </button>
          </nav>

          {activeTab === 'daily' && (
            <div className="date-nav">
              <button
                type="button"
                className="icon-btn"
                title="前一天"
                onClick={() => setSelectedDate((d) => shiftDateKey(d, -1))}
              >
                <ChevronLeft size={16} />
              </button>
              <input
                type="date"
                className="date-picker-input tabular"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                aria-label="选择日期"
              />
              <button
                type="button"
                className="icon-btn"
                title="后一天"
                onClick={() => setSelectedDate((d) => shiftDateKey(d, 1))}
              >
                <ChevronRight size={16} />
              </button>
              {!isToday && (
                <button type="button" className="today-btn" onClick={() => setSelectedDate(todayKey)}>
                  回到今天
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="main-container">
        {store.isDemoData && activeTab === 'daily' && (
          <div className="demo-strip">
            <span>已为你录入这 3 门期末考试的日程与考场座号；下方示例目标可一键清空。</span>
            <button
              type="button"
              className="demo-strip-btn"
              onClick={() => setStore(createEmptyStore())}
            >
              清空示例目标（保留 3 门考试）
            </button>
          </div>
        )}

        {activeTab === 'overview' ? (
          <OverviewTab todayKey={todayKey} exams={store.exams} goals={store.goals} />
        ) : activeTab === 'backup' ? (
          <BackupTab
            store={store}
            photos={photoIndex}
            photosError={photoIndexError}
            onOpenPhoto={setLightboxUrl}
            onImportStore={(next) => setStore(next)}
            onClearAll={() => setStore(createEmptyStore())}
            onResetDemo={() => setStore(createSeedStore(todayKey))}
          />
        ) : (
          <>
            {/* Editorial Greeting */}
            <section className="greeting-block">
              <h1 className="greeting-title">{greetingHeadline}</h1>
              <div className="greeting-meta">
                <span className="tabular">
                  {dateInfo.full} · {dateInfo.weekday}
                </span>
                <span className="greeting-meta-dot">·</span>
                <span>{isToday ? '毛概 · 离散数学 · 计算机组成原理' : '历史 / 预排日程视图'}</span>
              </div>
            </section>

            <div className="grid-12">
              {/* 3-Exam Schedule & Countdown Strip (4/4/4) */}
              {sortedExams.map((exam) => {
                const examDateInfo = formatChineseDate(exam.examDate);
                const statusLabel =
                  exam.daysLeft > 0
                    ? `剩 ${exam.daysLeft} 天`
                    : exam.daysLeft === 0
                    ? '今日考试'
                    : '已结束';
                const isNearest = exam.id === nearestExam?.id;

                return (
                  <div
                    key={exam.id}
                    className={`col-4 exam-strip-card ${isNearest ? 'nearest' : ''}`}
                    onClick={() => openGoalDetail(exam)}
                    style={{ cursor: 'pointer' }}
                    title="点击查看长期目标"
                  >
                    <div className="exam-strip-top">
                      <span className="exam-strip-name">{exam.shortName}</span>
                      <span
                        className={`subject-pill tabular ${
                          isNearest ? 'ink' : exam.daysLeft <= 7 && exam.daysLeft >= 0 ? 'warn' : ''
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <div className="exam-strip-meta tabular">
                      <span>
                        {examDateInfo.short} {exam.timeRange || ''}
                      </span>
                      <span>·</span>
                      <span>
                        {exam.shortLocation || exam.location}
                        {exam.seatNumber ? ` · ${exam.seatNumber}号` : ''}
                      </span>
                      {exam.targetScore && (
                        <>
                          <span>·</span>
                          <span>目标 {exam.targetScore} 分</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Daily Goals */}
              <section className="col-12 panel">
                <div className="panel-header">
                  <div className="panel-title-group">
                    <h2 className="panel-title">今日学习目标</h2>
                    <span className="count-chip accent tabular">
                      {completedGoalsCount}/{dayGoals.length}
                    </span>
                  </div>
                  <span className="kpi-caption">点选科目快速录入</span>
                </div>

                <div className="progress-track" style={{ marginBottom: 14 }}>
                  <div className="progress-fill" style={{ width: `${goalProgressPct}%` }} />
                </div>

                {photoError && (
                  <div style={{ fontSize: 12, color: '#b3261e', marginBottom: 10 }}>{photoError}</div>
                )}

                {maogaiPlanMissing.length > 0 && (
                  <button
                    type="button"
                    className="ghost-btn"
                    style={{ width: '100%', height: 38, marginBottom: 12 }}
                    onClick={handleImportMaogaiPlan}
                  >
                    导入毛概 13 天晚间计划（12/9–12/21，每晚 18:00–19:30）
                  </button>
                )}
                {planImportMsg && (
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>{planImportMsg}</div>
                )}

                <form className="composer-box" onSubmit={handleAddGoal}>
                  <div className="composer-row">
                    <input
                      className="input-field"
                      placeholder="写下今天要完成的一个目标..."
                      value={goalTitle}
                      onChange={(e) => setGoalTitle(e.target.value)}
                    />
                  </div>
                  <div className="composer-row">
                    <div className="subject-pills-group" role="group" aria-label="选择目标科目">
                      {subjectPills.map((subj) => (
                        <button
                          key={subj}
                          type="button"
                          className={`subject-pick-btn ${goalSubject === subj ? 'active' : ''}`}
                          onClick={() => setGoalSubject(subj)}
                        >
                          {subj}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="composer-row">
                    <input
                      type="time"
                      className="input-field tabular"
                      value={goalStartTime}
                      onChange={(e) => {
                        setGoalStartTime(e.target.value);
                        setGoalFormError('');
                      }}
                      style={{ width: 108 }}
                      title="开始时间"
                      aria-label="开始时间"
                    />
                    <span style={{ fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap' }}>到</span>
                    <input
                      type="time"
                      className="input-field tabular"
                      value={goalEndTime}
                      onChange={(e) => {
                        setGoalEndTime(e.target.value);
                        setGoalFormError('');
                      }}
                      style={{ width: 108 }}
                      title="结束时间"
                      aria-label="结束时间"
                    />
                    <button type="submit" className="primary-btn" style={{ marginLeft: 'auto' }}>
                      <Plus size={14} /> 添加目标
                    </button>
                  </div>
                  {goalFormError && (
                    <div style={{ fontSize: 12, color: 'var(--negative)', marginTop: 8 }}>
                      {goalFormError}
                    </div>
                  )}
                </form>

                {dayGoals.length > 0 && (
                  <div className="filter-tabs" role="tablist" aria-label="按科目筛选目标">
                    {['全部', ...subjectPills].map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        className={`filter-tab-btn ${goalFilter === tab ? 'active' : ''}`}
                        onClick={() => setGoalFilter(tab)}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                )}

                {visibleGoals.length === 0 ? (
                  <div className="empty-state">
                    {dayGoals.length === 0
                      ? `${dateInfo.short}还没有设定学习目标，点选上方科目写下一条吧。`
                      : `「${goalFilter}」今天暂时没有目标。`}
                  </div>
                ) : (
                  <div className="row-list">
                    {visibleGoals.map((goal) => {
                      const photoUrls = photosForGoal(goal);
                      return (
                      <div
                        key={goal.id}
                        className="row-card"
                        style={{ userSelect: 'none', WebkitTouchCallout: 'none' }}
                        onPointerDown={(e) => startLongPress(e, goal)}
                        onPointerUp={cancelLongPress}
                        onPointerLeave={cancelLongPress}
                        onPointerMove={cancelLongPress}
                        onPointerCancel={cancelLongPress}
                        onContextMenu={(e) => e.preventDefault()}
                      >
                        <div className="row-card-main">
                          <button
                            type="button"
                            className={`check-btn ${goal.completed ? 'checked' : ''}`}
                            onClick={() => handleToggleGoal(goal.id)}
                            aria-label={goal.completed ? '取消完成' : '标记完成'}
                          >
                            {goal.completed && <Check size={12} strokeWidth={2.5} />}
                          </button>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className={`row-text ${goal.completed ? 'done' : ''}`}>
                              {goal.title}
                            </div>
                            <div className="row-meta">
                              <span className="subject-pill ink">{goal.subject}</span>
                              {formatTimeRange(goal) && (
                                <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                  <Clock size={11} /> {formatTimeRange(goal)}
                                </span>
                              )}
                            </div>
                            {photoUrls.length > 0 && (
                              <div style={{ marginTop: 8 }}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedPhotoGoalId(
                                      expandedPhotoGoalId === goal.id ? null : goal.id
                                    )
                                  }
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    width: '100%',
                                    height: 40,
                                    padding: '0 10px',
                                    borderRadius: 10,
                                    border: '1px solid var(--rule)',
                                    background: 'var(--accent-soft)',
                                    color: 'var(--text)',
                                    fontSize: 12,
                                    cursor: 'pointer',
                                  }}
                                >
                                  <img
                                    src={photoUrls[0]}
                                    alt=""
                                    loading="lazy"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                                    }}
                                    style={{
                                      width: 24,
                                      height: 24,
                                      borderRadius: 6,
                                      objectFit: 'cover',
                                      display: 'block',
                                    }}
                                  />
                                  <span style={{ flex: 1, textAlign: 'left' }}>
                                    {photoUrls.length} 张照片
                                  </span>
                                  {expandedPhotoGoalId === goal.id ? (
                                    <ChevronUp size={14} />
                                  ) : (
                                    <ChevronDown size={14} />
                                  )}
                                </button>
                                {expandedPhotoGoalId === goal.id && (
                                  <div
                                    style={{
                                      display: 'grid',
                                      gridTemplateColumns: 'repeat(3, 1fr)',
                                      gap: 8,
                                      marginTop: 8,
                                    }}
                                  >
                                    {photoUrls.map((url, i) => (
                                      <button
                                        key={url}
                                        type="button"
                                        onClick={() => setLightboxUrl(url)}
                                        title="点开看大图"
                                        style={{
                                          padding: 0,
                                          border: 'none',
                                          background: 'none',
                                          cursor: 'pointer',
                                        }}
                                      >
                                        <img
                                          src={url}
                                          alt={`${goal.title}的记录照片 ${i + 1}`}
                                          loading="lazy"
                                          onError={(e) => {
                                            (e.currentTarget as HTMLImageElement).style.display =
                                              'none';
                                          }}
                                          style={{
                                            width: '100%',
                                            aspectRatio: '1',
                                            objectFit: 'cover',
                                            borderRadius: 8,
                                            display: 'block',
                                            border: '1px solid var(--rule)',
                                          }}
                                        />
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                            {uploadingGoalId === goal.id && (
                              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
                                正在上传照片…
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="tiny-icon-btn"
                            title={photoUrls.length > 0 ? '再传一张照片' : '上传照片'}
                            onClick={() => handlePhotoButton(goal.id)}
                            disabled={uploadingGoalId !== null}
                          >
                            <Camera size={14} />
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
                {visibleGoals.length > 0 && (
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--subtle)',
                      textAlign: 'center',
                      marginTop: 10,
                    }}
                  >
                    长按一条目标可以删除它
                  </div>
                )}
              </section>

              {/* Long goals: one per subject, by date range (not by hour) */}
              <section className="col-12 panel">
                <div className="panel-header">
                  <div className="panel-title-group">
                    <h2 className="panel-title">长目标</h2>
                  </div>
                  <span className="kpi-caption">每科一段时间的学习目标，点一行就能改</span>
                </div>
                <div className="row-list">
                  {sortedExams.map((exam) => (
                    <div
                      key={exam.id}
                      className="row-card"
                      style={{ cursor: 'pointer' }}
                      onClick={() => openLongGoalEditor(exam)}
                      title="点击编辑长目标"
                    >
                      <div className="row-main">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                            marginBottom: 4,
                          }}
                        >
                          <span className="subject-pill ink">{exam.shortName}</span>
                          {exam.targetScore && (
                            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                              目标 {exam.targetScore} 分
                            </span>
                          )}
                          <span
                            style={{
                              marginLeft: 'auto',
                              fontSize: 12,
                              color: 'var(--muted)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {longGoalStatus(exam)}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: 14,
                            lineHeight: 1.55,
                            color: exam.longTermGoal ? 'var(--text)' : 'var(--subtle)',
                          }}
                        >
                          {exam.longTermGoal || '还没有设定长期目标，点这里写一个'}
                        </div>
                        {longGoalRange(exam) && (
                          <div
                            className="tabular"
                            style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}
                          >
                            {longGoalRange(exam)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

            </div>
          </>
        )}
      </main>

      {/* Long-term goal detail modal (opened by tapping an exam strip card) */}
      {detailExam && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(17, 17, 17, 0.45)',
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setGoalDetailExamId(null)}
        >
          <div
            className="panel"
            style={{ width: '100%', maxWidth: 480, maxHeight: '85vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={`${detailExam.name}的长期目标`}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, lineHeight: 1.4 }}>{detailExam.name}</h2>
                <span
                  className={`subject-pill tabular ${
                    detailDaysLeft !== null && detailDaysLeft <= 7 && detailDaysLeft >= 0
                      ? 'warn'
                      : detailDaysLeft !== null && detailDaysLeft > 0
                      ? 'ink'
                      : ''
                  }`}
                  style={{ marginTop: 6, display: 'inline-flex' }}
                >
                  {detailStatus}
                </span>
              </div>
              <button
                type="button"
                className="tiny-icon-btn"
                onClick={() => setGoalDetailExamId(null)}
                aria-label="关闭"
              >
                <X size={16} />
              </button>
            </div>

            <div className="row-meta" style={{ marginTop: 12 }}>
              <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Calendar size={12} /> {formatChineseDate(detailExam.examDate).full} (
                {formatChineseDate(detailExam.examDate).weekday})
              </span>
              {detailExam.timeRange && (
                <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={12} /> {detailExam.timeRange}
                </span>
              )}
            </div>
            {(detailExam.location || detailExam.seatNumber) && (
              <div className="row-meta">
                {detailExam.location && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} /> {detailExam.location}
                  </span>
                )}
                {detailExam.seatNumber && (
                  <span className="subject-pill tabular">座号 {detailExam.seatNumber}</span>
                )}
              </div>
            )}

            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--rule)' }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>长期目标</div>
              {detailEditing ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      className="input-field tabular"
                      style={{ width: 120 }}
                      placeholder="目标分数，如 85"
                      value={detailDraftScore}
                      onChange={(e) => setDetailDraftScore(e.target.value)}
                      aria-label="目标分数"
                    />
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>分</span>
                  </div>
                  <input
                    className="input-field"
                    placeholder="长期目标，如：背完 1-8 章，刷完 100 道题"
                    value={detailDraftGoal}
                    onChange={(e) => setDetailDraftGoal(e.target.value)}
                    aria-label="长期复习目标"
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="primary-btn"
                      style={{ height: 32 }}
                      onClick={saveGoalDetail}
                    >
                      保存目标
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      style={{ height: 32 }}
                      onClick={() => setDetailEditing(false)}
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    {detailExam.targetScore && (
                      <span className="subject-pill ink tabular" style={{ marginRight: 8 }}>
                        目标 {detailExam.targetScore} 分
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: 13,
                        color: detailExam.longTermGoal ? 'var(--text)' : 'var(--subtle)',
                      }}
                    >
                      {detailExam.longTermGoal || '还没有设定长期目标'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ghost-btn"
                    style={{ flexShrink: 0 }}
                    onClick={() => setDetailEditing(true)}
                  >
                    <Pencil size={12} /> 编辑目标
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="ghost-btn"
              style={{ marginTop: 16, height: 36, width: '100%', justifyContent: 'center' }}
              onClick={() => setGoalDetailExamId(null)}
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {/* Photo upload input (hidden; camera button triggers it) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handlePhotoFile}
        aria-hidden="true"
      />

      {/* Photo lightbox */}
      {lightboxUrl && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(17, 17, 17, 0.85)',
            zIndex: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="记录照片大图"
            style={{ maxWidth: '100%', maxHeight: '88vh', objectFit: 'contain', borderRadius: 8 }}
          />
          <button
            type="button"
            className="tiny-icon-btn"
            style={{ position: 'absolute', top: 16, right: 16, background: '#ffffff' }}
            onClick={() => setLightboxUrl(null)}
            aria-label="关闭大图"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Long-goal editor */}
      {editingLongGoalExam && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(17, 17, 17, 0.45)',
            zIndex: 70,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setEditingLongGoalExamId(null)}
        >
          <div
            className="panel"
            style={{ width: '100%', maxWidth: 420, maxHeight: '85vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={`${editingLongGoalExam.shortName}的长目标`}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{editingLongGoalExam.shortName} · 长目标</h2>
              <button
                type="button"
                className="tiny-icon-btn"
                onClick={() => setEditingLongGoalExamId(null)}
                aria-label="关闭"
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>这段时间要达成什么</span>
                <textarea
                  className="input-field"
                  rows={3}
                  placeholder="比如：背完 1-8 章，刷完 100 道题"
                  value={longDraftGoal}
                  onChange={(e) => setLongDraftGoal(e.target.value)}
                  style={{ resize: 'vertical' }}
                />
              </label>
              <div style={{ display: 'flex', gap: 10 }}>
                <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  <span style={{ color: 'var(--muted)' }}>开始日期</span>
                  <input
                    type="date"
                    className="input-field tabular"
                    value={longDraftStart}
                    onChange={(e) => {
                      setLongDraftStart(e.target.value);
                      setLongFormError('');
                    }}
                  />
                </label>
                <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  <span style={{ color: 'var(--muted)' }}>结束日期</span>
                  <input
                    type="date"
                    className="input-field tabular"
                    value={longDraftEnd}
                    onChange={(e) => {
                      setLongDraftEnd(e.target.value);
                      setLongFormError('');
                    }}
                  />
                </label>
              </div>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>目标分数（可选）</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className="input-field tabular"
                  placeholder="比如 85"
                  value={longDraftScore}
                  onChange={(e) => setLongDraftScore(e.target.value)}
                  style={{ width: 120 }}
                />
              </label>
              {longFormError && (
                <div style={{ fontSize: 12, color: 'var(--negative)' }}>{longFormError}</div>
              )}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="ghost-btn"
                  style={{ height: 36, padding: '0 16px' }}
                  onClick={() => setEditingLongGoalExamId(null)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="primary-btn"
                  style={{ height: 36, padding: '0 16px' }}
                  onClick={saveLongGoal}
                >
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete goal confirm (only reachable by long-pressing a goal card) */}
      {pendingDeleteGoal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(17, 17, 17, 0.45)',
            zIndex: 70,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setPendingDeleteGoal(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: 14,
              padding: 20,
              width: '100%',
              maxWidth: 320,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>删除这个目标？</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6, marginBottom: 16 }}>
              「{pendingDeleteGoal.title}」删掉就回不来了。它的照片还会留在照片记录里。
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="ghost-btn"
                style={{ height: 36, padding: '0 16px' }}
                onClick={() => setPendingDeleteGoal(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="primary-btn"
                style={{ height: 36, padding: '0 16px', background: 'var(--negative)' }}
                onClick={() => {
                  handleDeleteGoal(pendingDeleteGoal.id);
                  setPendingDeleteGoal(null);
                }}
              >
                删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav className="mobile-bottom-nav" aria-label="移动端主导航">
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'daily' ? 'active' : ''}`}
          onClick={() => setActiveTab('daily')}
        >
          <BookOpen size={18} />
          <span>今日手账</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <BarChart2 size={18} />
          <span>备考总览</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'backup' ? 'active' : ''}`}
          onClick={() => setActiveTab('backup')}
        >
          <Database size={18} />
          <span>数据备份</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
