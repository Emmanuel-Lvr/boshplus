-- BoshPlus notifications: the inbox behind the bell on the Home screen.
--
-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query), after 0002_community.sql.
-- It can be run again safely.
--
-- What lands in a student's inbox, all of it written by database triggers so no app code can forget to:
--   reply         someone replied to your question
--   answer        the person who asked chose your reply as the answer
--   like          someone liked your question or your reply
--   announcement  a message from the owner to every student (see notif_announce at the bottom)
--
-- Who may touch this data: only our own server (src/app/api/notifications+api.ts), using the Supabase *secret* key, and it
-- only ever passes the signed-in student's own id. The app never talks to Supabase, and the anonymous / signed-in Supabase
-- roles are locked out at the bottom. A notification never carries the id of the student who caused it, only a first name.

do $$
begin
  if to_regclass('public.forum_posts') is null then
    raise exception 'Run 0002_community.sql first (this one needs the table public.forum_posts). The migrations go in order: 0001, 0002, 0003, 0004, 0005, 0006, 0007, 0008, 0009.';
  end if;
end;
$$;

create table if not exists public.notifications (
  id         uuid        primary key default gen_random_uuid(),
  -- The Clerk user id of the student who receives it.
  user_id    text        not null check (length(user_id) between 4 and 128),
  kind       text        not null check (kind in ('reply', 'answer', 'like', 'announcement')),
  -- A first name, or null when the event has none (a like carries no name).
  actor_name text        check (actor_name is null or length(actor_name) between 1 and 40),
  -- The question's title (or the announcement's title), so the inbox reads well without opening anything.
  subject    text        not null default '' check (char_length(subject) <= 140),
  -- A short preview of the reply, or the announcement's message.
  body       text        not null default '' check (char_length(body) <= 300),
  post_id    uuid,
  reply_id   uuid,
  -- Stops the same event from being delivered twice (a like, un-like, like again; an answer chosen, cleared, chosen again).
  dedupe     text        check (dedupe is null or length(dedupe) <= 200),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists notifications_dedupe on public.notifications (user_id, dedupe) where dedupe is not null;
create index if not exists notifications_inbox on public.notifications (user_id, created_at desc, id);
create index if not exists notifications_post on public.notifications (post_id) where post_id is not null;
create index if not exists notifications_reply on public.notifications (reply_id) where reply_id is not null;

alter table public.notifications enable row level security;

/* ------------------------------------------------------------------ delivering one */

-- Puts one notification in a student's inbox. Quietly does nothing for a repeat (same dedupe key). Each inbox keeps the
-- newest 100: older ones are dropped so it can never grow without limit.
create or replace function public.notif_push(
  p_user text, p_kind text, p_actor text, p_subject text, p_body text, p_post uuid, p_reply uuid, p_dedupe text
)
returns void
language plpgsql
as $$
begin
  if p_user is null or length(p_user) < 4 then
    return;
  end if;
  insert into public.notifications (user_id, kind, actor_name, subject, body, post_id, reply_id, dedupe)
  values (p_user, p_kind, nullif(left(p_actor, 40), ''), left(coalesce(p_subject, ''), 140), left(coalesce(p_body, ''), 300), p_post, p_reply, p_dedupe)
  on conflict (user_id, dedupe) where dedupe is not null do nothing;

  delete from public.notifications
   where user_id = p_user
     and id in (select id from public.notifications where user_id = p_user order by created_at desc, id desc offset 100);
end;
$$;

/* ------------------------------------------------------------------ the triggers */

-- Someone replied to a question: tell whoever asked it (not when they answer their own question).
create or replace function public.notif_on_reply()
returns trigger
language plpgsql
as $$
declare
  p public.forum_posts;
