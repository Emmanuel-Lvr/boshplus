-- BoshPlus: the whole database setup in one file (migrations 0001 to 0007, in order).
-- Paste all of it into the Supabase SQL Editor and press Run. Safe to run again: it only adds what is missing.
-- Generated from supabase/migrations by scripts/backend/build-setup-sql.mjs: change the migrations, not this file.

/* ================================================================== 0001_user_data.sql */

-- BoshPlus cloud sync: one small JSON document per student per area of the app.
--
-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query), or with `supabase db push`.
--
-- Who may touch this data: only our own server (src/app/api/sync+api.ts), using the Supabase *secret* key. The server
-- first checks the student's Clerk session token and only ever passes that student's own id. The app itself never talks
-- to Supabase, and the anonymous / signed-in Supabase roles are locked out below.

create table if not exists public.user_data (
  -- The Clerk user id (for example user_2abc...). Not a Supabase auth user: accounts live in Clerk.
  user_id    text        not null check (length(user_id) between 4 and 128),
  -- Which part of the app the document belongs to.
  key        text        not null check (key in ('profile', 'progress', 'mistakes', 'chats', 'settings')),
  -- Goes up by one on every save. A save must name the version it was based on, so two phones cannot silently
  -- overwrite each other: the second one is told it is out of date and merges first.
  version    integer     not null default 1 check (version >= 1),
  data       jsonb       not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 400000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Row level security on with no policies: nobody but the service role gets in.
alter table public.user_data enable row level security;

-- Saves a document if (and only if) `p_base` is the version currently stored; 0 means "there is nothing stored yet".
--   saved:     {"ok": true,  "version": <new version>}
--   out of date: {"ok": false, "version": <current>, "data": <current document>, "updated_at": ...}
create or replace function public.sync_put(p_user text, p_key text, p_base integer, p_data jsonb)
returns jsonb
language plpgsql
as $$
declare
  v integer;
  cur record;
begin
  if p_base = 0 then
    insert into public.user_data (user_id, key, version, data)
    values (p_user, p_key, 1, p_data)
    on conflict (user_id, key) do nothing;
    if found then
      return jsonb_build_object('ok', true, 'version', 1);
    end if;
  else
    update public.user_data
       set data = p_data, version = version + 1, updated_at = now()
     where user_id = p_user and key = p_key and version = p_base
    returning version into v;
    if found then
      return jsonb_build_object('ok', true, 'version', v);
    end if;
  end if;

  select version, data, updated_at into cur from public.user_data where user_id = p_user and key = p_key;
  if not found then
    -- Asked to update a document that does not exist (for example it was deleted): start again from nothing.
    return jsonb_build_object('ok', false, 'version', 0, 'data', null, 'updated_at', null);
  end if;
  return jsonb_build_object('ok', false, 'version', cur.version, 'data', cur.data, 'updated_at', cur.updated_at);
end;
$$;

-- Every document of one student: {"progress": {"version": 3, "data": {...}, "updated_at": "..."}, ...}
create or replace function public.sync_get_all(p_user text)
returns jsonb
language sql
stable
as $$
  select coalesce(
    jsonb_object_agg(key, jsonb_build_object('version', version, 'data', data, 'updated_at', updated_at)),
    '{}'::jsonb
  )
  from public.user_data
  where user_id = p_user;
$$;

-- Forgets a student completely (account deletion). Returns how many documents were removed.
create or replace function public.sync_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.user_data where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Forgets one document of one student (for example the chat backup, when the student turns it off). Returns how many were removed.
create or replace function public.sync_delete_doc(p_user text, p_key text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.user_data where user_id = p_user and key = p_key;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.user_data from anon, authenticated;
    revoke all on function public.sync_put(text, text, integer, jsonb) from public, anon, authenticated;
    revoke all on function public.sync_get_all(text) from public, anon, authenticated;
    revoke all on function public.sync_delete_user(text) from public, anon, authenticated;
    revoke all on function public.sync_delete_doc(text, text) from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0002_community.sql */

-- BoshPlus student forum: questions, replies, likes and reports.
--
-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query), after 0001_user_data.sql.
-- It can be run again safely.
--
-- Who may touch this data: only our own server (src/app/api/community+api.ts), using the Supabase *secret* key. The server
-- first checks the student's Clerk session token and only ever passes that student's own id, and it checks every post and
-- reply with the safety rules (src/server/community-safety.ts) before it gets here. The app itself never talks to Supabase,
-- and the anonymous / signed-in Supabase roles are locked out at the bottom.

-- Stops with a plain message if an earlier migration has not been run, instead of failing later with a confusing error.
do $$
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first (this one needs the table public.user_data). The migrations go in order: 0001, 0002, 0003, 0004, 0005.';
  end if;
end;
$$;

create table if not exists public.forum_posts (
  id              uuid        primary key default gen_random_uuid(),
  -- The Clerk user id of the author. Never sent to other students.
  user_id         text        not null check (length(user_id) between 4 and 128),
  -- Shown to other students: a first name and a level, nothing else.
  author_name     text        not null check (length(author_name) between 1 and 40),
  author_level    integer     not null default 1 check (author_level between 1 and 999),
  -- The academic path the post belongs to (GCE_OL, GCE_AL, HND, BTS): students only see their own path's forum.
  path            text        not null check (path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  -- A subject id from the catalogue, or 'general' / 'papers'.
  topic           text        not null check (topic ~ '^[a-z0-9-]{1,60}$'),
  title           text        not null check (char_length(title) between 5 and 140),
  body            text        not null check (char_length(body) <= 2000),
  -- 'hidden' = taken down after reports; it is kept for review, not shown.
  status          text        not null default 'visible' check (status in ('visible', 'hidden')),
  solved_reply_id uuid,
  like_count      integer     not null default 0 check (like_count >= 0),
  reply_count     integer     not null default 0 check (reply_count >= 0),
  created_at      timestamptz not null default now()
);

create table if not exists public.forum_replies (
  id           uuid        primary key default gen_random_uuid(),
  post_id      uuid        not null references public.forum_posts (id) on delete cascade,
  user_id      text        not null check (length(user_id) between 4 and 128),
  author_name  text        not null check (length(author_name) between 1 and 40),
  author_level integer     not null default 1 check (author_level between 1 and 999),
  body         text        not null check (char_length(body) between 1 and 1500),
  status       text        not null default 'visible' check (status in ('visible', 'hidden')),
  like_count   integer     not null default 0 check (like_count >= 0),
  created_at   timestamptz not null default now()
);

-- One like per student per post or reply.
create table if not exists public.forum_likes (
  user_id   text not null,
  kind      text not null check (kind in ('post', 'reply')),
  target_id uuid not null,
  primary key (user_id, kind, target_id)
);

-- One report per student per post or reply. Three different students reporting hides it (see forum_report).
create table if not exists public.forum_reports (
  reporter_id text        not null,
  kind        text        not null check (kind in ('post', 'reply')),
  target_id   uuid        not null,
  reason      text        not null default 'other' check (reason in ('unsafe', 'personal_info', 'spam', 'wrong', 'other')),
  created_at  timestamptz not null default now(),
  primary key (reporter_id, kind, target_id)
);

create index if not exists forum_posts_feed on public.forum_posts (path, created_at desc) where status = 'visible';
create index if not exists forum_posts_user on public.forum_posts (user_id);
create index if not exists forum_replies_post on public.forum_replies (post_id, created_at);
create index if not exists forum_replies_user on public.forum_replies (user_id);
create index if not exists forum_reports_target on public.forum_reports (kind, target_id);

-- Row level security on with no policies: nobody but the service role gets in.
alter table public.forum_posts enable row level security;
alter table public.forum_replies enable row level security;
alter table public.forum_likes enable row level security;
alter table public.forum_reports enable row level security;

/* ------------------------------------------------------------------ how a row is shown to a student */

create or replace function public.forum_post_json(p public.forum_posts, p_user text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', p.id,
    'authorName', p.author_name,
    'authorLevel', p.author_level,
    'topic', p.topic,
    'title', p.title,
    'body', p.body,
    'likes', p.like_count,
    'replies', p.reply_count,
    'solved', p.solved_reply_id is not null,
    'solvedReplyId', p.solved_reply_id,
    'createdAt', p.created_at,
    'liked', exists (select 1 from public.forum_likes l where l.user_id = p_user and l.kind = 'post' and l.target_id = p.id),
    'mine', p.user_id = p_user
  );
$$;

create or replace function public.forum_reply_json(r public.forum_replies, p_user text, p_post_author text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', r.id,
    'authorName', r.author_name,
    'authorLevel', r.author_level,
    'body', r.body,
    'likes', r.like_count,
    'createdAt', r.created_at,
    'liked', exists (select 1 from public.forum_likes l where l.user_id = p_user and l.kind = 'reply' and l.target_id = r.id),
    'mine', r.user_id = p_user,
    -- The asker's own reply to their question is never "the answer", but it is still shown.
    'byAsker', r.user_id = p_post_author
  );
$$;

/* ------------------------------------------------------------------ who is writing */

-- The student's total XP from their synced progress (0 when nothing is synced yet). The server turns it into the level
-- shown next to their name, so a level on a post is never something the app claims.
create or replace function public.forum_author_xp(p_user text)
returns bigint
language sql
stable
as $$
  select coalesce(
    (select case when (data ->> 'totalXp') ~ '^[0-9]{1,12}$' then (data ->> 'totalXp')::bigint else 0 end
       from public.user_data where user_id = p_user and key = 'progress'),
    0
  );
$$;

/* ------------------------------------------------------------------ reading */

-- The newest visible posts of one path, optionally one topic and/or containing some words.
--   returns {"posts": [...], "next": <createdAt to pass as p_before for the next page, or null>}
create or replace function public.forum_list(p_user text, p_path text, p_topic text, p_q text, p_before timestamptz, p_limit integer)
returns jsonb
language plpgsql
stable
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  pattern text := null;
  rows_json jsonb;
  n integer;
  last_at timestamptz;
begin
  if p_q is not null and length(btrim(p_q)) > 0 then
    -- Words typed by a student are text to find, not a pattern: switch the LIKE wildcards off.
    pattern := '%' || replace(replace(replace(btrim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  with page as (
    select p.*
      from public.forum_posts p
     where p.path = p_path
       and p.status = 'visible'
       and (p_topic is null or p_topic = 'all' or p.topic = p_topic)
       and (pattern is null or p.title ilike pattern or p.body ilike pattern)
       and (p_before is null or p.created_at < p_before)
     order by p.created_at desc, p.id
     limit lim
  )
  select coalesce(jsonb_agg(public.forum_post_json(page, p_user) order by page.created_at desc, page.id), '[]'::jsonb),
         count(*),
         min(page.created_at)
    into rows_json, n, last_at
    from page;

  return jsonb_build_object('posts', rows_json, 'next', case when n = lim then last_at else null end);
end;
$$;

-- One post with its replies, oldest first. {"ok": false, "error": "not_found"} when there is no such visible post.
create or replace function public.forum_get(p_user text, p_post uuid)
returns jsonb
language plpgsql
stable
as $$
declare
  p public.forum_posts;
begin
  select * into p from public.forum_posts where id = p_post and status = 'visible';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object(
    'ok', true,
    'post', public.forum_post_json(p, p_user),
    'replies', (
      select coalesce(jsonb_agg(public.forum_reply_json(r, p_user, p.user_id) order by r.created_at, r.id), '[]'::jsonb)
        from public.forum_replies r
       where r.post_id = p.id and r.status = 'visible'
    )
  );
end;
$$;

/* ------------------------------------------------------------------ writing */

create or replace function public.forum_create_post(p_user text, p_name text, p_level integer, p_path text, p_topic text, p_title text, p_body text)
returns jsonb
language plpgsql
as $$
declare
  p public.forum_posts;
begin
  insert into public.forum_posts (user_id, author_name, author_level, path, topic, title, body)
  values (p_user, p_name, greatest(coalesce(p_level, 1), 1), p_path, p_topic, p_title, coalesce(p_body, ''))
  returning * into p;
  return jsonb_build_object('ok', true, 'post', public.forum_post_json(p, p_user));
end;
$$;

create or replace function public.forum_create_reply(p_user text, p_name text, p_level integer, p_post uuid, p_body text)
returns jsonb
language plpgsql
as $$
declare
  p public.forum_posts;
  r public.forum_replies;
begin
  -- Locks the post's row so two replies at once do not lose a count.
  select * into p from public.forum_posts where id = p_post and status = 'visible' for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  insert into public.forum_replies (post_id, user_id, author_name, author_level, body)
  values (p_post, p_user, p_name, greatest(coalesce(p_level, 1), 1), p_body)
  returning * into r;
  update public.forum_posts set reply_count = reply_count + 1 where id = p_post;
  return jsonb_build_object('ok', true, 'reply', public.forum_reply_json(r, p_user, p.user_id));
end;
$$;

-- Likes or un-likes. {"ok": true, "liked": true, "likes": 5}
create or replace function public.forum_toggle_like(p_user text, p_kind text, p_id uuid)
returns jsonb
language plpgsql
as $$
declare
  removed integer;
  total integer;
begin
  if p_kind = 'post' then
    perform 1 from public.forum_posts where id = p_id and status = 'visible' for update;
  else
    perform 1 from public.forum_replies where id = p_id and status = 'visible' for update;
  end if;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  delete from public.forum_likes where user_id = p_user and kind = p_kind and target_id = p_id;
  get diagnostics removed = row_count;
  if removed = 0 then
    insert into public.forum_likes (user_id, kind, target_id) values (p_user, p_kind, p_id);
  end if;

  select count(*) into total from public.forum_likes where kind = p_kind and target_id = p_id;
  if p_kind = 'post' then
    update public.forum_posts set like_count = total where id = p_id;
  else
    update public.forum_replies set like_count = total where id = p_id;
  end if;
  return jsonb_build_object('ok', true, 'liked', removed = 0, 'likes', total);
end;
$$;

-- The person who asked marks the reply that answered them (or clears it with a null reply).
create or replace function public.forum_mark_solved(p_user text, p_post uuid, p_reply uuid)
returns jsonb
language plpgsql
as $$
declare
  p public.forum_posts;
begin
  select * into p from public.forum_posts where id = p_post and status = 'visible' for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if p.user_id <> p_user then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_reply is not null and not exists (select 1 from public.forum_replies where id = p_reply and post_id = p_post and status = 'visible') then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  update public.forum_posts set solved_reply_id = p_reply where id = p_post;
  return jsonb_build_object('ok', true, 'solvedReplyId', p_reply);
end;
$$;

-- Reports a post or reply. The third different student to report it hides it until it has been looked at.
create or replace function public.forum_report(p_user text, p_kind text, p_id uuid, p_reason text)
returns jsonb
language plpgsql
as $$
declare
  author text;
  total integer;
  hide_at constant integer := 3;
begin
  if p_kind = 'post' then
    select user_id into author from public.forum_posts where id = p_id and status = 'visible';
  else
    select user_id into author from public.forum_replies where id = p_id and status = 'visible';
  end if;
  if author is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if author = p_user then
    return jsonb_build_object('ok', false, 'error', 'own_content');
  end if;

  insert into public.forum_reports (reporter_id, kind, target_id, reason)
  values (p_user, p_kind, p_id, coalesce(p_reason, 'other'))
  on conflict (reporter_id, kind, target_id) do nothing;

  select count(*) into total from public.forum_reports where kind = p_kind and target_id = p_id;
  if total >= hide_at then
    if p_kind = 'post' then
      update public.forum_posts set status = 'hidden' where id = p_id;
    else
      update public.forum_replies set status = 'hidden' where id = p_id;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'hidden', total >= hide_at);
end;
$$;

-- Deletes the student's own post (its replies go with it) or reply.
create or replace function public.forum_delete(p_user text, p_kind text, p_id uuid)
returns jsonb
language plpgsql
as $$
declare
  n integer;
  parent uuid;
begin
  if p_kind = 'post' then
    delete from public.forum_posts where id = p_id and user_id = p_user;
    get diagnostics n = row_count;
    if n > 0 then
      delete from public.forum_likes where kind = 'post' and target_id = p_id;
      delete from public.forum_reports where kind = 'post' and target_id = p_id;
    end if;
  else
    delete from public.forum_replies where id = p_id and user_id = p_user returning post_id into parent;
    get diagnostics n = row_count;
    if n > 0 then
      delete from public.forum_likes where kind = 'reply' and target_id = p_id;
      delete from public.forum_reports where kind = 'reply' and target_id = p_id;
      update public.forum_posts
         set reply_count = greatest(reply_count - 1, 0),
             solved_reply_id = case when solved_reply_id = p_id then null else solved_reply_id end
       where id = parent;
    end if;
  end if;
  if n = 0 then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Account deletion: everything the student wrote, liked or reported leaves with them. Returns how many posts and replies were removed.
create or replace function public.forum_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  removed integer := 0;
  n integer;
begin
  -- Their replies on other people's posts: fix those posts' counts, and un-solve any post that relied on one.
  update public.forum_posts p
     set reply_count = greatest(p.reply_count - c.n, 0)
    from (select post_id, count(*)::integer as n from public.forum_replies where user_id = p_user group by post_id) c
   where p.id = c.post_id;
  update public.forum_posts set solved_reply_id = null
   where solved_reply_id in (select id from public.forum_replies where user_id = p_user);
  delete from public.forum_likes where kind = 'reply' and target_id in (select id from public.forum_replies where user_id = p_user);
  delete from public.forum_reports where kind = 'reply' and target_id in (select id from public.forum_replies where user_id = p_user);
  delete from public.forum_replies where user_id = p_user;
  get diagnostics n = row_count;
  removed := removed + n;

  -- Their posts (the replies under them cascade).
  delete from public.forum_likes where kind = 'post' and target_id in (select id from public.forum_posts where user_id = p_user);
  delete from public.forum_reports where kind = 'post' and target_id in (select id from public.forum_posts where user_id = p_user);
  delete from public.forum_posts where user_id = p_user;
  get diagnostics n = row_count;
  removed := removed + n;

  -- Their likes and reports on other people's content: take the likes back off the counts.
  with mine as (select kind, target_id from public.forum_likes where user_id = p_user)
  update public.forum_posts p set like_count = greatest(p.like_count - 1, 0)
    from mine where mine.kind = 'post' and mine.target_id = p.id;
  with mine as (select kind, target_id from public.forum_likes where user_id = p_user)
  update public.forum_replies r set like_count = greatest(r.like_count - 1, 0)
    from mine where mine.kind = 'reply' and mine.target_id = r.id;
  delete from public.forum_likes where user_id = p_user;
  delete from public.forum_reports where reporter_id = p_user;
  return removed;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.forum_posts, public.forum_replies, public.forum_likes, public.forum_reports from anon, authenticated;
    revoke all on function public.forum_post_json(public.forum_posts, text) from public, anon, authenticated;
    revoke all on function public.forum_reply_json(public.forum_replies, text, text) from public, anon, authenticated;
    revoke all on function public.forum_list(text, text, text, text, timestamptz, integer) from public, anon, authenticated;
    revoke all on function public.forum_author_xp(text) from public, anon, authenticated;
    revoke all on function public.forum_get(text, uuid) from public, anon, authenticated;
    revoke all on function public.forum_create_post(text, text, integer, text, text, text, text) from public, anon, authenticated;
    revoke all on function public.forum_create_reply(text, text, integer, uuid, text) from public, anon, authenticated;
    revoke all on function public.forum_toggle_like(text, text, uuid) from public, anon, authenticated;
    revoke all on function public.forum_mark_solved(text, uuid, uuid) from public, anon, authenticated;
    revoke all on function public.forum_report(text, text, uuid, text) from public, anon, authenticated;
    revoke all on function public.forum_delete(text, text, uuid) from public, anon, authenticated;
    revoke all on function public.forum_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0003_league.sql */

-- BoshPlus Weekly League: a ranking of students on the same course by the XP they earned this week.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql. It can be run again safely.
--
-- There is no new table. The ranking is worked out from what the app already syncs for each student (see 0001):
--   progress.daily     XP earned on each day ("2026-10-09": {"xp": 120, ...})
--   progress.totalXp   for the level shown next to the name
--   profile            the first name and the course (academic.path)
--   settings.leagueJoined   true only when the student chose to join the league
-- A student is listed only when they have joined, so nobody appears on a leaderboard without having said yes.
--
-- Only our own server (src/app/api/league+api.ts, with the Supabase *secret* key) can call this; it passes the caller's own id
-- (checked from their Clerk token) and never returns anybody's id.

-- Stops with a plain message if an earlier migration has not been run, instead of failing later with a confusing error.
do $$
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first (this one needs the table public.user_data). The migrations go in order: 0001, 0002, 0003, 0004, 0005.';
  end if;
end;
$$;

-- XP counted per student per day. A day can hold a lot of study but not an unlimited amount, so one forged number cannot
-- put a student at the top by itself. (The documents come from the students' own phones, so this is a guard, not proof.)
create or replace function public.league_board(p_user text, p_path text, p_from text, p_to text, p_limit integer)
returns jsonb
language plpgsql
stable
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  day_cap constant bigint := 2000;
  result jsonb;
begin
  with members as (
    select pr.user_id,
           pr.data as progress,
           coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student') as name
      from public.user_data pr
      join public.user_data pf on pf.user_id = pr.user_id and pf.key = 'profile'
      join public.user_data st on st.user_id = pr.user_id and st.key = 'settings'
     where pr.key = 'progress'
       and pf.data #>> '{academic,path}' = p_path
       and st.data ->> 'leagueJoined' = 'true'
  ),
  scored as (
    select m.user_id,
           m.name,
           case when (m.progress ->> 'totalXp') ~ '^[0-9]{1,12}$' then (m.progress ->> 'totalXp')::bigint else 0 end as total_xp,
           coalesce((
             select sum(least((d.value ->> 'xp')::bigint, day_cap))
               from jsonb_each(case when jsonb_typeof(m.progress -> 'daily') = 'object' then m.progress -> 'daily' else '{}'::jsonb end) d
              where d.key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                and d.key >= p_from and d.key <= p_to
                and jsonb_typeof(d.value) = 'object'
                and (d.value ->> 'xp') ~ '^[0-9]{1,7}$'
           ), 0)::bigint as xp
      from members m
  ),
  -- Students with the same XP share a rank; students with no XP this week are not ranked yet.
  ranked as (
    select s.*, rank() over (order by s.xp desc) as rnk
      from scored s
     where s.xp > 0
  )
  select jsonb_build_object(
    'total', (select count(*) from ranked),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('rank', t.rnk, 'name', t.name, 'xp', t.xp, 'totalXp', t.total_xp, 'mine', t.user_id = p_user) order by t.rnk, t.name, t.user_id)
        from (select * from ranked order by rnk, name, user_id limit lim) t
    ), '[]'::jsonb),
    -- null when the caller has not joined. `above` is the nearest student ahead of them, for "only N XP to pass ...".
    'you', (
      select jsonb_build_object(
               'name', s.name,
               'xp', s.xp,
               'totalXp', s.total_xp,
               'rank', r.rnk,
               'above', (select jsonb_build_object('rank', a.rnk, 'name', a.name, 'xp', a.xp)
                           from ranked a
                          where a.xp > s.xp
                          order by a.xp asc, a.name, a.user_id
                          limit 1)
             )
        from scored s
        left join ranked r on r.user_id = s.user_id
       where s.user_id = p_user
    )
  )
  into result;

  return result;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.league_board(text, text, text, text, integer) from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0004_entitlements.sql */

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

/* ================================================================== 0005_forum_followups.sql */

-- Forum follow-ups: a review queue for the owner, and "new replies to your questions" for students.
--
-- Run this once in the Supabase SQL editor, after 0002_community.sql. It can be run again safely.
-- Only our own server (with the Supabase *secret* key) can call these; the app never talks to Supabase.

-- Stops with a plain message if an earlier migration has not been run, instead of failing later with a confusing error.
do $$
begin
  if to_regclass('public.forum_reports') is null then
    raise exception 'Run 0002_community.sql first (this one needs the table public.forum_reports). The migrations go in order: 0001, 0002, 0003, 0004, 0005.';
  end if;
end;
$$;

/* ------------------------------------------------------------------ owner: review reported and hidden posts */

-- Everything that was reported or hidden, hidden first, then the most reported, then the newest.
-- Each item: {kind, id, postId, authorId, authorName, authorLevel, path, topic, title, body, status, createdAt, reports, reasons}
-- `title` is the question's title for both posts and replies (a reply is shown under its question).
-- Only the owner's moderation screen sees author ids.
create or replace function public.forum_review_list(p_limit integer default 50)
returns jsonb
language sql
stable
as $$
  with by_reason as (
    select kind, target_id, reason, count(*)::int as c from public.forum_reports group by kind, target_id, reason
  ),
  rep as (
    select kind, target_id, sum(c)::int as n, jsonb_object_agg(reason, c) as reasons from by_reason group by kind, target_id
  ),
  items as (
    select 'post'::text as kind, p.id, p.id as post_id, p.user_id, p.author_name, p.author_level, p.path, p.topic, p.title, p.body, p.status, p.created_at,
           coalesce(rep.n, 0) as n, coalesce(rep.reasons, '{}'::jsonb) as reasons
      from public.forum_posts p
      left join rep on rep.kind = 'post' and rep.target_id = p.id
     where p.status = 'hidden' or coalesce(rep.n, 0) > 0
    union all
    select 'reply', r.id, r.post_id, r.user_id, r.author_name, r.author_level, p.path, p.topic, p.title, r.body, r.status, r.created_at,
           coalesce(rep.n, 0), coalesce(rep.reasons, '{}'::jsonb)
      from public.forum_replies r
      join public.forum_posts p on p.id = r.post_id
      left join rep on rep.kind = 'reply' and rep.target_id = r.id
     where r.status = 'hidden' or coalesce(rep.n, 0) > 0
  )
  select coalesce(jsonb_agg(
           jsonb_build_object('kind', i.kind, 'id', i.id, 'postId', i.post_id, 'authorId', i.user_id, 'authorName', i.author_name, 'authorLevel', i.author_level,
                              'path', i.path, 'topic', i.topic, 'title', i.title, 'body', i.body, 'status', i.status, 'createdAt', i.created_at,
                              'reports', i.n, 'reasons', i.reasons)
           order by (i.status = 'hidden') desc, i.n desc, i.created_at desc, i.id), '[]'::jsonb)
    from (
      select * from items order by (status = 'hidden') desc, n desc, created_at desc, id
      limit least(greatest(coalesce(p_limit, 50), 1), 200)
    ) i;
$$;

-- The owner's decision on one item:
--   'keep'   it is fine: show it (if it was hidden) and clear its reports, so it takes three new reports to hide it again
--   'remove' delete it for good (a post takes its replies with it)
create or replace function public.forum_review_decide(p_kind text, p_id uuid, p_action text)
returns jsonb
language plpgsql
as $$
declare
  n integer;
  parent uuid;
begin
  if p_kind not in ('post', 'reply') or p_action not in ('keep', 'remove') then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;

  if p_action = 'keep' then
    if p_kind = 'post' then
      update public.forum_posts set status = 'visible' where id = p_id;
    else
      update public.forum_replies set status = 'visible' where id = p_id;
    end if;
    get diagnostics n = row_count;
    if n = 0 then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    delete from public.forum_reports where kind = p_kind and target_id = p_id;
    return jsonb_build_object('ok', true);
  end if;

  if p_kind = 'post' then
    delete from public.forum_posts where id = p_id;
    get diagnostics n = row_count;
    if n > 0 then
      delete from public.forum_likes where kind = 'post' and target_id = p_id;
      delete from public.forum_reports where kind = 'post' and target_id = p_id;
    end if;
  else
    delete from public.forum_replies where id = p_id returning post_id into parent;
    get diagnostics n = row_count;
    if n > 0 then
      delete from public.forum_likes where kind = 'reply' and target_id = p_id;
      delete from public.forum_reports where kind = 'reply' and target_id = p_id;
      update public.forum_posts
         set reply_count = greatest(reply_count - 1, 0),
             solved_reply_id = case when solved_reply_id = p_id then null else solved_reply_id end
       where id = parent;
    end if;
  end if;
  if n = 0 then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

/* ------------------------------------------------------------------ students: new replies to my questions */

-- The student's own visible questions that other students have replied to (their own replies do not count), newest reply first:
-- [{id, title, replies, latestAt}]. The app remembers how many replies the student has seen on each and shows the difference.
create or replace function public.forum_my_activity(p_user text, p_limit integer default 30)
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'replies', x.n, 'latestAt', x.latest) order by x.latest desc, x.id), '[]'::jsonb)
    from (
      select p.id, p.title, count(r.id)::int as n, max(r.created_at) as latest
        from public.forum_posts p
        join public.forum_replies r on r.post_id = p.id and r.status = 'visible' and r.user_id <> p.user_id
       where p.user_id = p_user and p.status = 'visible'
       group by p.id, p.title
       order by max(r.created_at) desc, p.id
       limit least(greatest(coalesce(p_limit, 30), 1), 100)
    ) x;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.forum_review_list(integer) from public, anon, authenticated;
    revoke all on function public.forum_review_decide(text, uuid, text) from public, anon, authenticated;
    revoke all on function public.forum_my_activity(text, integer) from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0006_sync_revision.sql */

