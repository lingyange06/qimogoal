import React, { useMemo, useState } from 'react';
import { Calendar, Clock, MapPin, Pencil } from 'lucide-react';
import type { ExamSubject, StudyGoal } from '../types';
import { diffDaysBetween, formatChineseDate, shiftDateKey } from '../storage';

interface OverviewTabProps {
  todayKey: string;
  exams: ExamSubject[];
  goals: StudyGoal[];
  onUpdateExam: (id: string, patch: { targetScore?: string; longTermGoal?: string }) => void;
}

// 方格颜色：完成任务越多颜色越深（黑白配色，呼应主题）
const LEVELS = ['#efefec', '#d4d4d4', '#a3a3a3', '#5f5f5f', '#111111'];

function weekdayOf(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).getDay(); // 0 = 周日
}

function levelOf(done: number): number {
  if (done <= 0) return 0;
  if (done === 1) return 1;
  if (done === 2) return 2;
  if (done === 3) return 3;
  return 4;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ todayKey, exams, goals, onUpdateExam }) => {
  const sortedExams = [...exams].sort((a, b) => a.examDate.localeCompare(b.examDate));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftScore, setDraftScore] = useState('');
  const [draftGoal, setDraftGoal] = useState('');

  const startEdit = (exam: ExamSubject) => {
    setEditingId(exam.id);
    setDraftScore(exam.targetScore || '');
    setDraftGoal(exam.longTermGoal || '');
  };

  const saveEdit = (examId: string) => {
    onUpdateExam(examId, {
      targetScore: draftScore.trim() || undefined,
      longTermGoal: draftGoal.trim() || undefined,
    });
    setEditingId(null);
  };

  // 热力图：从今天到最后一门考试那天，按周排列（列=周，行=周一到周日）
  const heatmap = useMemo(() => {
    const start = todayKey;
    const end = sortedExams.length > 0 ? sortedExams[sortedExams.length - 1].examDate : todayKey;
    const doneByDate = new Map<string, { done: number; total: number }>();
    for (const g of goals) {
      if (g.date < start || g.date > end) continue;
      const cur = doneByDate.get(g.date) || { done: 0, total: 0 };
      cur.total += 1;
      if (g.completed) cur.done += 1;
      doneByDate.set(g.date, cur);
    }

    // 对齐到开始那周的周一
    const startMonday = shiftDateKey(start, -((weekdayOf(start) + 6) % 7));
    const weeks: string[][] = [];
    let cursor = startMonday;
    while (cursor <= end) {
      const col: string[] = [];
      for (let i = 0; i < 7; i++) col.push(shiftDateKey(cursor, i));
      weeks.push(col);
      cursor = shiftDateKey(cursor, 7);
    }
    const monthLabels = weeks.map((col) => {
      const first = col.find((d) => d >= start && d <= end);
      return first ? Number(first.split('-')[1]) : null;
    });

    const rangeGoals = goals.filter((g) => g.date >= start && g.date <= end);
    const rangeDone = rangeGoals.filter((g) => g.completed).length;
    const rate = rangeGoals.length > 0 ? Math.round((rangeDone / rangeGoals.length) * 100) : 0;

    // 连续打卡：从今天（今天还没完成就从昨天）往回数，每天至少完成 1 个任务
    const allDoneByDate = new Map<string, number>();
    for (const g of goals) {
      if (g.completed) allDoneByDate.set(g.date, (allDoneByDate.get(g.date) || 0) + 1);
    }
    let streak = 0;
    let day = (allDoneByDate.get(todayKey) || 0) > 0 ? todayKey : shiftDateKey(todayKey, -1);
    for (let guard = 0; guard < 365; guard++) {
      if ((allDoneByDate.get(day) || 0) > 0) {
        streak += 1;
        day = shiftDateKey(day, -1);
      } else {
        break;
      }
    }

    return { start, end, weeks, monthLabels, doneByDate, rangeDone, rangeTotal: rangeGoals.length, rate, streak };
  }, [todayKey, sortedExams, goals]);

  const endShort = formatChineseDate(heatmap.end).short;

  return (
    <div className="grid-12">
      <div className="col-12">
        <div className="greeting-block" style={{ marginBottom: 20 }}>
          <h1 className="greeting-title">三门期末科目备考总览</h1>
          <div className="greeting-meta">
            <span>三科长期复习目标：考试时间、考场座号与倒计时</span>
          </div>
        </div>
      </div>

      {/* Task completion heatmap: today -> last exam */}
      <div className="col-12">
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">任务完成热力图</h2>
              <span className="count-chip accent tabular">
                今天–{endShort}
              </span>
            </div>
            <span className="kpi-caption">方格越深，当天完成的任务越多</span>
          </div>

          {/* Top stats, like a usage dashboard */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 12,
              marginBottom: 18,
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>累计完成</div>
              <div className="tabular" style={{ fontSize: 22, fontWeight: 600, marginTop: 2 }}>
                {heatmap.rangeDone} 个
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>累计目标</div>
              <div className="tabular" style={{ fontSize: 22, fontWeight: 600, marginTop: 2 }}>
                {heatmap.rangeTotal} 个
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>完成率</div>
              <div className="tabular" style={{ fontSize: 22, fontWeight: 600, marginTop: 2 }}>
                {heatmap.rate}%
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>连续打卡</div>
              <div className="tabular" style={{ fontSize: 22, fontWeight: 600, marginTop: 2 }}>
                {heatmap.streak} 天
              </div>
            </div>
          </div>

          {/* Heatmap grid */}
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
            {/* Weekday labels: Mon / Wed / Fri / Sun */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0, paddingTop: 18 }}>
              {['周一', '', '周三', '', '周五', '', '周日'].map((label, i) => (
                <div
                  key={i}
                  style={{
                    height: 14,
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: 10,
                    color: 'var(--subtle)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {label}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
              {heatmap.weeks.map((col, colIdx) => (
                <div key={col[0]} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div
                    style={{
                      height: 14,
                      fontSize: 10,
                      color: 'var(--subtle)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {heatmap.monthLabels[colIdx] !== null &&
                    (colIdx === 0 || heatmap.monthLabels[colIdx] !== heatmap.monthLabels[colIdx - 1])
                      ? `${heatmap.monthLabels[colIdx]}月`
                      : ''}
                  </div>
                  {col.map((dateKey) => {
                    const inRange = dateKey >= heatmap.start && dateKey <= heatmap.end;
                    if (!inRange) {
                      return <div key={dateKey} style={{ width: 14, height: 14 }} />;
                    }
                    const stat = heatmap.doneByDate.get(dateKey) || { done: 0, total: 0 };
                    const isToday = dateKey === todayKey;
                    const short = formatChineseDate(dateKey).short;
                    return (
                      <div
                        key={dateKey}
                        title={
                          stat.total > 0
                            ? `${short}：完成 ${stat.done}/${stat.total} 个任务`
                            : `${short}：暂无目标`
                        }
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: 4,
                          background: LEVELS[levelOf(stat.done)],
                          outline: isToday ? '1.5px solid #111111' : 'none',
                          outlineOffset: 1,
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Legend */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 4,
              marginTop: 10,
              fontSize: 11,
              color: 'var(--muted)',
            }}
          >
            <span>少</span>
            {LEVELS.map((c) => (
              <span
                key={c}
                style={{ width: 12, height: 12, borderRadius: 3, background: c, display: 'inline-block' }}
              />
            ))}
            <span>多</span>
          </div>
        </section>
      </div>

      {/* 3 Fixed Exam Cards with full schedule, room, seat + long-term goal */}
      <div className="col-12">
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">考试安排与座号</h2>
              <span className="count-chip accent tabular">{sortedExams.length} 门</span>
            </div>
          </div>

          <div className="row-list">
            {sortedExams.map((exam) => {
              const daysLeft = diffDaysBetween(todayKey, exam.examDate);
              const dateInfo = formatChineseDate(exam.examDate);
              const statusText =
                daysLeft > 0 ? `剩 ${daysLeft} 天` : daysLeft === 0 ? '今日考试' : `已结束 ${Math.abs(daysLeft)} 天`;
              const pillClass = daysLeft <= 7 && daysLeft >= 0 ? 'warn' : daysLeft > 0 ? 'ink' : '';
              const isEditing = editingId === exam.id;

              return (
                <div key={exam.id} className="row-card" style={{ flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                    <span style={{ fontWeight: 600, lineHeight: 1.4 }}>{exam.name}</span>
                    <span className={`subject-pill tabular ${pillClass}`} style={{ flexShrink: 0 }}>
                      {statusText}
                    </span>
                  </div>

                  <div className="row-meta" style={{ marginTop: 0 }}>
                    <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Calendar size={12} /> {dateInfo.full} ({dateInfo.weekday})
                    </span>
                    {exam.timeRange && (
                      <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} /> {exam.timeRange}
                      </span>
                    )}
                  </div>

                  {(exam.location || exam.seatNumber) && (
                    <div className="row-meta" style={{ marginTop: 0 }}>
                      {exam.location && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <MapPin size={12} /> {exam.location}
                        </span>
                      )}
                      {exam.seatNumber && (
                        <span className="subject-pill tabular">座号 {exam.seatNumber}</span>
                      )}
                    </div>
                  )}

                  {/* Long-term goal for this subject */}
                  <div
                    style={{
                      marginTop: 4,
                      paddingTop: 10,
                      borderTop: '1px solid var(--rule)',
                      width: '100%',
                    }}
                  >
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <input
                            className="input-field tabular"
                            style={{ width: 120 }}
                            placeholder="目标分数，如 85"
                            value={draftScore}
                            onChange={(e) => setDraftScore(e.target.value)}
                            aria-label="目标分数"
                          />
                          <span style={{ fontSize: 12, color: 'var(--muted)' }}>分</span>
                        </div>
                        <input
                          className="input-field"
                          placeholder="长期目标，如：背完 1-8 章，刷完 100 道题"
                          value={draftGoal}
                          onChange={(e) => setDraftGoal(e.target.value)}
                          aria-label="长期复习目标"
                        />
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="primary-btn"
                            style={{ height: 32 }}
                            onClick={() => saveEdit(exam.id)}
                          >
                            保存目标
                          </button>
                          <button
                            type="button"
                            className="ghost-btn"
                            style={{ height: 32 }}
                            onClick={() => setEditingId(null)}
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
                          {exam.targetScore && (
                            <span className="subject-pill ink tabular" style={{ marginRight: 8 }}>
                              目标 {exam.targetScore} 分
                            </span>
                          )}
                          <span style={{ fontSize: 13, color: exam.longTermGoal ? 'var(--text)' : 'var(--subtle)' }}>
                            {exam.longTermGoal || '还没有设定长期目标'}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="ghost-btn"
                          style={{ flexShrink: 0 }}
                          onClick={() => startEdit(exam)}
                        >
                          <Pencil size={12} /> 编辑目标
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
