export type PypPaper = {
  id: string;
  course_id: string;
  group_id?: string | null;
  level_id?: string | null;
  paper_id?: string | null;
  subject_id?: string | null;

  exam_body?: string | null;
  exam_type: string; // 'MAIN' | 'RTP' | etc.
  exam_year: number;
  exam_month?: number | null;
  attempt_label?: string | null;

  storage_path?: string | null;
  raw_text?: string | null;
  extraction_status: string;
  meta?: any;

  created_by?: string | null;
  created_at: string;
  updated_at: string;
};

export type PypQuestion = {
  id: string;
  pyp_paper_id: string;
  question_number?: string | null;
  question_order: number;
  question_text: string;
  marks?: number | null;
  section?: string | null;
  difficulty_level?: string | null;
  concept_tags?: string[];
  ai_metadata?: any;
  created_at: string;
  updated_at: string;
};

export type PypQuestionMapping = {
  id: string;
  pyp_question_id: string;
  chapter_tree_node_id: string;
  relation_type: string;
  weight: number;
  created_at: string;
};
