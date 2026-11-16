-- BoshPlus: mobile money payments through pawaPay (MTN Mobile Money and Orange Money, Cameroon).
--
-- Run this once in the Supabase SQL editor, after 0004_entitlements.sql and 0012_website.sql. It can be run again safely.
--
-- Two things are paid this way: Premium in the app, and donations on the website. Either way the flow is the same:
--   1. Our server (never the phone or the browser) writes a row here with the amount IT decided, then asks pawaPay for the
--      deposit. The student approves it on their phone (a USSD prompt from MTN or Orange).
--   2. When pawaPay says the deposit is COMPLETED (our server asks pawaPay directly; a callback only makes it ask sooner),
--      pay_complete() checks the amount and currency against this row and, once only, switches Premium on or logs the
--      donation. Nothing a phone or a callback body says can grant Premium on its own.
--
-- No phone numbers are kept here: pawaPay has them, and they are not needed to give Premium.
-- Only our servers (secret key) can use these functions; the public roles are locked out at the bottom.

create table if not exists public.payments (
  deposit_id uuid        primary key,
  purpose    text        not null check (purpose in ('premium', 'donation')),
  -- Premium: the Clerk user id and how many days it buys. Donations: neither.
  user_id    text        check (user_id is null or length(user_id) between 4 and 128),
  days       integer     check (days is null or days between 1 and 3660),
  -- In the currency's main unit (XAF has no smaller one).
  amount     bigint      not null check (amount > 0),
  currency   text        not null check (currency ~ '^[A-Z]{3}$'),
  provider   text        not null check (length(provider) between 3 and 40),
  status     text        not null default 'initiated' check (status in ('initiated', 'accepted', 'completed', 'failed')),
  failure    text        check (failure is null or length(failure) <= 80),
  -- True once Premium was given / the donation logged. Never twice.
  fulfilled  boolean     not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((purpose = 'premium') = (user_id is not null and days is not null))
);

create index if not exists payments_user on public.payments (user_id, created_at desc);
create index if not exists payments_open on public.payments (status, created_at) where status in ('initiated', 'accepted');

alter table public.payments enable row level security;

-- A new payment, before pawaPay is asked. {"ok": true}, or {"error": "slow_down"} when this student already started 5 in
-- the last hour (a phone stuck in a loop, or someone trying numbers).
create or replace function public.pay_create(
  p_deposit_id uuid, p_purpose text, p_user text, p_days integer, p_amount bigint, p_currency text, p_provider text
)
returns jsonb
language plpgsql
as $$
begin
  if p_user is not null and (
    select count(*) from public.payments where user_id = p_user and created_at > now() - interval '1 hour'
  ) >= 5 then
    return jsonb_build_object('error', 'slow_down');
  end if;
  insert into public.payments (deposit_id, purpose, user_id, days, amount, currency, provider)
  values (p_deposit_id, p_purpose, p_user, p_days, p_amount, upper(p_currency), p_provider);
  return jsonb_build_object('ok', true);
end;
$$;

-- One payment, or null.
create or replace function public.pay_get(p_deposit_id uuid)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'depositId', p.deposit_id, 'purpose', p.purpose, 'userId', p.user_id, 'days', p.days, 'amount', p.amount,
    'currency', p.currency, 'provider', p.provider, 'status', p.status, 'failure', p.failure, 'fulfilled', p.fulfilled,
    'createdAt', p.created_at
  )
  from public.payments p
  where p.deposit_id = p_deposit_id;
$$;

-- pawaPay accepted the request ('accepted') or it failed ('failed', with pawaPay's reason). A completed payment never changes.
create or replace function public.pay_mark(p_deposit_id uuid, p_status text, p_failure text default null)
returns boolean
language plpgsql
as $$
begin
  if p_status not in ('accepted', 'failed') then
    raise exception 'pay_mark: status must be accepted or failed';
  end if;
  update public.payments
     set status = p_status,
         failure = case when p_status = 'failed' then left(coalesce(p_failure, 'unknown'), 80) else null end,
         updated_at = now()
   where deposit_id = p_deposit_id and status <> 'completed';
  return found;
end;
$$;

-- pawaPay says this deposit COMPLETED, for this amount and currency. Checks them against what our server asked for, then
-- gives Premium (for the days paid) or logs the donation, exactly once however often it is called.
--   {"ok": true, "already": false, "purpose": "premium"}   just done
--   {"ok": true, "already": true, ...}                     done before
--   {"error": "not_found"} | {"error": "mismatch"}         nothing given
create or replace function public.pay_complete(p_deposit_id uuid, p_amount bigint, p_currency text)
returns jsonb
language plpgsql
as $$
declare
  p public.payments%rowtype;
begin
  -- The row is locked, so two calls at once (the student's phone and pawaPay's callback) cannot both give Premium.
  select * into p from public.payments where deposit_id = p_deposit_id for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if p.fulfilled then
    return jsonb_build_object('ok', true, 'already', true, 'purpose', p.purpose);
  end if;
  if p_amount is distinct from p.amount or upper(coalesce(p_currency, '')) <> p.currency then
    update public.payments set status = 'failed', failure = 'amount_mismatch', updated_at = now() where deposit_id = p_deposit_id;
    return jsonb_build_object('error', 'mismatch');
  end if;

  if p.purpose = 'premium' then
    perform public.entitlement_grant(p.user_id, p.days, 'payment', 'pawaPay ' || p.deposit_id::text);
  else
    insert into public.website_donations (provider_id, amount, currency, frequency, wall_name)
    values ('pawapay:' || p.deposit_id::text, p.amount::integer, lower(p.currency), 'once', null)
    on conflict (provider_id) do nothing;
  end if;

  update public.payments
     set status = 'completed', failure = null, fulfilled = true, updated_at = now()
   where deposit_id = p_deposit_id;
  return jsonb_build_object('ok', true, 'already', false, 'purpose', p.purpose);
end;
$$;

-- Account deletion: the student's payment rows go with the rest of their data. Returns how many were removed.
create or replace function public.pay_delete_user(p_user text)
returns integer
language sql
as $$
  with gone as (delete from public.payments where user_id = p_user returning 1)
  select count(*)::integer from gone;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.payments from anon, authenticated;
    revoke all on function public.pay_create(uuid, text, text, integer, bigint, text, text) from public, anon, authenticated;
    revoke all on function public.pay_get(uuid) from public, anon, authenticated;
    revoke all on function public.pay_mark(uuid, text, text) from public, anon, authenticated;
    revoke all on function public.pay_complete(uuid, bigint, text) from public, anon, authenticated;
    revoke all on function public.pay_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;
