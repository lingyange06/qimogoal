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
  goalStartDate?: string; // 长目标开始日期 YYYY-MM-DD
  goalEndDate?: string; // 长目标结束日期 YYYY-MM-DD
}

export interface StudyGoal {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  subject: string; // matches ExamSubject.shortName or ExamSubject.name
  completed: boolean;
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM
  photoUrl?: string; // 旧版单张照片（Vercel Blob 公开链接），已迁移到 photoUrls
  photoUrls?: string[]; // 一个目标可以传多张任务记录照片
  createdAt: string;
}

// 共享照片索引里的一条记录：存在 Vercel Blob 的 photos-index.json，任何手机都能读到
export interface PhotoRecord {
  id: string;
  goalId: string | null;
  date: string | null; // YYYY-MM-DD
  title: string;
  subject: string;
  url: string;
  createdAt: string;
}

export interface PlanStore {
  version: number;
  isDemoData?: boolean;
  exams: ExamSubject[];
  goals: StudyGoal[];
}
