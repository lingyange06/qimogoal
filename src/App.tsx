import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart2,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ExamSubject, PlanStore, StudyGoal } from './types';
import {
  createEmptyStore,
  createSeedStore,
  diffDaysBetween,
  FIXED_EXAMS,
  formatChineseDate,
  formatDateKey,
  loadStore,
  saveStore,
  shiftDateKey,
} from './storage';
import { OverviewTab } from './components/OverviewTab';
import { BackupTab } from './components/BackupTab';
import { LockScreen } from './components/LockScreen';

type ActiveTab = 'daily' | 'overview' | 'backup';

const SESSION_AUTH_KEY = 'plan_auth_session_v1';
const REMEMBER_AUTH_KEY = 'plan_auth_remember_v1';

function checkInitialUnlocked(): boolean {
  try {
    if (sessionStorage.getItem(SESSION_AUTH_KEY) === '1') return true;
    const raw = localStorage.getItem(REMEMBER_AUTH_KEY);
    if (raw) {
      const expiresAt = Number(raw);
      if (Number.isFinite(expiresAt) && Date.now() < expiresAt) {
        return true;
      }
      localStorage.removeItem(REMEMBER_AUTH_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return false;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function defaultTimeRange(): { start: string; end: string } {
  const now = new Date();
  const startMins = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
  const endMins = startMins + 60;
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { start: fmt(startMins), end: fmt(endMins) };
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
  const [unlocked, setUnlocked] = useState<boolean>(() => checkInitialUnlocked());
  const todayKey = useMemo(() => formatDateKey(new Date()), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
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

  // Long-term goal detail modal (opened by tapping an exam strip card)
  const [goalDetailExamId, setGoalDetailExamId] = useState<string | null>(null);
  const [detailEditing, setDetailEditing] = useState(false);
  const [detailDraftScore, setDetailDraftScore] = useState('');
  const [detailDraftGoal, setDetailDraftGoal] = useState('');


  useEffect(() => {
    saveStore(store);
  }, [store]);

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
    return `${greet}，三门期末科目已就绪，保持每日节奏。`;
  }, [isToday, dateInfo.short, nearestExam]);

  // Handlers
  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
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

  const handleToggleGoal = (id: string) => {
    setStore((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g)),
    }));
  };

  const handleDeleteGoal = (id: string) => {
    setStore((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));
  };

  const handleUpdateExam = (id: string, patch: { targetScore?: string; longTermGoal?: string }) => {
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

  const handleUnlock = (remember7Days: boolean) => {
    try {
      sessionStorage.setItem(SESSION_AUTH_KEY, '1');
      if (remember7Days) {
        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
        localStorage.setItem(REMEMBER_AUTH_KEY, String(Date.now() + sevenDaysMs));
      } else {
        localStorage.removeItem(REMEMBER_AUTH_KEY);
      }
    } catch {
      // Ignore storage errors
    }
    setUnlocked(true);
  };

  const handleLock = () => {
    try {
      sessionStorage.removeItem(SESSION_AUTH_KEY);
      localStorage.removeItem(REMEMBER_AUTH_KEY);
    } catch {
      // Ignore storage errors
    }
    setUnlocked(false);
  };

  if (!unlocked) {
    return <LockScreen onUnlock={handleUnlock} />;
  }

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

          {activeTab === 'daily' ? (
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
              <button
                type="button"
                className="icon-btn"
                title="锁定退出"
                onClick={handleLock}
                aria-label="锁定退出"
              >
                <Lock size={14} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="icon-btn"
              title="锁定退出"
              onClick={handleLock}
              aria-label="锁定退出"
            >
              <Lock size={14} />
            </button>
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
              {sortedExams.map((exam, index) => {
                const examDateInfo = formatChineseDate(exam.examDate);
                const statusLabel =
                  exam.daysLeft > 0
                    ? `剩 ${exam.daysLeft} 天`
                    : exam.daysLeft === 0
                    ? '今日考试'
                    : '已结束';
                const isNearest = index === 0 && exam.daysLeft >= 0;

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
                      onChange={(e) => setGoalStartTime(e.target.value)}
                      style={{ width: 108 }}
                      title="开始时间"
                      aria-label="开始时间"
                    />
                    <span style={{ fontSize: 13, color: 'var(--muted)', whiteSpace: 'nowrap' }}>到</span>
                    <input
                      type="time"
                      className="input-field tabular"
                      value={goalEndTime}
                      onChange={(e) => setGoalEndTime(e.target.value)}
                      style={{ width: 108 }}
                      title="结束时间"
                      aria-label="结束时间"
                    />
                    <button type="submit" className="primary-btn" style={{ marginLeft: 'auto' }}>
                      <Plus size={14} /> 添加目标
                    </button>
                  </div>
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
                    {visibleGoals.map((goal) => (
                      <div key={goal.id} className="row-card">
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
                          </div>
                        </div>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="tiny-icon-btn danger"
                            title="删除目标"
                            onClick={() => handleDeleteGoal(goal.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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
