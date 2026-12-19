-- Anonymous visitor interest on public Mindprint pages: page views and
-- clicks keyed by a random browser id. No IP address, name or email is stored
-- here; a lead's own form submission links its browser id to the lead.
CREATE TABLE IF NOT EXISTS public.mindprint_site_events (
 id bigserial PRIMARY KEY,
 created_at timestamptz NOT NULL DEFAULT now(),
 visitor text NOT NULL CHECK (visitor ~ '^[a-z0-9]{12,32}$'),
 session text NOT NULL CHECK (session ~ '^[a-z0-9]{8,32}$'),
 event text NOT NULL CHECK (event IN ('view','click','qualify','lead','engaged')),
 path text NOT NULL DEFAULT '' CHECK (length(path) <= 200),
 label text NOT NULL DEFAULT '' CHECK (length(label) <= 160),
 referrer_host text NOT NULL DEFAULT '' CHECK (length(referrer_host) <= 120),
 campaign text NOT NULL DEFAULT '' CHECK (length(campaign) <= 120),
 country text NOT NULL DEFAULT '' CHECK (length(country) <= 2),
 device text NOT NULL DEFAULT '' CHECK (device IN ('','mobile','desktop'))
);
CREATE INDEX IF NOT EXISTS mindprint_site_events_created_idx ON public.mindprint_site_events(created_at DESC);
CREATE INDEX IF NOT EXISTS mindprint_site_events_visitor_idx ON public.mindprint_site_events(visitor, created_at DESC);
ALTER TABLE public.mindprint_site_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mindprint_site_events FROM anon, authenticated;
