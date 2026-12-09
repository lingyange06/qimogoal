import React from 'react';
import { Calendar, Clock, MapPin } from 'lucide-react';
import type { ExamSubject } from '../types';
import { diffDaysBetween, formatChineseDate } from '../storage';

interface OverviewTabProps {
  todayKey: string;
  exams: ExamSubject[];
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ todayKey, exams }) => {
  const sortedExams = [...exams].sort((a, b) => a.examDate.localeCompare(b.examDate));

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

      {/* 3 Fixed Exam Cards with full schedule, room, seat */}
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
