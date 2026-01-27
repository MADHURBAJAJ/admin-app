-- Add a nullable subtopic_name column to analytics_questions to support new JSON format
-- Safe to run multiple times with IF NOT EXISTS guard where possible

BEGIN;

-- Add column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_name = 'analytics_questions' AND column_name = 'subtopic_name'
  ) THEN
    ALTER TABLE public.analytics_questions
      ADD COLUMN subtopic_name TEXT NULL;
    COMMENT ON COLUMN public.analytics_questions.subtopic_name IS 'Optional subtopic name from upload JSON; nullable.';
  END IF;
END $$;

COMMIT;
