export interface ChapterInfo {
  id: number;
  title: string;
  levels?: string[];
}

export const CHAPTERS: ChapterInfo[] = [
  { id: 1, title: 'الأساس' },
  { id: 2, title: 'المرضى الأوائل' },
  { id: 3, title: 'المالية', levels: [] },
  { id: 4, title: 'التسويق', levels: [] },
  { id: 5, title: 'الفريق', levels: [] },
  { id: 6, title: 'العمليات', levels: [] },
  { id: 7, title: 'الجودة', levels: [] },
  { id: 8, title: 'الخدمات', levels: [] },
  { id: 9, title: 'التوسع', levels: [] },
  { id: 10, title: 'الشبكة', levels: [] },
];
