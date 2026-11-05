-- Add optional package identity without changing existing $20 purchases.
alter table public.mindprint_public_orders
  add column if not exists package_id text
  check (package_id in ('standard','assisted'));
-- Product entitlement foundation. Do not grant public access to payment or usage rows.
create table if not exists public.mindprint_package_entitlements (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.mindprint_public_orders(id) on delete cascade,
 package_id text not null check (package_id in ('standard','assisted')),
 customer_email text not null,
 stripe_session_id text not null unique,
 payment_verified_at timestamptz not null,
 access_expires_at timestamptz not null,
 question_limit integer not null check (question_limit > 0),
 questions_used integer not null default 0 check (questions_used >= 0),
 assisted_review_status text not null default 'not_required' check (assisted_review_status in ('not_required','pending','scheduled','completed')),
 created_at timestamptz not null default now(),
 constraint valid_expiry check (access_expires_at > payment_verified_at),
 constraint valid_usage check (questions_used <= question_limit)
);
create index if not exists mindprint_entitlement_email_idx on public.mindprint_package_entitlements (lower(customer_email));
create table if not exists public.mindprint_package_usage_events (
 id uuid primary key default gen_random_uuid(),
 entitlement_id uuid not null references public.mindprint_package_entitlements(id) on delete cascade,
 request_id uuid not null unique,
 used_at timestamptz not null default now()
);
create index if not exists mindprint_package_usage_entitlement_idx on public.mindprint_package_usage_events(entitlement_id);
alter table public.mindprint_package_entitlements enable row level security;
alter table public.mindprint_package_usage_events enable row level security;
revoke all on public.mindprint_package_entitlements from anon, authenticated;
revoke all on public.mindprint_package_usage_events from anon, authenticated;
-- All purchase validation, access token checks, and usage increments must be performed server-side.
-- This schema intentionally does not grant any client access or automatically enable checkout.
