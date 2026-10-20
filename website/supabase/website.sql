-- Tables for the BoshPlus website's forms. Run once in the Supabase SQL editor.
-- Row level security is on with no policies, so only the server (service role key) can read or write them.

create table if not exists public.website_signups (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('waitlist', 'newsletter', 'donations')),
  email text not null,
  created_at timestamptz not null default now(),
  unique (kind, email)
);

create table if not exists public.website_messages (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.website_donations (
  id bigint generated always as identity primary key,
  provider_id text not null unique,          -- Stripe Checkout session id
  amount integer not null,                   -- smallest currency unit (cents)
  currency text not null,
  frequency text not null check (frequency in ('once', 'monthly')),
  wall_name text,                            -- only set when the donor opted in to the supporters wall
  created_at timestamptz not null default now()
);

alter table public.website_signups enable row level security;
alter table public.website_messages enable row level security;
alter table public.website_donations enable row level security;