-- BoshPlus: sync the review schedule (spaced repetition) to the student's account.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql. It can be run again safely.
--
-- The review schedule (which cards are due, and when) is one more small JSON document per student, kept in the same
-- table as the others. This only teaches the table the new document name, `revision`. Until it is run, the app keeps
-- the schedule on the phone only and carries on normally: nothing else is affected.

do $$
declare
  c record;
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first: this adds one more kind of document to the table it creates.';
  end if;

  -- Replace the old list of allowed document names (whatever the constraint on the `key` column happens to be called).
  for c in
    select con.conname
      from pg_constraint con
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
     where con.conrelid = 'public.user_data'::regclass
       and con.contype = 'c'
       and att.attname = 'key'
       and array_length(con.conkey, 1) = 1
  loop
    execute format('alter table public.user_data drop constraint %I', c.conname);
  end loop;

  alter table public.user_data
    add constraint user_data_key_check
    check (key in ('profile', 'progress', 'mistakes', 'chats', 'settings', 'revision'));
end;
$$;

-- The document names this database accepts. Read-only: it is what the setup checker calls to see that this file was run.
create or replace function public.sync_doc_keys()
returns text[]
language sql
immutable
as $$
  select array['profile', 'progress', 'mistakes', 'chats', 'settings', 'revision'];
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.sync_doc_keys() from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0007_study_rooms.sql */

