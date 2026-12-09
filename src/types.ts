export interface ExamSubject {
  id: string;
  name: string;
  shortName: string;
  examDate: string; // YYYY-MM-DD
  timeRange?: string; // e.g. "08:30-10:30"
  location?: string; // e.g. "公共教学楼A座110"
  shortLocation?: string; // e.g. "A座110"
  seatNumber?: string; // e.g. "118"
  roomOrNote?: string;
  targetScore?: string; // e.g. "85"
  longTermGoal?: string; // 每科长期复习目标，如：背完 1-8 章，刷完 100 道题
}

export interface StudyGoal {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  subject: string; // matches ExamSubject.shortName or ExamSubject.name
  completed: boolean;
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM
  createdAt: string;
}

export interface PlanStore {
  version: number;
  isDemoData?: boolean;
  exams: ExamSubject[];
  goals: StudyGoal[];
}
