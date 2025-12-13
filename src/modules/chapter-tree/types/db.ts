export type NodeType = "topic" | "subtopic" | "concept";

export interface AssistantTreeNode {
  type: NodeType;
  node_path?: string;
  title: string;
  short_summary?: string | null;
  icai_refs?: string[] | null;
  definition?: string | null;
  formula?: string | null;
  formula_terms?: string | null;
  example?: string | null;
  has_table?: boolean;
  has_bullets?: boolean;
  difficulty?: number | null;
  teaching_priority?: number | null;
  question_types?: string[] | null;
  children?: AssistantTreeNode[];
}

export interface FlatDbNode {
  id: string;
  chapter_id: string;
  parent_id: string | null;
  node_type: NodeType;
  title: string;
  summary: string | null;
  short_explanation: string | null;
  explanation: string | null;
  node_path: string;
  order_index: number;
}
