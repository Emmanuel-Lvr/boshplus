-- BoshPlus website: what its forms send (waitlist, newsletter, "tell me when donations open", contact messages) and the
-- donations Stripe confirms.
--
-- Run this once in the Supabase SQL editor. It needs no other migration and can be run again safely.
--
-- Only the website's server writes here (website/lib/server/storage.ts, with the secret key), through the functions below.
-- The tables hold email addresses, so nobody else can read or write them: row level security is on with no policies and the
-- public roles are refused outright.

create table if not exists public.website_signups (
  id         bigint      generated always as identity primary key,
  kind       text        not null check (kind in ('waitlist', 'newsletter', 'donations')),
  email      text        not null check (length(email) between 3 and 254),
  created_at timestamptz not null default now(),
  unique (kind, email)
);

create table if not exists public.website_messages (
  id         bigint      generated always as identity primary key,
  name       text        not null check (length(name) between 1 and 80),
  email      text        not null check (length(email) between 3 and 254),
  message    text        not null check (length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.website_donations (
  id          bigint      generated always as identity primary key,
  provider_id text        not null unique,   -- the Stripe Checkout session id
  amount      integer     not null check (amount >= 0),  -- smallest currency unit (cents)
  currency    text        not null check (length(currency) between 3 and 8),
  frequency   text        not null check (frequency in ('once', 'monthly')),
  wall_name   text        check (wall_name is null or length(wall_name) between 1 and 40),  -- only when the donor opted in to the supporters wall
  created_at  timestamptz not null default now()
);

alter table public.website_signups enable row level security;
alter table public.website_messages enable row level security;
alter table public.website_donations enable row level security;

-- A signup. The same address joining the same list twice keeps one row. Returns true when it was new.
create or replace function public.website_signup(p_kind text, p_email text)
returns boolean
language sql
as $$
  with ins as (
    insert into public.website_signups (kind, email)
    values (p_kind, lower(btrim(p_email)))
    on conflict (kind, email) do nothing
    returning 1
  )
  select exists (select 1 from ins);
$$;

-- A contact-form message.
create or replace function public.website_message(p_name text, p_email text, p_message text)
returns boolean
language sql
as $$
  insert into public.website_messages (name, email, message)
  values (btrim(p_name), lower(btrim(p_email)), btrim(p_message))
  returning true;
$$;

-- A donation Stripe confirmed. Stripe can send the same event more than once: it is recorded once. Returns true when it was new.
create or replace function public.website_donation(p_provider_id text, p_amount integer, p_currency text, p_frequency text, p_wall_name text)
returns boolean
language sql
as $$
  with ins as (
    insert into public.website_donations (provider_id, amount, currency, frequency, wall_name)
    values (p_provider_id, p_amount, lower(p_currency), p_frequency, nullif(btrim(p_wall_name), ''))
    on conflict (provider_id) do nothing
    returning 1
  )
  select exists (select 1 from ins);
$$;

-- Lets the setup check (scripts/backend/check-setup.mjs) see that this migration has been run.
create or replace function public.website_ready()
returns boolean
language sql
immutable
as $$
  select true;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.website_signups, public.website_messages, public.website_donations from anon, authenticated;
    revoke all on function public.website_signup(text, text) from public, anon, authenticated;
    revoke all on function public.website_message(text, text, text) from public, anon, authenticated;
    revoke all on function public.website_donation(text, integer, text, text, text) from public, anon, authenticated;
    revoke all on function public.website_ready() from public, anon, authenticated;
  end if;
end;
$$;
