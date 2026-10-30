-- MINDPRINT public self-scan storefront.
-- All access occurs through server-only service-role handlers. No direct Data API access.
CREATE TABLE IF NOT EXISTS public.mindprint_public_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  linkedin_url text NOT NULL,
  email text,
  preview jsonb NOT NULL DEFAULT '{}'::jsonb,
  report_html text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'preview',
  stripe_session_id text UNIQUE,
  stripe_payment_id text,
  access_token_hash text,
  delivery_message_id text,
  delivery_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  delivered_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '48 hours')
);
ALTER TABLE public.mindprint_public_orders ADD COLUMN IF NOT EXISTS delivery_message_id text;
ALTER TABLE public.mindprint_public_orders ADD COLUMN IF NOT EXISTS delivery_error text;
ALTER TABLE public.mindprint_public_orders DROP CONSTRAINT IF EXISTS mindprint_public_orders_status_check;
ALTER TABLE public.mindprint_public_orders ADD CONSTRAINT mindprint_public_orders_status_check
  CHECK (status IN ('preview','checkout','paid','delivering','delivered','delivery_failed'));
CREATE INDEX IF NOT EXISTS mindprint_public_orders_created_idx ON public.mindprint_public_orders (created_at);
CREATE INDEX IF NOT EXISTS mindprint_public_orders_email_idx ON public.mindprint_public_orders (email);
ALTER TABLE public.mindprint_public_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mindprint_public_orders FROM anon, authenticated;
GRANT ALL ON TABLE public.mindprint_public_orders TO service_role;

CREATE TABLE IF NOT EXISTS public.mindprint_public_scan_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_hash text NOT NULL,
  url_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mindprint_public_scan_usage_ip_idx
  ON public.mindprint_public_scan_usage (client_hash, created_at);
CREATE INDEX IF NOT EXISTS mindprint_public_scan_usage_url_idx
  ON public.mindprint_public_scan_usage (url_hash, created_at);
ALTER TABLE public.mindprint_public_scan_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mindprint_public_scan_usage FROM anon, authenticated;
GRANT ALL ON TABLE public.mindprint_public_scan_usage TO service_role;

-- Data retention: the public scan endpoint deletes expired unpaid previews,
-- paid reports 90 days after delivery, and >24-hour rate-limit records.
-- Failed paid orders are never automatically deleted.
