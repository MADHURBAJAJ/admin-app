BEGIN;

CREATE TABLE IF NOT EXISTS public.analytics_chapter_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analytics_chapter_key text NOT NULL,
  analytics_chapter_name text NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('paper', 'subject')),
  scope_id uuid NOT NULL,
  chapter_id uuid NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (analytics_chapter_key, scope_type, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_analytics_chapter_mappings_chapter_id
  ON public.analytics_chapter_mappings(chapter_id);

COMMENT ON TABLE public.analytics_chapter_mappings IS
  'Persistent manual mapping from an analytics chapter name to a curriculum chapter within a paper/subject scope.';

ALTER TABLE public.analytics_chapter_mappings ENABLE ROW LEVEL SECURITY;
-- No anon/authenticated policies: mappings are managed only by server routes
-- using the service-role client.

COMMIT;