-- BoshPlus Study Rooms: a shared focus timer for a few friends.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql. It can be run again safely.
--
-- A student starts a room and shares its short code. Everyone who joins sees the same focus / break timer and who is in the
-- room right now. There is NO free text anywhere: a room's subject is one of a fixed list, and the only way to talk is a
-- handful of preset cheers, so there is nothing to moderate and nothing a stranger can write to another student.
--
-- The timer is not stored as a countdown. A room holds when it was started and the lengths of a focus block, a break and
-- the number of rounds; every phone works out where in the cycle it is from the server's clock (`now` in each answer), so
-- nobody has to keep writing the time.
--
-- Only our own server (src/app/api/room+api.ts, with the Supabase *secret* key) can call these. They take the caller's own
-- id (checked from their Clerk token) and never return anybody's id.

do $$
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first (this one reads names from public.user_data). The migrations go in order: 0001 to 0007.';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

create table if not exists public.study_rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  owner_id    text not null check (length(owner_id) between 1 and 128),
  -- One of the app's fixed subject ids (or 'general'); never typed by a student.
  subject     text not null check (subject ~ '^[a-z0-9-]{1,40}$'),
  focus_sec   integer not null check (focus_sec between 300 and 7200),
  break_sec   integer not null check (break_sec between 60 and 1800),
  rounds      integer not null check (rounds between 1 and 8),
  -- Null while the room is waiting; otherwise when the first focus block began.
  started_at  timestamptz,
  created_at  timestamptz not null default now(),
  -- Last time anybody was in the room: rooms nobody has used for 12 hours are removed.
  active_at   timestamptz not null default now()
);

