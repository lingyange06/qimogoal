export interface ExamSubject {
  id: string;
  name: string;
  examDate: string; // YYYY-MM-DD
  roomOrNote?: string;
  targetScore?: string;
}

export interface StudyGoal {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  subject: string;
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
