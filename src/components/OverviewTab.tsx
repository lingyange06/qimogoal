import React from 'react';
import { Calendar, Clock, MapPin } from 'lucide-react';
import type { ExamSubject, StudyGoal, StudyLogEntry } from '../types';
import { diffDaysBetween, formatChineseDate, shiftDateKey } from '../storage';

interface OverviewTabProps {
  todayKey: string;
  exams: ExamSubject[];
  goals: StudyGoal[];
  logs: StudyLogEntry[];
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  todayKey,
  exams,
  goals,
  logs,
}) => {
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

  // Subject breakdown across the 3 fixed subjects
  const subjectTotals = sortedExams.map((exam) => {
    const mins = logs
      .filter((l) => l.subject === exam.shortName || l.subject === exam.name)
      .reduce((s, l) => s + l.minutes, 0);
    const subjGoals = goals.filter((g) => g.subject === exam.shortName || g.subject === exam.name);
    const subjDone = subjGoals.filter((g) => g.completed).length;
    return {
      id: exam.id,
      label: exam.shortName,
      fullName: exam.name,
      minutes: mins,
      doneCount: subjDone,
      totalCount: subjGoals.length,
    };
  });
  const totalLoggedMinutes = subjectTotals.reduce((s, item) => s + item.minutes, 0);

  return (
    <div className="grid-12">
      <div className="col-12">
        <div className="greeting-block" style={{ marginBottom: 20 }}>
          <h1 className="greeting-title">三门期末科目备考总览</h1>
          <div className="greeting-meta">
            <span>考试时间、考场座号与近 14 天复习投入一目了然</span>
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
              <h2 className="panel-title">三科投入分布与目标达成</h2>
              <span className="count-chip tabular">
                总计 {(totalLoggedMinutes / 60).toFixed(1)} 小时
              </span>
            </div>
          </div>
          <div className="row-list">
            {subjectTotals.map((item) => {
              const pct = totalLoggedMinutes > 0 ? Math.round((item.minutes / totalLoggedMinutes) * 100) : 0;
              return (
                <div key={item.id} className="row-card" style={{ flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                    <span style={{ fontWeight: 500 }}>{item.fullName}</span>
                    <span className="tabular" style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'nowrap' }}>
                      {(item.minutes / 60).toFixed(1)} 小时（{pct}%）· 目标 {item.doneCount}/{item.totalCount}
                    </span>
                  </div>
                  <div className="progress-track" style={{ marginTop: 0 }}>
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right 4 cols: 3 Fixed Exam Cards with full schedule, room, seat */}
      <div className="col-4">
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
              const pillClass = daysLeft <= 7 && daysLeft >= 0 ? 'warn' : daysLeft > 0 ? 'teal' : '';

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
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