create table if not exists public.study_room_members (
  room_id   uuid not null references public.study_rooms (id) on delete cascade,
  user_id   text not null check (length(user_id) between 1 and 128),
  joined_at timestamptz not null default now(),
  -- Refreshed by every poll: a member whose phone has gone quiet for a minute is shown as away.
  last_seen timestamptz not null default now(),
  -- The last preset cheer sent (an id from a fixed list) and when.
  cheer     text check (cheer is null or cheer in ('clap', 'fire', 'strong', 'coffee', 'star')),
  cheer_at  timestamptz,
  primary key (room_id, user_id)
);

-- A student is in at most one room at a time.
create unique index if not exists study_room_members_one_room on public.study_room_members (user_id);

alter table public.study_rooms enable row level security;
alter table public.study_room_members enable row level security;

/* ------------------------------------------------------------------ helpers */

-- How many students a room holds, and how long a quiet phone still counts as "here".
create or replace function public.room_capacity() returns integer language sql immutable as $$ select 8 $$;

-- Takes one student out of a room. If they owned it, the student who has been there longest becomes the owner; an empty room is removed.
create or replace function public.room_drop_member(p_room uuid, p_user text)
returns void
language plpgsql
as $$
declare
  heir text;
begin
  delete from public.study_room_members where room_id = p_room and user_id = p_user;
  if not exists (select 1 from public.study_room_members where room_id = p_room) then
    delete from public.study_rooms where id = p_room;
    return;
  end if;
  if (select owner_id from public.study_rooms where id = p_room) = p_user then
    select user_id into heir from public.study_room_members where room_id = p_room order by joined_at, user_id limit 1;
    update public.study_rooms set owner_id = heir where id = p_room;
  end if;
