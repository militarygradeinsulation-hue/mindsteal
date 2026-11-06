-- Stripe package orders. Private server-only table; no public Data API access.
create table if not exists public.mindprint_package_orders (
 id uuid primary key,
 package_key text not null check (package_key in ('company','mindprint','both')),
 buyer_name text not null,
 email text not null,
 company_url text not null default '',
 linkedin_url text not null default '',
 amount_cents integer not null check (amount_cents = 20000),
 currency text not null default 'usd' check (currency = 'usd'),
 status text not null default 'initiated' check (status in ('initiated','checkout','paid','cancelled','refunded')),
 stripe_session_id text unique,
 stripe_payment_id text,
 paid_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.mindprint_package_orders enable row level security;
revoke all on public.mindprint_package_orders from anon, authenticated;
create index if not exists mindprint_package_orders_created_idx on public.mindprint_package_orders(created_at desc);
