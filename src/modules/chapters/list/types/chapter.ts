export type Chapter = {
  id: string;
  chapter_name: string;
  chapter_number: number;
  chapter_summary?: string | null;
  parent_id?: string | null;
  level?: number;
};
