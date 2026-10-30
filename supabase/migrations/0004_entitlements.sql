-- BoshPlus Premium: who has it, until when, and why.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql. It can be run again safely.
--
-- Premium is decided HERE, not on the phone. The app asks our server (/api/premium), which answers from this table for the
-- student whose Clerk login it has checked. Nothing in the app can turn Premium on.
--
-- Until payments exist, the owner grants Premium by hand in the SQL editor, for example to students who help test the app:
--
--     select public.entitlement_grant('user_2abc...', 30, 'manual', 'beta tester');   -- 30 more days
--     select public.entitlement_grant('user_2abc...', null, 'manual', 'founder');      -- no end date
--     select public.entitlement_get('user_2abc...');                                    -- look
--     select public.entitlement_revoke('user_2abc...');                                 -- take it away
--
-- The id is the student's Clerk user id (Clerk dashboard > Users). Only the owner (SQL editor) and our server (secret key)
-- can run these; the anonymous and signed-in Supabase roles are locked out at the bottom.

create table if not exists public.entitlements (
  user_id    text        primary key check (length(user_id) between 4 and 128),
  plan       text        not null default 'premium' check (plan in ('premium')),
  -- Where it came from: granted by hand, or (later) paid through a payment provider.
  source     text        not null default 'manual' check (source in ('manual', 'payment')),
  -- null = no end date.
  expires_at timestamptz,
  note       text        check (note is null or length(note) <= 200),
  granted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Row level security on with no policies: nobody but the service role gets in.
alter table public.entitlements enable row level security;

-- {"active": true, "plan": "premium", "source": "manual", "expiresAt": "2026-11-08T..." | null}, or {"active": false} for everyone else
-- (including a student whose Premium has run out).
create or replace function public.entitlement_get(p_user text)
returns jsonb
language sql
stable
as $$
  select coalesce(
    (select jsonb_build_object('active', true, 'plan', e.plan, 'source', e.source, 'expiresAt', e.expires_at)
       from public.entitlements e
      where e.user_id = p_user and (e.expires_at is null or e.expires_at > now())),
    jsonb_build_object('active', false)
  );
$$;

-- Gives Premium for `p_days` more days, counted from today or from the end of the Premium they have now (so granting twice adds up).
-- A null `p_days` means no end date.
create or replace function public.entitlement_grant(p_user text, p_days integer default null, p_source text default 'manual', p_note text default null)
returns jsonb
language plpgsql
as $$
declare
  cur timestamptz;
  new_end timestamptz;
begin
  if p_days is not null and (p_days < 1 or p_days > 3660) then
    raise exception 'p_days must be between 1 and 3660, or null for no end date';
  end if;

  select expires_at into cur from public.entitlements where user_id = p_user and (expires_at is null or expires_at > now());
  if found and cur is null then
    -- Already without an end date: a timed grant must not shorten it.
    new_end := null;
  elsif p_days is null then
    new_end := null;
  else
    new_end := greatest(coalesce(cur, now()), now()) + make_interval(days => p_days);
  end if;

  insert into public.entitlements (user_id, source, expires_at, note)
  values (p_user, coalesce(p_source, 'manual'), new_end, p_note)
  on conflict (user_id) do update
     set source = excluded.source,
         expires_at = excluded.expires_at,
         note = coalesce(excluded.note, public.entitlements.note),
         updated_at = now();
  return public.entitlement_get(p_user);
end;
$$;

-- Takes Premium away at once. Returns how many rows were removed (0 or 1).
create or replace function public.entitlement_revoke(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.entitlements where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Account deletion: the student's Premium record goes with the rest of their data.
create or replace function public.entitlement_delete_user(p_user text)
returns integer
language sql
as $$
  with gone as (delete from public.entitlements where user_id = p_user returning 1)
  select count(*)::integer from gone;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.entitlements from anon, authenticated;
    revoke all on function public.entitlement_get(text) from public, anon, authenticated;
    revoke all on function public.entitlement_grant(text, integer, text, text) from public, anon, authenticated;
    revoke all on function public.entitlement_revoke(text) from public, anon, authenticated;
    revoke all on function public.entitlement_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;
