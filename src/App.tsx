import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart2,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CornerDownRight,
  Database,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  QimoGoalStore,
  StudyGoal,
  StudyLogEntry,
  UnfinishedItem,
} from './types';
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

const SESSION_AUTH_KEY = 'qimogoal_auth_session_v1';
const REMEMBER_AUTH_KEY = 'qimogoal_auth_remember_v1';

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
  const [store, setStore] = useState<QimoGoalStore>(() => loadStore(todayKey));

  const subjectPills = useMemo(
    () => (store.exams.length > 0 ? store.exams : FIXED_EXAMS).map((e) => e.shortName),
    [store.exams]
  );

  // Form states for Daily Workspace
  const [goalFilter, setGoalFilter] = useState<string>('全部');
  const [goalTitle, setGoalTitle] = useState('');
  const [goalSubject, setGoalSubject] = useState<string>(subjectPills[0] || '毛概');
  const [goalMinutes, setGoalMinutes] = useState('45');

  const [logContent, setLogContent] = useState('');
  const [logSubject, setLogSubject] = useState<string>(subjectPills[0] || '毛概');
  const [logMinutes, setLogMinutes] = useState('60');
  const [logTakeaway, setLogTakeaway] = useState('');

  const [unfinishedTitle, setUnfinishedTitle] = useState('');
  const [unfinishedSubject, setUnfinishedSubject] = useState<string>(subjectPills[0] || '毛概');
  const [unfinishedReason, setUnfinishedReason] = useState('');
  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    saveStore(store);
  }, [store]);

  // Derived data for selectedDate
  const dayGoals = useMemo(
    () => store.goals.filter((g) => g.date === selectedDate),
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

  const dayLogs = useMemo(
    () => store.logs.filter((l) => l.date === selectedDate),
    [store.logs, selectedDate]
  );
  const dayTotalMinutes = dayLogs.reduce((sum, l) => sum + l.minutes, 0);
  const dayTotalHours = (dayTotalMinutes / 60).toFixed(1);

  const activeUnfinished = useMemo(
    () =>
      store.unfinished
        .filter((u) => !u.resolved)
        .sort((a, b) => b.originDate.localeCompare(a.originDate)),
    [store.unfinished]
  );

  const resolvedUnfinished = useMemo(
    () =>
      store.unfinished
        .filter((u) => u.resolved)
        .sort((a, b) => (b.resolvedDate || b.originDate).localeCompare(a.resolvedDate || a.originDate))
        .slice(0, 8),
    [store.unfinished]
  );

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
    const mins = parseInt(goalMinutes, 10);
    const nextGoal: StudyGoal = {
      id: uid('goal'),
      date: selectedDate,
      title: goalTitle.trim(),
      subject: goalSubject || subjectPills[0],
      completed: false,
      estimatedMinutes: Number.isFinite(mins) && mins > 0 ? mins : undefined,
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

  const handleDeferGoalToUnfinished = (goal: StudyGoal) => {
    const item: UnfinishedItem = {
      id: uid('unf'),
      originDate: goal.date,
      title: goal.title,
      subject: goal.subject,
      reason: '从当日目标结转',
      resolved: false,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      isDemoData: false,
      goals: prev.goals.filter((g) => g.id !== goal.id),
      unfinished: [item, ...prev.unfinished],
    }));
  };

  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logContent.trim()) return;
    const mins = parseInt(logMinutes, 10);
    const nextLog: StudyLogEntry = {
      id: uid('log'),
      date: selectedDate,
      content: logContent.trim(),
      subject: logSubject || subjectPills[0],
      minutes: Number.isFinite(mins) && mins > 0 ? mins : 30,
      takeaway: logTakeaway.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      isDemoData: false,
      logs: [nextLog, ...prev.logs],
    }));
    setLogContent('');
    setLogTakeaway('');
  };

  const handleDeleteLog = (id: string) => {
    setStore((prev) => ({
      ...prev,
      logs: prev.logs.filter((l) => l.id !== id),
    }));
  };

  const handleAddUnfinished = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unfinishedTitle.trim()) return;
    const nextItem: UnfinishedItem = {
      id: uid('unf'),
      originDate: selectedDate,
      title: unfinishedTitle.trim(),
      subject: unfinishedSubject || subjectPills[0],
      reason: unfinishedReason.trim() || undefined,
      resolved: false,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      isDemoData: false,
      unfinished: [nextItem, ...prev.unfinished],
    }));
    setUnfinishedTitle('');
    setUnfinishedReason('');
  };

  const handlePullUnfinishedToSelectedDate = (item: UnfinishedItem) => {
    const newGoal: StudyGoal = {
      id: uid('goal'),
      date: selectedDate,
      title: item.title,
      subject: item.subject,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({
      ...prev,
      isDemoData: false,
      goals: [newGoal, ...prev.goals],
      unfinished: prev.unfinished.map((u) =>
        u.id === item.id ? { ...u, resolved: true, resolvedDate: selectedDate } : u
      ),
    }));
  };

  const handleToggleUnfinishedResolved = (id: string) => {
    setStore((prev) => ({
      ...prev,
      unfinished: prev.unfinished.map((u) =>
        u.id === id
          ? {
              ...u,
              resolved: !u.resolved,
              resolvedDate: !u.resolved ? selectedDate : undefined,
            }
          : u
      ),
    }));
  };

  const handleDeleteUnfinished = (id: string) => {
    setStore((prev) => ({
      ...prev,
      unfinished: prev.unfinished.filter((u) => u.id !== id),
    }));
  };

  const handleReflectionChange = (note: string) => {
    setStore((prev) => ({
      ...prev,
      isDemoData: false,
      reflections: {
        ...prev.reflections,
        [selectedDate]: {
          date: selectedDate,
          note,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  };

  const currentReflection = store.reflections[selectedDate]?.note || '';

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
              <rect width="32" height="32" rx="8" fill="#1b6e66" />
              <path
                d="M9.5 10.5H22.5M9.5 16H18.5M9.5 21.5H15.5"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="21.5" cy="21" r="2.5" fill="#ffffff" />
            </svg>
            <span className="brand-name">QimoGoal</span>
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
          <OverviewTab
            todayKey={todayKey}
            exams={store.exams}
            goals={store.goals}
            logs={store.logs}
          />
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
                    onClick={() => setActiveTab('overview')}
                    style={{ cursor: 'pointer' }}
                    title={exam.name}
                  >
                    <div className="exam-strip-top">
                      <span className="exam-strip-name">{exam.shortName}</span>
                      <span
                        className={`subject-pill tabular ${
                          isNearest ? 'teal' : exam.daysLeft <= 7 && exam.daysLeft >= 0 ? 'warn' : ''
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
                    </div>
                  </div>
                );
              })}

              {/* 3 KPI Summary Tiles (4/4/4) */}
              <div className="col-4 kpi-tile">
                <div className="kpi-label">当日目标完成</div>
                <div className="kpi-value tabular">
                  {completedGoalsCount} / {dayGoals.length}
                </div>
                <div>
                  <div className="kpi-caption tabular">
                    {dayGoals.length === 0 ? '尚未设定目标' : `达成率 ${goalProgressPct}%`}
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${goalProgressPct}%` }} />
                  </div>
                </div>
              </div>

              <div className="col-4 kpi-tile">
                <div className="kpi-label">当日学习时长</div>
                <div className="kpi-value tabular">{dayTotalHours} h</div>
                <div className="kpi-caption tabular">
                  共 {dayLogs.length} 条记录（{dayTotalMinutes} 分钟）
                </div>
              </div>

              <div className="col-4 kpi-tile">
                <div className="kpi-label">待结转未完成</div>
                <div className="kpi-value tabular">{activeUnfinished.length} 项</div>
                <div className="kpi-caption">
                  {activeUnfinished.length === 0 ? '暂无积压任务' : '可一键移入今日目标'}
                </div>
              </div>

              {/* Left 6 cols: Daily Goals */}
              <section className="col-6 panel">
                <div className="panel-header">
                  <div className="panel-title-group">
                    <h2 className="panel-title">今日学习目标</h2>
                    <span className="count-chip accent tabular">
                      {completedGoalsCount}/{dayGoals.length}
                    </span>
                  </div>
                  <span className="kpi-caption">点选科目快速录入</span>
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
                      type="number"
                      min={5}
                      step={5}
                      className="input-field tabular"
                      value={goalMinutes}
                      onChange={(e) => setGoalMinutes(e.target.value)}
                      style={{ width: 84 }}
                      title="预计用时（分钟）"
                    />
                    <span style={{ fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap' }}>分钟</span>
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
                              <span className="subject-pill teal">{goal.subject}</span>
                              {goal.estimatedMinutes && (
                                <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                  <Clock size={11} /> 预计 {goal.estimatedMinutes} 分钟
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="row-actions">
                          {!goal.completed && (
                            <button
                              type="button"
                              className="ghost-btn"
                              title="暂未完成，移入未完成结转池"
                              onClick={() => handleDeferGoalToUnfinished(goal)}
                            >
                              结转
                            </button>
                          )}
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

              {/* Right 6 cols: Study Log */}
              <section className="col-6 panel">
                <div className="panel-header">
                  <div className="panel-title-group">
                    <h2 className="panel-title">今日学习内容</h2>
                    <span className="count-chip tabular">{dayLogs.length} 条</span>
                  </div>
                  <span className="kpi-caption tabular">累计 {dayTotalMinutes} 分钟</span>
                </div>

                <form className="composer-box" onSubmit={handleAddLog}>
                  <div className="composer-row">
                    <input
                      className="input-field"
                      placeholder="记录刚学完的内容（如：离散图论例题）..."
                      value={logContent}
                      onChange={(e) => setLogContent(e.target.value)}
                    />
                  </div>
                  <div className="composer-row">
                    <input
                      className="input-field"
                      placeholder="核心收获 / 易错点备注（可选）"
                      value={logTakeaway}
                      onChange={(e) => setLogTakeaway(e.target.value)}
                    />
                  </div>
                  <div className="composer-row">
                    <div className="subject-pills-group" role="group" aria-label="选择学习科目">
                      {subjectPills.map((subj) => (
                        <button
                          key={subj}
                          type="button"
                          className={`subject-pick-btn ${logSubject === subj ? 'active' : ''}`}
                          onClick={() => setLogSubject(subj)}
                        >
                          {subj}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="composer-row">
                    <input
                      type="number"
                      min={5}
                      step={5}
                      className="input-field tabular"
                      value={logMinutes}
                      onChange={(e) => setLogMinutes(e.target.value)}
                      style={{ width: 84 }}
                      title="实际学习时长（分钟）"
                    />
                    <span style={{ fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap' }}>分钟</span>
                    <button type="submit" className="primary-btn" style={{ marginLeft: 'auto' }}>
                      <Plus size={14} /> 记录内容
                    </button>
                  </div>
                </form>

                {dayLogs.length === 0 ? (
                  <div className="empty-state">
                    {dateInfo.short}还没有学习内容记录，每学完一段就记一笔，成就感会很直观。
                  </div>
                ) : (
                  <div className="row-list">
                    {dayLogs.map((log) => (
                      <div key={log.id} className="row-card">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="row-text">{log.content}</div>
                          {log.takeaway && (
                            <div
                              style={{
                                marginTop: 6,
                                padding: '6px 10px',
                                background: 'var(--surface)',
                                borderRadius: 8,
                                fontSize: 12,
                                color: 'var(--muted)',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: 6,
                              }}
                            >
                              <CornerDownRight size={13} style={{ marginTop: 2, flexShrink: 0 }} />
                              <span>{log.takeaway}</span>
                            </div>
                          )}
                          <div className="row-meta">
                            <span className="subject-pill">{log.subject}</span>
                            <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Clock size={11} /> {log.minutes} 分钟
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="tiny-icon-btn danger"
                          title="删除记录"
                          onClick={() => handleDeleteLog(log.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Bottom Left 8 cols: Unfinished & Carry-over Pool */}
              <section className="col-8 panel">
                <div className="panel-header">
                  <div className="panel-title-group">
                    <h2 className="panel-title">未完成内容与跨日结转</h2>
                    <span className="count-chip tabular">{activeUnfinished.length} 项待处理</span>
                  </div>
                  {resolvedUnfinished.length > 0 && (
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => setShowResolved((v) => !v)}
                    >
                      {showResolved ? '隐藏已解决' : `查看已解决 (${resolvedUnfinished.length})`}
                    </button>
                  )}
                </div>

                <form className="composer-box" onSubmit={handleAddUnfinished}>
                  <div className="composer-row">
                    <input
                      className="input-field"
                      placeholder="记录今天没来得及完成、或卡住待补的知识点..."
                      value={unfinishedTitle}
                      onChange={(e) => setUnfinishedTitle(e.target.value)}
                    />
                  </div>
                  <div className="composer-row">
                    <div className="subject-pills-group" role="group" aria-label="选择未完成科目">
                      {subjectPills.map((subj) => (
                        <button
                          key={subj}
                          type="button"
                          className={`subject-pick-btn ${unfinishedSubject === subj ? 'active' : ''}`}
                          onClick={() => setUnfinishedSubject(subj)}
                        >
                          {subj}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="composer-row">
                    <input
                      className="input-field"
                      placeholder="未完成原因 / 卡点说明（可选）"
                      value={unfinishedReason}
                      onChange={(e) => setUnfinishedReason(e.target.value)}
                    />
                    <button type="submit" className="primary-btn">
                      <Plus size={14} /> 记入未完成
                    </button>
                  </div>
                </form>

                {activeUnfinished.length === 0 ? (
                  <div className="empty-state">
                    太棒了，当前没有积压的未完成事项。保持节奏！
                  </div>
                ) : (
                  <div className="row-list">
                    {activeUnfinished.map((item) => {
                      const originShort = formatChineseDate(item.originDate).short;
                      const isFromSelected = item.originDate === selectedDate;
                      return (
                        <div key={item.id} className="row-card">
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="row-text">{item.title}</div>
                            {item.reason && (
                              <div style={{ marginTop: 4, fontSize: 12, color: 'var(--muted)' }}>
                                备注：{item.reason}
                              </div>
                            )}
                            <div className="row-meta">
                              <span className="subject-pill warn">
                                {isFromSelected ? '今日记入' : `来自 ${originShort}`}
                              </span>
                              <span className="subject-pill">{item.subject}</span>
                            </div>
                          </div>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="ghost-btn"
                              title={`移入 ${dateInfo.short} 的学习目标`}
                              onClick={() => handlePullUnfinishedToSelectedDate(item)}
                            >
                              移入目标 <ArrowRight size={12} />
                            </button>
                            <button
                              type="button"
                              className="ghost-btn"
                              onClick={() => handleToggleUnfinishedResolved(item.id)}
                            >
                              <Check size={12} /> 已解决
                            </button>
                            <button
                              type="button"
                              className="tiny-icon-btn danger"
                              title="删除"
                              onClick={() => handleDeleteUnfinished(item.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {showResolved && resolvedUnfinished.length > 0 && (
                  <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
                      最近已解决的结转项
                    </div>
                    <div className="row-list">
                      {resolvedUnfinished.map((item) => (
                        <div key={item.id} className="row-card" style={{ opacity: 0.72 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="row-text done">{item.title}</div>
                            <div className="row-meta">
                              <span className="subject-pill">{item.subject}</span>
                              <span>
                                解决于 {item.resolvedDate ? formatChineseDate(item.resolvedDate).short : '近期'}
                              </span>
                            </div>
                          </div>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="ghost-btn"
                              onClick={() => handleToggleUnfinishedResolved(item.id)}
                            >
                              恢复
                            </button>
                            <button
                              type="button"
                              className="tiny-icon-btn danger"
                              onClick={() => handleDeleteUnfinished(item.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Bottom Right 4 cols: Daily Reflection */}
              <section className="col-4 panel">
                <div className="panel-header">
                  <div className="panel-title-group">
                    <h2 className="panel-title">每日复盘小结</h2>
                  </div>
                  <span className="kpi-caption">自动保存</span>
                </div>
                <textarea
                  className="textarea-field"
                  rows={8}
                  placeholder="记录今天的学习状态、薄弱知识点，以及明天起床后最先要做的事情..."
                  value={currentReflection}
                  onChange={(e) => handleReflectionChange(e.target.value)}
                  style={{ flex: 1, minHeight: 190 }}
                />
              </section>
            </div>
          </>
        )}
      </main>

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
