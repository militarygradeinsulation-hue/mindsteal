-- Mindprint Campaign Studio. Owner-only access uses the server-side gate.
-- No direct anonymous or authenticated Data API access is permitted.
-- Marketing contacts and unsubscribe status remain managed by Resend Segments.
CREATE TABLE IF NOT EXISTS public.mindprint_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 160),
  body_text text NOT NULL CHECK (char_length(body_text) BETWEEN 15 AND 12000),
  segment_id text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sending', 'queued', 'delivery_unknown')),
  provider_broadcast_id text UNIQUE,
  test_sent_at timestamptz,
  queued_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mindprint_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mindprint_campaigns FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.mindprint_campaigns FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mindprint_campaigns TO service_role;
CREATE INDEX IF NOT EXISTS mindprint_campaigns_created_at_idx
  ON public.mindprint_campaigns (created_at DESC);
COMMENT ON TABLE public.mindprint_campaigns IS
  'Owner-only marketing campaign drafts and Resend broadcast audit. No recipients or provider secrets stored. All writes go through owner-gated server functions.';
