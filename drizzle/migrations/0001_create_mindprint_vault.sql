CREATE TABLE public.mindprint_vault (
  id text PRIMARY KEY,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.mindprint_vault TO service_role;
ALTER TABLE public.mindprint_vault ENABLE ROW LEVEL SECURITY;