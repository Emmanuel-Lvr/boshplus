-- BoshPlus phone alerts (push): which phones to alert, and what is waiting to be sent.
--
-- Run this once in the Supabase SQL editor, after 0009_notifications.sql. It can be run again safely.
--
-- A phone registers an Expo push token with our server (src/app/api/push+api.ts). When something happens that deserves a
-- phone alert (a reply to your question, your reply chosen as the answer, or an announcement), the same database triggers that
-- fill the inbox also queue the alert here; our server then takes the queue and sends it (src/server/push.ts). Likes are
-- never pushed, they would be noise. The tokens and the queue are reachable only by our server, with the secret key.

do $$
begin
  if to_regclass('public.notifications') is null then
    raise exception 'Run 0009_notifications.sql first (this one needs the table public.notifications). The migrations go in order, 0001 to 0011.';
  end if;
end;
$$;

create table if not exists public.push_tokens (
  -- The Expo push token, e.g. ExponentPushToken[xxxxxxxx]. One phone, one row; a phone that signs in as someone else moves to them.
  token      text        primary key check (length(token) between 20 and 200),
  user_id    text        not null check (length(user_id) between 4 and 128),
  platform   text        not null check (platform in ('ios', 'android')),
  language   text        not null default 'en' check (language in ('en', 'fr')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens (user_id);

create table if not exists public.push_queue (
  notification_id uuid        primary key references public.notifications (id) on delete cascade,
  user_id         text        not null,
  created_at      timestamptz not null default now()
);
create index if not exists push_queue_age on public.push_queue (created_at);

alter table public.push_tokens enable row level security;
alter table public.push_queue enable row level security;

/* ------------------------------------------------------------------ queueing, from the same place the inbox is filled */

-- The inbox function from 0009, now also queueing a phone alert for the kinds that deserve one, when the student has a phone
-- registered and the notification was not a repeat. Everything else about it is unchanged.
create or replace function public.notif_push(
  p_user text, p_kind text, p_actor text, p_subject text, p_body text, p_post uuid, p_reply uuid, p_dedupe text
)
returns void
language plpgsql
as $$
declare
  made uuid;
begin
  if p_user is null or length(p_user) < 4 then
    return;
  end if;
  insert into public.notifications (user_id, kind, actor_name, subject, body, post_id, reply_id, dedupe)
  values (p_user, p_kind, nullif(left(p_actor, 40), ''), left(coalesce(p_subject, ''), 140), left(coalesce(p_body, ''), 300), p_post, p_reply, p_dedupe)
  on conflict (user_id, dedupe) where dedupe is not null do nothing
  returning id into made;

  if made is not null and p_kind in ('reply', 'answer', 'announcement')
     and exists (select 1 from public.push_tokens t where t.user_id = p_user) then
    insert into public.push_queue (notification_id, user_id) values (made, p_user) on conflict do nothing;
  end if;

  delete from public.notifications
   where user_id = p_user
     and id in (select id from public.notifications where user_id = p_user order by created_at desc, id desc offset 100);
end;
$$;

/* ------------------------------------------------------------------ phones */

-- Registers (or moves) a phone. Returns how many phones this student has now.
create or replace function public.push_register(p_user text, p_token text, p_platform text, p_language text)
returns integer
language plpgsql
as $$
begin
  insert into public.push_tokens (token, user_id, platform, language, updated_at)
  values (p_token, p_user, p_platform, case when p_language = 'fr' then 'fr' else 'en' end, now())
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, language = excluded.language, updated_at = now();
  -- A student keeps at most five phones; the least recently seen go first.
  delete from public.push_tokens
   where user_id = p_user
     and token in (select token from public.push_tokens where user_id = p_user order by updated_at desc, token offset 5);
  return (select count(*)::integer from public.push_tokens where user_id = p_user);
end;
$$;

-- Removes one of the student's own phones. Returns how many were removed (0 or 1).
create or replace function public.push_unregister(p_user text, p_token text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.push_tokens where token = p_token and user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Forgets phones the push service said no longer exist.
create or replace function public.push_forget(p_tokens text[])
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.push_tokens where token = any (p_tokens);
  get diagnostics n = row_count;
  return n;
end;
$$;

/* ------------------------------------------------------------------ sending */

-- Takes up to p_limit waiting alerts off the queue (each is handed out once) with the phones to send them to:
--   [{"kind", "actor", "subject", "body", "postId", "language", "tokens": [...]}, ...]
-- Alerts older than a day are dropped instead of sent: a reply alert a day late is worse than none.
create or replace function public.push_take(p_limit integer)
returns jsonb
language plpgsql
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  result jsonb;
begin
  delete from public.push_queue where created_at < now() - interval '1 day';
  with taken as (
    delete from public.push_queue q
     where q.notification_id in (select notification_id from public.push_queue order by created_at, notification_id limit lim for update skip locked)
    returning q.notification_id, q.user_id, q.created_at
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'kind', n.kind, 'actor', n.actor_name, 'subject', n.subject, 'body', n.body, 'postId', n.post_id,
           'language', coalesce((select t.language from public.push_tokens t where t.user_id = taken.user_id order by t.updated_at desc limit 1), 'en'),
           'tokens', (select coalesce(jsonb_agg(t.token), '[]'::jsonb) from public.push_tokens t where t.user_id = taken.user_id))
           order by taken.created_at, n.id), '[]'::jsonb)
    into result
    from taken
    join public.notifications n on n.id = taken.notification_id
   where public.notif_shown(n);
  return result;
end;
$$;

-- Read-only: true once this file has been run (the setup checker calls it).
create or replace function public.push_ready()
returns boolean
language sql
immutable
as $$
  select true;
$$;

-- Account deletion: the student's phones and waiting alerts leave with them.
create or replace function public.push_delete_user(p_user text)
returns integer
language sql
as $$
  with q as (delete from public.push_queue where user_id = p_user returning 1),
       t as (delete from public.push_tokens where user_id = p_user returning 1)
  select (select count(*) from t)::integer;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.push_tokens, public.push_queue from anon, authenticated;
    revoke all on function public.notif_push(text, text, text, text, text, uuid, uuid, text) from public, anon, authenticated;
    revoke all on function public.push_register(text, text, text, text) from public, anon, authenticated;
    revoke all on function public.push_unregister(text, text) from public, anon, authenticated;
    revoke all on function public.push_forget(text[]) from public, anon, authenticated;
    revoke all on function public.push_take(integer) from public, anon, authenticated;
    revoke all on function public.push_ready() from public, anon, authenticated;
    revoke all on function public.push_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;