end;
$$;

-- Removes members who have been silent for 20 minutes, and rooms nobody has used for 12 hours.
create or replace function public.room_tidy(p_room uuid)
returns void
language plpgsql
as $$
declare
  gone record;
begin
  delete from public.study_rooms where active_at < now() - interval '12 hours';
  if p_room is null then return; end if;
  for gone in
    select user_id from public.study_room_members where room_id = p_room and last_seen < now() - interval '20 minutes'
  loop
    perform public.room_drop_member(p_room, gone.user_id);
  end loop;
end;
$$;

-- The room as one student sees it: settings, the timer's inputs, the server's clock, and who is in it. No ids.
create or replace function public.room_snapshot(p_room uuid, p_user text)
returns jsonb
language plpgsql
stable
as $$
declare
  r public.study_rooms;
  members jsonb;
begin
  select * into r from public.study_rooms where id = p_room;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student'),
           'totalXp', case when (pr.data ->> 'totalXp') ~ '^[0-9]{1,12}$' then (pr.data ->> 'totalXp')::bigint else 0 end,
           'here', m.last_seen > now() - interval '60 seconds',
           'you', m.user_id = p_user,
           'owner', m.user_id = r.owner_id,
           'cheer', case when m.cheer_at > now() - interval '15 seconds' then m.cheer else null end,
           'cheerAt', case when m.cheer_at > now() - interval '15 seconds' then m.cheer_at else null end
         ) order by m.joined_at, m.user_id), '[]'::jsonb)
    into members
    from public.study_room_members m
    left join public.user_data pf on pf.user_id = m.user_id and pf.key = 'profile'
    left join public.user_data pr on pr.user_id = m.user_id and pr.key = 'progress'
   where m.room_id = p_room;

  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'room', jsonb_build_object(
      'id', r.id,
      'code', r.code,
      'subject', r.subject,
      'focusSec', r.focus_sec,
      'breakSec', r.break_sec,
      'rounds', r.rounds,
      'startedAt', r.started_at,
      'owner', r.owner_id = p_user,
      'members', members
    )
  );
