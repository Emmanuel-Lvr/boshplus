-- 0025: the education integrations (Wikipedia, Open Library, OpenAlex and the other free sources behind /api/edu).
--
-- Three small tables, all server-only (the app never reads them directly; the server's secret key does):
--   edu_cache              answers from the public sources, kept so the same question is not asked twice. PUBLIC data only:
--                          nothing about a student is ever stored here.
--   edu_provider_settings  the owner's on/off switch for each source (API Management screen).
--   edu_provider_stats     how often each source was asked, and how it went.
--
-- Safe to run more than once.

create table if not exists public.edu_cache (
  key         text primary key check (char_length(key) between 1 and 400),
  provider    text not null check (char_length(provider) between 1 and 40),
  value       jsonb not null,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists edu_cache_expires_idx on public.edu_cache (expires_at);

create table if not exists public.edu_provider_settings (
  provider    text primary key check (char_length(provider) between 1 and 40),
  enabled     boolean not null default true,
  updated_by  text not null default '' check (char_length(updated_by) <= 128),
  updated_at  timestamptz not null default now()
);

create table if not exists public.edu_provider_stats (
  provider              text primary key check (char_length(provider) between 1 and 40),
  requests              bigint not null default 0,
  ok                    bigint not null default 0,
  errors                bigint not null default 0,
  rate_limited          bigint not null default 0,
  last_ok_at            timestamptz,
  last_error_at         timestamptz,
  last_rate_limited_at  timestamptz,
  last_error            text check (last_error is null or char_length(last_error) <= 120)
);

alter table public.edu_cache enable row level security;
alter table public.edu_provider_settings enable row level security;
alter table public.edu_provider_stats enable row level security;

-- The cached answer for a key, or null when there is none or it has expired.
create or replace function public.edu_cache_get(p_key text) returns jsonb language sql stable as $$
  select jsonb_build_object('value', value) from public.edu_cache where key = p_key and expires_at > now();
$$;

-- Keeps an answer for p_ttl seconds (one minute to 90 days). Answers over 256 kB are not kept. Now and then (about one call
-- in fifty) it also clears out expired rows, so the table cannot grow without limit.
create or replace function public.edu_cache_put(p_key text, p_provider text, p_value jsonb, p_ttl integer) returns boolean language plpgsql as $$
begin
  if p_key is null or p_value is null or p_provider is null or char_length(p_key) > 400 or pg_column_size(p_value) > 262144 then
    return false;
  end if;
  insert into public.edu_cache (key, provider, value, expires_at)
  values (p_key, left(p_provider, 40), p_value, now() + make_interval(secs => least(greatest(coalesce(p_ttl, 60), 60), 7776000)))
  on conflict (key) do update set value = excluded.value, provider = excluded.provider, expires_at = excluded.expires_at, created_at = now();
  if random() < 0.02 then
    delete from public.edu_cache where expires_at < now();
  end if;
  return true;
end;
$$;

-- Counts one request to a source. p_outcome: 'ok', 'error' or 'rate_limited'.
create or replace function public.edu_stat_bump(p_provider text, p_outcome text, p_error text) returns void language plpgsql as $$
begin
  if p_provider is null or char_length(p_provider) not between 1 and 40 or p_outcome not in ('ok', 'error', 'rate_limited') then
    return;
  end if;
  insert into public.edu_provider_stats (provider) values (p_provider) on conflict (provider) do nothing;
  update public.edu_provider_stats set
    requests = requests + 1,
    ok = ok + (p_outcome = 'ok')::int,
    errors = errors + (p_outcome = 'error')::int,
    rate_limited = rate_limited + (p_outcome = 'rate_limited')::int,
    last_ok_at = case when p_outcome = 'ok' then now() else last_ok_at end,
    last_error_at = case when p_outcome <> 'ok' then now() else last_error_at end,
    last_rate_limited_at = case when p_outcome = 'rate_limited' then now() else last_rate_limited_at end,
    last_error = case when p_outcome <> 'ok' then left(coalesce(p_error, p_outcome), 120) else last_error end
  where provider = p_provider;
end;
$$;

-- Everything the API Management screen shows: each source's switch and its counts. Times are milliseconds since 1970.
create or replace function public.edu_admin_state() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(provider, enabled) from public.edu_provider_settings), '{}'::jsonb),
    'stats', coalesce((select jsonb_object_agg(provider, jsonb_build_object(
      'requests', requests, 'ok', ok, 'errors', errors, 'rateLimited', rate_limited,
      'lastOkAt', (extract(epoch from last_ok_at) * 1000)::bigint,
      'lastErrorAt', (extract(epoch from last_error_at) * 1000)::bigint,
      'lastRateLimitedAt', (extract(epoch from last_rate_limited_at) * 1000)::bigint,
      'lastError', last_error)) from public.edu_provider_stats), '{}'::jsonb),
    'cached', (select count(*) from public.edu_cache where expires_at > now())
  );
$$;

-- The owner switches a source on or off.
create or replace function public.edu_provider_set(p_provider text, p_enabled boolean, p_by text) returns boolean language plpgsql as $$
begin
  if p_provider is null or char_length(p_provider) not between 1 and 40 or p_enabled is null then
    return false;
  end if;
  insert into public.edu_provider_settings (provider, enabled, updated_by) values (p_provider, p_enabled, left(coalesce(p_by, ''), 128))
  on conflict (provider) do update set enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = now();
  return true;
end;
$$;

revoke all on function public.edu_cache_get(text) from public;
revoke all on function public.edu_cache_put(text, text, jsonb, integer) from public;
revoke all on function public.edu_stat_bump(text, text, text) from public;
revoke all on function public.edu_admin_state() from public;
revoke all on function public.edu_provider_set(text, boolean, text) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.edu_cache, public.edu_provider_settings, public.edu_provider_stats from anon, authenticated;
    revoke all on function public.edu_cache_get(text) from anon, authenticated;
    revoke all on function public.edu_cache_put(text, text, jsonb, integer) from anon, authenticated;
    revoke all on function public.edu_stat_bump(text, text, text) from anon, authenticated;
    revoke all on function public.edu_admin_state() from anon, authenticated;
    revoke all on function public.edu_provider_set(text, boolean, text) from anon, authenticated;
  end if;
end;
$$;
