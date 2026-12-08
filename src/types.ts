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
  targetScore?: string;
}

export interface StudyGoal {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  subject: string; // matches ExamSubject.shortName or ExamSubject.name
  completed: boolean;
  estimatedMinutes?: number;
  createdAt: string;
}

export interface StudyLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  content: string;
  subject: string;
  minutes: number;
  takeaway?: string;
  createdAt: string;
}

export interface UnfinishedItem {
  id: string;
  originDate: string; // YYYY-MM-DD
  title: string;
  subject: string;
  reason?: string;
  resolved: boolean;
  resolvedDate?: string;
  createdAt: string;
}

export interface DailyReflection {
  date: string;
  note: string;
  updatedAt: string;
}

export interface QimoGoalStore {
  version: number;
  isDemoData?: boolean;
  exams: ExamSubject[];
  goals: StudyGoal[];
  logs: StudyLogEntry[];
  unfinished: UnfinishedItem[];
  reflections: Record<string, DailyReflection>;
}