begin
  select * into p from public.forum_posts where id = new.post_id;
  if found and p.status = 'visible' and p.user_id <> new.user_id then
    perform public.notif_push(p.user_id, 'reply', new.author_name, p.title, new.body, p.id, new.id, 'reply:' || new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists notif_reply on public.forum_replies;
create trigger notif_reply after insert on public.forum_replies
  for each row execute function public.notif_on_reply();

-- The asker chose an answer: tell whoever wrote it (not when the asker chose their own reply).
create or replace function public.notif_on_solved()
returns trigger
language plpgsql
as $$
declare
  author text;
begin
  if new.solved_reply_id is not null and new.solved_reply_id is distinct from old.solved_reply_id then
    select user_id into author from public.forum_replies where id = new.solved_reply_id;
    if author is not null and author <> new.user_id then
      perform public.notif_push(author, 'answer', new.author_name, new.title, '', new.id, new.solved_reply_id, 'answer:' || new.solved_reply_id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists notif_solved on public.forum_posts;
create trigger notif_solved after update of solved_reply_id on public.forum_posts
  for each row execute function public.notif_on_solved();

-- A like on a question or a reply: tell its author (never for liking your own).
create or replace function public.notif_on_like()
returns trigger
language plpgsql
as $$
declare
  author text;
  question public.forum_posts;
  reply_id uuid := null;
begin
  if new.kind = 'post' then
    select * into question from public.forum_posts where id = new.target_id and status = 'visible';
    author := question.user_id;
  else
    select r.user_id into author from public.forum_replies r where r.id = new.target_id and r.status = 'visible';
    select p.* into question from public.forum_posts p join public.forum_replies r on r.post_id = p.id where r.id = new.target_id and p.status = 'visible';
    reply_id := new.target_id;
  end if;
  if author is not null and question.id is not null and author <> new.user_id then
    perform public.notif_push(author, 'like', null, question.title, '', question.id, reply_id, 'like:' || new.kind || ':' || new.target_id || ':' || new.user_id);
  end if;
  return new;
end;
$$;

drop trigger if exists notif_like on public.forum_likes;
create trigger notif_like after insert on public.forum_likes
  for each row execute function public.notif_on_like();

-- A deleted question or reply takes the notifications about it away, so the inbox never points at nothing.
create or replace function public.notif_on_post_gone()
returns trigger
language plpgsql
as $$
begin
  delete from public.notifications where post_id = old.id;
  return old;
end;
$$;

drop trigger if exists notif_post_gone on public.forum_posts;
create trigger notif_post_gone after delete on public.forum_posts
  for each row execute function public.notif_on_post_gone();

create or replace function public.notif_on_reply_gone()
returns trigger
language plpgsql
as $$
begin
  delete from public.notifications where reply_id = old.id;
  return old;
end;
$$;

drop trigger if exists notif_reply_gone on public.forum_replies;
create trigger notif_reply_gone after delete on public.forum_replies
  for each row execute function public.notif_on_reply_gone();

/* ------------------------------------------------------------------ reading */

-- What counts as showing: a notification about a question that has since been hidden (after reports) is not shown.
create or replace function public.notif_shown(n public.notifications)
returns boolean
language sql
stable
as $$
  select n.post_id is null or exists (select 1 from public.forum_posts p where p.id = n.post_id and p.status = 'visible');
$$;

-- The student's unread count.
create or replace function public.notif_unread(p_user text)
returns integer
language sql
stable
as $$
  select count(*)::integer from public.notifications n where n.user_id = p_user and n.read_at is null and public.notif_shown(n);
$$;

-- The inbox, newest first, 20 a page: {"items": [...], "next": <createdAt to pass as p_before, or null>, "unread": 3}
create or replace function public.notif_list(p_user text, p_before timestamptz, p_limit integer)
returns jsonb
language plpgsql
stable
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  items jsonb;
  n integer;
  last_at timestamptz;
begin
  with page as (
    select x.*
      from public.notifications x
     where x.user_id = p_user
       and public.notif_shown(x)
       and (p_before is null or x.created_at < p_before)
     order by x.created_at desc, x.id desc
     limit lim
  )
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'id', page.id, 'kind', page.kind, 'actor', page.actor_name, 'subject', page.subject, 'body', page.body,
             'postId', page.post_id, 'replyId', page.reply_id, 'read', page.read_at is not null, 'createdAt', page.created_at)
           order by page.created_at desc, page.id desc), '[]'::jsonb),
         count(*),
         min(page.created_at)
    into items, n, last_at
    from page;

  return jsonb_build_object('items', items, 'next', case when n = lim then last_at else null end, 'unread', public.notif_unread(p_user));