end;
$$;

/* ------------------------------------------------------------------ what the server calls */

-- The room the student is in now, or null (so the app can take them back to it).
create or replace function public.room_mine(p_user text)
returns jsonb
language sql
stable
as $$
  select coalesce((select jsonb_build_object('id', m.room_id) from public.study_room_members m where m.user_id = p_user), 'null'::jsonb);
$$;

create or replace function public.room_create(p_user text, p_subject text, p_focus integer, p_break integer, p_rounds integer)
returns jsonb
language plpgsql
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  new_id uuid;
  new_code text;
  tries integer := 0;
  old record;
begin
  perform public.room_tidy(null);
  -- Leave any room they are in.
  for old in select room_id from public.study_room_members where user_id = p_user loop
    perform public.room_drop_member(old.room_id, p_user);
  end loop;

  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    end loop;
    begin
      insert into public.study_rooms (code, owner_id, subject, focus_sec, break_sec, rounds)
      values (new_code, p_user, p_subject, p_focus, p_break, p_rounds)
      returning id into new_id;
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 20 then
        return jsonb_build_object('ok', false, 'error', 'busy');
      end if;
    end;
  end loop;

  insert into public.study_room_members (room_id, user_id) values (new_id, p_user);
  return public.room_snapshot(new_id, p_user);
