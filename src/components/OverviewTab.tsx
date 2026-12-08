import React, { useState } from 'react';
import { Plus, Trash2, Calendar } from 'lucide-react';
import type { ExamSubject, StudyGoal, StudyLogEntry } from '../types';
import { diffDaysBetween, formatChineseDate, shiftDateKey } from '../storage';

interface OverviewTabProps {
  todayKey: string;
  exams: ExamSubject[];
  goals: StudyGoal[];
  logs: StudyLogEntry[];
  onAddExam: (exam: Omit<ExamSubject, 'id'>) => void;
  onDeleteExam: (id: string) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  todayKey,
  exams,
  goals,
  logs,
  onAddExam,
  onDeleteExam,
}) => {
  const [name, setName] = useState('');
  const [examDate, setExamDate] = useState(shiftDateKey(todayKey, 14));
  const [targetScore, setTargetScore] = useState('');
  const [roomOrNote, setRoomOrNote] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !examDate) return;
    onAddExam({
      name: name.trim(),
      examDate,
      targetScore: targetScore.trim() || undefined,
      roomOrNote: roomOrNote.trim() || undefined,
    });
    setName('');
    setTargetScore('');
    setRoomOrNote('');
  };

  const sortedExams = [...exams].sort((a, b) => a.examDate.localeCompare(b.examDate));

  // Build 14-day study hours series ending on todayKey
  const days14 = Array.from({ length: 14 }, (_, idx) => {
    const dateKey = shiftDateKey(todayKey, idx - 13);
    const dayMinutes = logs
      .filter((l) => l.date === dateKey)
      .reduce((sum, l) => sum + l.minutes, 0);
    const dayGoals = goals.filter((g) => g.date === dateKey);
    const doneCount = dayGoals.filter((g) => g.completed).length;
    return {
      dateKey,
      short: formatChineseDate(dateKey).short,
      hours: Number((dayMinutes / 60).toFixed(1)),
      doneCount,
      totalCount: dayGoals.length,
    };
  });

  const maxHours = Math.max(2, ...days14.map((d) => d.hours));
  const total14Hours = Number(days14.reduce((s, d) => s + d.hours, 0).toFixed(1));
  const activeDaysCount = days14.filter((d) => d.hours > 0 || d.doneCount > 0).length;

  // Subject breakdown across all recorded logs
  const subjectTotals = logs.reduce<Record<string, number>>((acc, item) => {
    acc[item.subject] = (acc[item.subject] || 0) + item.minutes;
    return acc;
  }, {});
  const subjectRows = Object.entries(subjectTotals).sort((a, b) => b[1] - a[1]);
  const totalLoggedMinutes = subjectRows.reduce((s, [, m]) => s + m, 0);

  return (
    <div className="grid-12">
      <div className="col-12">
        <div className="greeting-block" style={{ marginBottom: 20 }}>
          <h1 className="greeting-title">备考总览与考试倒计时</h1>
          <div className="greeting-meta">
            <span>管理期末考试科目日期，追踪近 14 天的学习投入分布</span>
          </div>
        </div>
      </div>

      {/* Left 7 -> 8 cols: 14-day study chart + Subject distribution */}
      <div className="col-8" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">近 14 天每日学习时长</h2>
              <span className="count-chip accent tabular">累计 {total14Hours} 小时</span>
            </div>
            <span className="kpi-caption tabular">活跃 {activeDaysCount} / 14 天</span>
          </div>

          <div className="chart-wrap">
            <div
              className="chart-bars-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
                gap: 8,
                alignItems: 'end',
                height: 164,
                paddingTop: 20,
                borderBottom: '1px solid var(--border)',
              }}
            >
              {days14.map((d) => {
                const heightPct = d.hours > 0 ? Math.max(8, Math.round((d.hours / maxHours) * 100)) : 0;
                const isToday = d.dateKey === todayKey;
                return (
                  <div
                    key={d.dateKey}
                    title={`${d.short}：${d.hours} 小时`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      height: '100%',
                      gap: 6,
                    }}
                  >
                    <span className="tabular" style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {d.hours > 0 ? d.hours : ''}
                    </span>
                    <div
                      style={{
                        width: '100%',
                        maxWidth: 24,
                        height: `${heightPct}%`,
                        minHeight: d.hours > 0 ? 4 : 2,
                        borderRadius: '5px 5px 0 0',
                        background: d.hours > 0 ? (isToday ? 'var(--accent)' : '#79aba5') : 'var(--rule)',
                        transition: 'height 0.2s ease',
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div
              className="chart-labels-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
                gap: 8,
                marginTop: 8,
              }}
            >
              {days14.map((d, i) => (
                <div
                  key={d.dateKey}
                  className="tabular"
                  style={{
                    fontSize: 10,
                    textAlign: 'center',
                    color: d.dateKey === todayKey ? 'var(--accent-ink)' : 'var(--subtle)',
                    fontWeight: d.dateKey === todayKey ? 600 : 400,
                  }}
                >
                  {i % 2 === 0 || d.dateKey === todayKey ? d.short.replace('月', '/').replace('日', '') : ''}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">各科目累计投入</h2>
              <span className="count-chip tabular">
                总计 {(totalLoggedMinutes / 60).toFixed(1)} 小时
              </span>
            </div>
          </div>
          {subjectRows.length === 0 ? (
            <div className="empty-state">暂无学习内容记录，在「今日手账」中添加学习内容后会在此自动汇总。</div>
          ) : (
            <div className="row-list">
              {subjectRows.map(([subj, mins]) => {
                const pct = totalLoggedMinutes > 0 ? Math.round((mins / totalLoggedMinutes) * 100) : 0;
                return (
                  <div key={subj} className="row-card" style={{ flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                      <span style={{ fontWeight: 500 }}>{subj}</span>
                      <span className="tabular" style={{ color: 'var(--muted)', fontSize: 13 }}>
                        {(mins / 60).toFixed(1)} 小时（{pct}%）
                      </span>
                    </div>
                    <div className="progress-track" style={{ marginTop: 0 }}>
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right 4 cols: Exam Countdowns */}
      <div className="col-4">
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">考试科目与倒计时</h2>
              <span className="count-chip tabular">{sortedExams.length} 门</span>
            </div>
          </div>

          <form className="composer-box" onSubmit={handleSubmit}>
            <div className="composer-row">
              <input
                className="input-field"
                placeholder="科目名称（如：高等数学）"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="composer-row">
              <input
                type="date"
                className="input-field"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                required
              />
              <input
                className="input-field"
                placeholder="目标分数（可选）"
                value={targetScore}
                onChange={(e) => setTargetScore(e.target.value)}
                style={{ maxWidth: 120 }}
              />
            </div>
            <div className="composer-row">
              <input
                className="input-field"
                placeholder="考场 / 重点备注（可选）"
                value={roomOrNote}
                onChange={(e) => setRoomOrNote(e.target.value)}
              />
              <button type="submit" className="primary-btn">
                <Plus size={14} /> 添加
              </button>
            </div>
          </form>

          {sortedExams.length === 0 ? (
            <div className="empty-state">尚未添加考试科目，添加后首页会自动显示最近一场考试倒计时。</div>
          ) : (
            <div className="row-list">
              {sortedExams.map((exam) => {
                const daysLeft = diffDaysBetween(todayKey, exam.examDate);
                const dateInfo = formatChineseDate(exam.examDate);
                const statusText =
                  daysLeft > 0 ? `剩 ${daysLeft} 天` : daysLeft === 0 ? '今日考试' : `已结束 ${Math.abs(daysLeft)} 天`;
                const pillClass =
                  daysLeft <= 3 && daysLeft >= 0 ? 'warn' : daysLeft > 0 ? 'teal' : '';

                return (
                  <div key={exam.id} className="row-card">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600 }}>{exam.name}</span>
                        <span className={`subject-pill tabular ${pillClass}`}>{statusText}</span>
                      </div>
                      <div className="row-meta">
                        <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={12} /> {dateInfo.short} ({dateInfo.weekday})
                        </span>
                        {exam.targetScore && <span className="tabular">目标 {exam.targetScore}</span>}
                      </div>
                      {exam.roomOrNote && (
                        <div style={{ marginTop: 4, fontSize: 12, color: 'var(--muted)' }}>
                          {exam.roomOrNote}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="tiny-icon-btn danger"
                      title="删除科目"
                      onClick={() => onDeleteExam(exam.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