end;
$$;

/* ------------------------------------------------------------------ changing */

-- Marks some notifications read (only the student's own), or all of them when p_ids is null. Returns the unread count left.
create or replace function public.notif_mark_read(p_user text, p_ids uuid[])
returns integer
language plpgsql
as $$
begin
  update public.notifications
     set read_at = now()
   where user_id = p_user and read_at is null and (p_ids is null or id = any (p_ids));
  return public.notif_unread(p_user);
end;
$$;

-- Removes one notification of the student's own. {"ok": false, "error": "not_found"} when it is not theirs or not there.
create or replace function public.notif_delete(p_user text, p_id uuid)
returns jsonb
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.notifications where id = p_id and user_id = p_user;
  get diagnostics n = row_count;
  if n = 0 then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'unread', public.notif_unread(p_user));
end;
$$;

-- Empties the student's inbox. Returns how many were removed.
create or replace function public.notif_clear(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.notifications where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Account deletion: the inbox leaves with the student.
create or replace function public.notif_delete_user(p_user text)
returns integer
language sql
as $$
  with gone as (delete from public.notifications where user_id = p_user returning 1)
  select count(*)::integer from gone;
$$;

/* ------------------------------------------------------------------ owner: a message to every student */

-- Run in the SQL editor to send one message to every student who has an account:
--     select public.notif_announce('Mock exams are live', 'Open Practice to try the new GCE mocks.');
-- Returns how many students it reached. Sending the same title and message again does nothing for students who already have it.
create or replace function public.notif_announce(p_title text, p_body text)
returns integer
language plpgsql
as $$
declare
  key text := 'announce:' || md5(coalesce(p_title, '') || '|' || coalesce(p_body, ''));
  who text;
  sent integer := 0;
begin
  if p_title is null or btrim(p_title) = '' then
    raise exception 'An announcement needs a title.';
  end if;
  for who in select distinct user_id from public.user_data loop
    if not exists (select 1 from public.notifications where user_id = who and dedupe = key) then
      perform public.notif_push(who, 'announcement', null, btrim(p_title), coalesce(btrim(p_body), ''), null, null, key);
      sent := sent + 1;
    end if;
  end loop;
  return sent;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.notifications from anon, authenticated;
    revoke all on function public.notif_push(text, text, text, text, text, uuid, uuid, text) from public, anon, authenticated;
    revoke all on function public.notif_on_reply() from public, anon, authenticated;
    revoke all on function public.notif_on_solved() from public, anon, authenticated;
    revoke all on function public.notif_on_like() from public, anon, authenticated;
    revoke all on function public.notif_on_post_gone() from public, anon, authenticated;
    revoke all on function public.notif_on_reply_gone() from public, anon, authenticated;
    revoke all on function public.notif_shown(public.notifications) from public, anon, authenticated;
    revoke all on function public.notif_unread(text) from public, anon, authenticated;
    revoke all on function public.notif_list(text, timestamptz, integer) from public, anon, authenticated;
    revoke all on function public.notif_mark_read(text, uuid[]) from public, anon, authenticated;
    revoke all on function public.notif_delete(text, uuid) from public, anon, authenticated;
    revoke all on function public.notif_clear(text) from public, anon, authenticated;
    revoke all on function public.notif_delete_user(text) from public, anon, authenticated;
    revoke all on function public.notif_announce(text, text) from public, anon, authenticated;
  end if;
end;
$$;
