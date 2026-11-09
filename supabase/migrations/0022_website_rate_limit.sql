-- BoshPlus website: one send limit shared by every server instance.
--
-- The website's form routes (waitlist, newsletter, contact, donate) limit how often one visitor can send. Kept in each
-- server's memory, that limit is per instance; on Vercel many instances run at once, so it was weaker than it looked.
-- This keeps the recent sends in one table instead.
--
-- Run this once in the Supabase SQL editor, after 0012_website.sql. It can be run again safely.
--
-- The key is a SHA-256 hash made by the website's server (bucket + visitor IP), never the IP itself. Only the server
-- calls the function (with the secret key); row level security is on with no policies and the public roles are refused.

create table if not exists public.website_rate_hits (
  key text        not null check (length(key) between 1 and 128),
  at  timestamptz not null default now()
);

create index if not exists website_rate_hits_key_at on public.website_rate_hits (key, at);
create index if not exists website_rate_hits_at on public.website_rate_hits (at);

alter table public.website_rate_hits enable row level security;

-- Records one send for p_key if fewer than p_limit happened in the last p_window_seconds.
-- Returns 0 when allowed, otherwise the number of seconds to wait.
create or replace function public.website_rate_hit(p_key text, p_limit integer, p_window_seconds integer)
returns integer
language plpgsql
as $$
declare
  v_window interval := make_interval(secs => greatest(1, p_window_seconds));
  v_count  integer;
  v_oldest timestamptz;
begin
  -- Two sends with the same key at the same moment are counted one after the other, never both let through.
  perform pg_advisory_xact_lock(hashtext('website_rate_hit:' || p_key));

  select count(*), min(at) into v_count, v_oldest
  from public.website_rate_hits
  where key = p_key and at > now() - v_window;

  if v_count >= p_limit then
    return greatest(1, ceil(extract(epoch from (v_oldest + v_window - now())))::integer);
  end if;

  insert into public.website_rate_hits (key) values (p_key);

  -- Now and then, clear out sends older than a day (no window is longer than that).
  if random() < 0.02 then
    delete from public.website_rate_hits where at < now() - interval '1 day';
  end if;

  return 0;
end;
$$;

-- Lets the setup check (scripts/backend/check-setup.mjs) see that this migration has been run, without writing anything.
create or replace function public.website_rate_limit_ready()
returns boolean
language sql
immutable
as $$
  select true;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.website_rate_hits from anon, authenticated;
    revoke all on function public.website_rate_hit(text, integer, integer) from public, anon, authenticated;
    revoke all on function public.website_rate_limit_ready() from public, anon, authenticated;
  end if;
end;
$$;