end;
$$;

create or replace function public.room_join(p_user text, p_code text)
returns jsonb
language plpgsql
as $$
declare
  r public.study_rooms;
  old record;
  already boolean;
begin
  perform public.room_tidy(null);
  select * into r from public.study_rooms where code = upper(btrim(coalesce(p_code, '')));
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform public.room_tidy(r.id);
  select exists (select 1 from public.study_room_members where room_id = r.id and user_id = p_user) into already;
  if not already then
    if (select count(*) from public.study_room_members where room_id = r.id) >= public.room_capacity() then
      return jsonb_build_object('ok', false, 'error', 'full');
    end if;
    for old in select room_id from public.study_room_members where user_id = p_user and room_id <> r.id loop
      perform public.room_drop_member(old.room_id, p_user);
    end loop;
    insert into public.study_room_members (room_id, user_id) values (r.id, p_user);
  end if;
  update public.study_rooms set active_at = now() where id = r.id;
  update public.study_room_members set last_seen = now() where room_id = r.id and user_id = p_user;
  return public.room_snapshot(r.id, p_user);
end;
$$;

-- Reading the room is also how a phone says "I am here": every poll refreshes the caller's last_seen.
create or replace function public.room_state(p_user text, p_room uuid)
returns jsonb
language plpgsql
as $$
begin
  perform public.room_tidy(p_room);
  if not exists (select 1 from public.study_room_members where room_id = p_room and user_id = p_user) then
    return jsonb_build_object('ok', false, 'error', 'not_member');
  end if;
  update public.study_room_members set last_seen = now() where room_id = p_room and user_id = p_user;
  update public.study_rooms set active_at = now() where id = p_room;
  return public.room_snapshot(p_room, p_user);
