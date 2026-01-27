-- Migration: Create pyp_generated_questions table
CREATE TABLE IF NOT EXISTS pyp_generated_questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    node_id uuid NOT NULL, -- resolved from chapter_tree (chapter, topic, or concept node)
    question_text text NOT NULL,
    type text NOT NULL, -- e.g. 'mcq', 'numerical', 'theory'
    attempt_label text,
    paper_id uuid,
    subject_id uuid,
    generated_by text, -- user or 'ai'
    generated_at timestamptz DEFAULT now(),
    metadata jsonb
);

CREATE INDEX IF NOT EXISTS idx_pyp_generated_questions_node_id ON pyp_generated_questions(node_id);
