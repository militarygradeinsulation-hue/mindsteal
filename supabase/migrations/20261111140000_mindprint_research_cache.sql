-- Persistent, owner-scoped cache for public research retrieval.
-- Only server-side service role reads or writes. No client-accessible policies.
create table if not exists public.mindprint_research_cache (
  owner_id text not null,
  cache_key text not null,
  kind text not null check (kind in ('page', 'search')),
  source_url text,
  provider text not null default 'unknown',
  payload jsonb not null,
  content_hash text not null,
  first_seen_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (owner_id, cache_key)
);
create index if not exists mindprint_research_cache_expiration_idx
  on public.mindprint_research_cache (expires_at);
create index if not exists mindprint_research_cache_owner_recent_idx
  on public.mindprint_research_cache (owner_id, checked_at desc);
alter table public.mindprint_research_cache enable row level security;
revoke all on public.mindprint_research_cache from anon, authenticated;
grant select, insert, update, delete on public.mindprint_research_cache to service_role;
comment on table public.mindprint_research_cache is
  'Server-only cached public-page and search evidence scoped to the signed Mindprint gate user; no API keys stored.';