end;
$$;

create or replace function public.room_start(p_user text, p_room uuid)
returns jsonb
language plpgsql
as $$
begin
  if not exists (select 1 from public.study_rooms where id = p_room and owner_id = p_user) then
    return jsonb_build_object('ok', false, 'error', case when exists (select 1 from public.study_room_members where room_id = p_room and user_id = p_user) then 'forbidden' else 'not_member' end);
  end if;
  update public.study_rooms set started_at = now(), active_at = now() where id = p_room;
  update public.study_room_members set last_seen = now() where room_id = p_room and user_id = p_user;
  return public.room_snapshot(p_room, p_user);
end;
$$;

create or replace function public.room_stop(p_user text, p_room uuid)
returns jsonb
language plpgsql
as $$
begin
  if not exists (select 1 from public.study_rooms where id = p_room and owner_id = p_user) then
    return jsonb_build_object('ok', false, 'error', case when exists (select 1 from public.study_room_members where room_id = p_room and user_id = p_user) then 'forbidden' else 'not_member' end);
  end if;
  update public.study_rooms set started_at = null, active_at = now() where id = p_room;
  return public.room_snapshot(p_room, p_user);
end;
$$;

create or replace function public.room_leave(p_user text, p_room uuid)
returns jsonb
language plpgsql
as $$
begin
  if exists (select 1 from public.study_room_members where room_id = p_room and user_id = p_user) then
    perform public.room_drop_member(p_room, p_user);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- A preset cheer. At most one every 3 seconds, so a finger held down is not a flood.
create or replace function public.room_cheer(p_user text, p_room uuid, p_kind text)
returns jsonb
language plpgsql
as $$
begin
  if p_kind is null or p_kind not in ('clap', 'fire', 'strong', 'coffee', 'star') then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  if not exists (select 1 from public.study_room_members where room_id = p_room and user_id = p_user) then
    return jsonb_build_object('ok', false, 'error', 'not_member');
  end if;
  update public.study_room_members
     set cheer = p_kind, cheer_at = now(), last_seen = now()
   where room_id = p_room and user_id = p_user
     and (cheer_at is null or cheer_at < now() - interval '3 seconds');
  return public.room_snapshot(p_room, p_user);
end;
$$;

-- Account deletion: the student leaves their room (and the rooms they own pass to someone else or are removed).
create or replace function public.room_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  old record;
  n integer := 0;
begin
  for old in select room_id from public.study_room_members where user_id = p_user loop
    perform public.room_drop_member(old.room_id, p_user);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.study_rooms, public.study_room_members from anon, authenticated;
    revoke all on function public.room_capacity() from public, anon, authenticated;
    revoke all on function public.room_drop_member(uuid, text) from public, anon, authenticated;
    revoke all on function public.room_tidy(uuid) from public, anon, authenticated;
    revoke all on function public.room_snapshot(uuid, text) from public, anon, authenticated;
    revoke all on function public.room_mine(text) from public, anon, authenticated;
    revoke all on function public.room_create(text, text, integer, integer, integer) from public, anon, authenticated;
    revoke all on function public.room_join(text, text) from public, anon, authenticated;
    revoke all on function public.room_state(text, uuid) from public, anon, authenticated;
    revoke all on function public.room_start(text, uuid) from public, anon, authenticated;
    revoke all on function public.room_stop(text, uuid) from public, anon, authenticated;
    revoke all on function public.room_leave(text, uuid) from public, anon, authenticated;
    revoke all on function public.room_cheer(text, uuid, text) from public, anon, authenticated;
    revoke all on function public.room_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;
