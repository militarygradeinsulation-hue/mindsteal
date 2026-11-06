CREATE TABLE IF NOT EXISTS public.mindprint_package_orders (
 id uuid PRIMARY KEY,
 package_key text NOT NULL CHECK (package_key IN ('company','mindprint','both')),
 email text NOT NULL,
 buyer_name text NOT NULL,
 company_url text NOT NULL DEFAULT '',
 linkedin_url text NOT NULL DEFAULT '',
 amount_cents integer NOT NULL DEFAULT 20000 CHECK (amount_cents = 20000),
 status text NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated','checkout','paid','cancelled')),
 stripe_session_id text UNIQUE,
 stripe_payment_id text,
 paid_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mindprint_package_orders_status_created_idx ON public.mindprint_package_orders(status,created_at DESC);
ALTER TABLE public.mindprint_package_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mindprint_package_orders FROM anon,authenticated;
