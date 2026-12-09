import React, { useState } from 'react';
import { Calendar, Clock, MapPin, Pencil } from 'lucide-react';
import type { ExamSubject } from '../types';
import { diffDaysBetween, formatChineseDate } from '../storage';

interface OverviewTabProps {
  todayKey: string;
  exams: ExamSubject[];
  onUpdateExam: (id: string, patch: { targetScore?: string; longTermGoal?: string }) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ todayKey, exams, onUpdateExam }) => {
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
