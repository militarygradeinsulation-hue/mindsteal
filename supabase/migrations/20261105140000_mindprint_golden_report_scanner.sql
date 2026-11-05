-- Mindprint-owned storage for live Golden Report scans.
-- Browser roles receive no direct table access. The gated server route talks to
-- the Edge Function, which uses the service role internally.
create table if not exists public.forensic_scans (
  id uuid primary key default gen_random_uuid(),
  requested_by text,
  requester_kind text not null default 'admin',
  rep_code text,
  target_url text not null,
  company_name text,
  hubspot_account_id uuid,
  status text not null default 'queued',
  stage_status jsonb not null default '{}'::jsonb,
  brand_kit_status jsonb not null default '{}'::jsonb,
  raw_findings jsonb not null default '{}'::jsonb,
  brand_kit jsonb,
  report jsonb,
  error_message text,
  private_intake boolean not null default false,
  report_source text not null default 'unknown_legacy',
  portal_source text,
  creator_user_id uuid,
  creator_name text,
  creator_email text,
  creator_profile_id text,
  lead_name text,
  lead_email text,
  lead_phone text,
  source_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists mindprint_forensic_scans_created_idx on public.forensic_scans(created_at desc);
create index if not exists mindprint_forensic_scans_target_idx on public.forensic_scans(target_url, created_at desc);
alter table public.forensic_scans enable row level security;
revoke all on public.forensic_scans from public, anon, authenticated;
grant all on public.forensic_scans to service_role;

comment on table public.forensic_scans is
  'Private Golden Report scan jobs created by the access-code-gated Mindprint server route.';
