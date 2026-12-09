import React, { useMemo } from 'react';
import type { ExamSubject, StudyGoal } from '../types';
import { formatChineseDate, shiftDateKey } from '../storage';

interface OverviewTabProps {
  todayKey: string;
  exams: ExamSubject[];
  goals: StudyGoal[];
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

export const OverviewTab: React.FC<OverviewTabProps> = ({ todayKey, exams, goals }) => {
  const sortedExams = [...exams].sort((a, b) => a.examDate.localeCompare(b.examDate));
  // 热力图：从今天到最后一门考试那天，按周排列（行=周，列=周一到周日）
  const heatmap = useMemo(() => {
    const start = todayKey;
    // 最后一门考完后也别让区间变空：结束日至少是今天
    const lastExam = sortedExams.length > 0 ? sortedExams[sortedExams.length - 1].examDate : todayKey;
    const end = lastExam > todayKey ? lastExam : todayKey;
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
          <h1 className="greeting-title">备考总览</h1>
          <div className="greeting-meta">
            <span>从今天到最后一门考试的任务完成情况</span>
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

          {/* Heatmap grid: rows = weeks, columns = Mon-Sun */}
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
            {/* Month labels on the left */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0, paddingTop: 19 }}>
              {heatmap.weeks.map((row, rowIdx) => (
                <div
                  key={row[0]}
                  style={{
                    height: 18,
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: 10,
                    color: 'var(--subtle)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {heatmap.monthLabels[rowIdx] !== null &&
                  (rowIdx === 0 || heatmap.monthLabels[rowIdx] !== heatmap.monthLabels[rowIdx - 1])
                    ? `${heatmap.monthLabels[rowIdx]}月`
                    : ''}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0 }}>
              {/* Weekday header */}
              <div style={{ display: 'flex', gap: 5 }}>
                {['一', '二', '三', '四', '五', '六', '日'].map((label) => (
                  <div
                    key={label}
                    style={{
                      width: 18,
                      height: 14,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10,
                      color: 'var(--subtle)',
                    }}
                  >
                    {label}
                  </div>
                ))}
              </div>
              {heatmap.weeks.map((row) => (
                <div key={row[0]} style={{ display: 'flex', gap: 5 }}>
                  {row.map((dateKey) => {
                    const inRange = dateKey >= heatmap.start && dateKey <= heatmap.end;
                    if (!inRange) {
                      return <div key={dateKey} style={{ width: 18, height: 18 }} />;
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
                          width: 18,
                          height: 18,
                          borderRadius: 5,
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
                style={{ width: 14, height: 14, borderRadius: 4, background: c, display: 'inline-block' }}
              />
            ))}
            <span>多</span>
          </div>
        </section>
      </div>

    </div>
  );
};
