-- BoshPlus: the whole database setup in one file (migrations 0001 to 0034, in order).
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

  -- Already accepted (this file, or a later one that knows more names, has been run): leave the list alone. Replacing it
  -- here would drop names a later migration added, and the rows students already saved under them would break the check.
  if exists (select 1 from pg_constraint con
               join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
              where con.conrelid = 'public.user_data'::regclass and con.contype = 'c' and att.attname = 'key'
                and pg_get_constraintdef(con.oid) like '%''revision''%') then
    return;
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
-- Made only when missing, so running this file again never shortens the list a later migration (0010) wrote.
do $do$
begin
  if to_regprocedure('public.sync_doc_keys()') is null then
    create function public.sync_doc_keys()
    returns text[]
    language sql
    immutable
    as $$
      select array['profile', 'progress', 'mistakes', 'chats', 'settings', 'revision'];
    $$;
  end if;
end;
$do$;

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

/* ================================================================== 0008_hnd_bank.sql */

-- BoshPlus HND past-question bank: source PDFs, papers, questions, figures, and the student PDF requests.
--
-- Run this once in the Supabase SQL editor, after 0007. It can be run again safely.
--
-- How data gets here: services/hnd-bank reads the scanned PDFs, an admin reviews and approves each paper on their own
-- computer, and `hndbank publish` sends ONLY approved papers here with the secret key (hnd_publish_exam). Students never
-- write; they read through our server (/api/hnd), which calls the read functions below. Row level security is on with no
-- policies, and the anonymous and signed-in Supabase roles are locked out at the bottom: only the service role gets in.
--
-- Normalized: the paper's metadata lives once in hnd_exams; a question row holds the main question with its parts
-- (nested, in order) as JSON, because parts are always read together with their question.

create table if not exists public.hnd_documents (
  id           text        primary key check (id ~ '^doc_[a-f0-9]{16}$'),
  filename     text        not null,
  sha256       text        not null check (sha256 ~ '^[a-f0-9]{64}$'),
  page_count   integer     not null check (page_count >= 0),
  status       text        not null check (status in ('pending', 'processing', 'needs_review', 'verified', 'failed')),
  storage_path text        not null,
  report       jsonb,
  error        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.hnd_exams (
  id                    text        primary key check (id ~ '^[a-z0-9][a-z0-9_.-]{2,159}$'),
  document_id           text        not null references public.hnd_documents (id) on delete cascade,
  schema_version        text        not null,
  authority             text,
  qualification         text        not null default 'HND' check (qualification = 'HND'),
  exam_title            text,
  exam_year             integer     check (exam_year between 1990 and 2100),
  exam_session          text,
  specialty             text,
  specialty_codes       text[]      not null default '{}',
  subject               text,
  -- Lower-case words of the subject, for matching "Engineering Mathematics" whatever the capitals or spaces.
  subject_key           text        generated always as (lower(regexp_replace(coalesce(subject, ''), '[^A-Za-z0-9]+', ' ', 'g'))) stored,
  subject_code          text,
  paper_number          text,
  paper_type            text,
  duration              text,
  duration_minutes      integer,
  total_marks           numeric,
  credit                text,
  language              text,
  general_instructions  jsonb       not null default '[]',
  sections              jsonb       not null default '[]',
  source_filename       text        not null,
  source_pages          integer[]   not null default '{}',
  printed_page_count    integer,
  question_count        integer     not null default 0,
  extraction_confidence numeric,
  review_status         text        not null check (review_status in ('needs_review', 'verified', 'rejected')),
  review_notes          text,
  fingerprint           text        not null,
  approved_by           text,
  approved_at           timestamptz,
  published_at          timestamptz not null default now()
);

create table if not exists public.hnd_questions (
  id                    text        primary key check (id ~ '^[a-z0-9][a-z0-9_.-]{2,159}$'),
  exam_id               text        not null references public.hnd_exams (id) on delete cascade,
  position              integer     not null check (position >= 1),
  section_id            text,
  question_number       text        not null,
  label                 text        not null,
  question_text         text        not null,
  marks                 numeric,
  marks_text            text,
  question_type         text        not null,
  options               jsonb       not null default '[]',
  subquestions          jsonb       not null default '[]',
  diagrams              jsonb       not null default '[]',
  tables                jsonb       not null default '[]',
  formulas              jsonb       not null default '[]',
  unreadable            jsonb       not null default '[]',
  source_filename       text        not null,
  source_page           integer     not null,
  source_pages          integer[]   not null default '{}',
  extraction_confidence numeric,
  review_status         text        not null check (review_status in ('needs_review', 'verified', 'rejected')),
  review_flags          text[]      not null default '{}',
  -- The question, its parts and options as plain text (filled by the publisher), for word search.
  search_text           text        not null default '',
  search                tsvector    generated always as (to_tsvector('simple', search_text)) stored,
  unique (exam_id, position)
);

create table if not exists public.hnd_assets (
  id          text    primary key check (id ~ '^[a-z0-9][a-z0-9_.-]{2,159}$'),
  exam_id     text    not null references public.hnd_exams (id) on delete cascade,
  kind        text    not null,
  caption     text,
  source_page integer not null,
  bbox        jsonb   not null,
  width       integer not null,
  height      integer not null,
  sha256      text    not null,
  path        text    not null
);

-- Every student PDF made: who asked, for what, and where the file is (the same request is served from the file again).
create table if not exists public.hnd_pdf_requests (
  id           text        primary key check (id ~ '^[a-f0-9]{32,64}$'),
  user_id      text        not null,
  kind         text        not null check (kind in ('original', 'compilation', 'selection')),
  request      jsonb       not null,
  storage_path text        not null,
  pages        integer,
  created_at   timestamptz not null default now()
);

create index if not exists hnd_exams_browse on public.hnd_exams (review_status, (coalesce(exam_year, 0)) desc, id);
create index if not exists hnd_exams_codes on public.hnd_exams using gin (specialty_codes);
create index if not exists hnd_exams_subject on public.hnd_exams (subject_key);
create index if not exists hnd_exams_fingerprint on public.hnd_exams (fingerprint);
create index if not exists hnd_questions_exam on public.hnd_questions (exam_id, position);
create index if not exists hnd_questions_search on public.hnd_questions using gin (search);
create index if not exists hnd_assets_exam on public.hnd_assets (exam_id);
create index if not exists hnd_pdf_requests_user on public.hnd_pdf_requests (user_id, created_at desc);

alter table public.hnd_documents enable row level security;
alter table public.hnd_exams enable row level security;
alter table public.hnd_questions enable row level security;
alter table public.hnd_assets enable row level security;
alter table public.hnd_pdf_requests enable row level security;

-- ------------------------------------------------------------------------------------------------ writing (publisher)

-- Puts one APPROVED paper in the bank, replacing what was there for it: questions and figures that are no longer in the
-- paper are removed, the rest are updated in place (ids are stable, so running it again never duplicates anything).
-- Returns {"exam": id, "questions": n, "assets": n, "duplicate_of": <another exam id with the same fingerprint> | null}.
create or replace function public.hnd_publish_exam(p_document jsonb, p_exam jsonb, p_questions jsonb, p_assets jsonb)
returns jsonb
language plpgsql
as $$
declare
  eid text := p_exam->>'id';
  dup text;
begin
  if coalesce(p_exam->>'review_status', '') <> 'verified' then
    raise exception 'only verified papers can be published (% is %)', eid, p_exam->>'review_status';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) = 0 then
    raise exception 'a paper needs at least one question';
  end if;
  if exists (select 1 from jsonb_array_elements(p_questions) q where q->>'exam_id' <> eid or q->>'review_status' <> 'verified') then
    raise exception 'every question must belong to % and be verified', eid;
  end if;

  insert into public.hnd_documents (id, filename, sha256, page_count, status, storage_path, report, error)
  values (p_document->>'id', p_document->>'filename', p_document->>'sha256', (p_document->>'page_count')::int,
          p_document->>'status', p_document->>'storage_path', p_document->'report', p_document->>'error')
  on conflict (id) do update set filename = excluded.filename, status = excluded.status, storage_path = excluded.storage_path,
                                 report = excluded.report, error = excluded.error, updated_at = now();

  insert into public.hnd_exams (id, document_id, schema_version, authority, exam_title, exam_year, exam_session, specialty, specialty_codes,
    subject, subject_code, paper_number, paper_type, duration, duration_minutes, total_marks, credit, language, general_instructions, sections,
    source_filename, source_pages, printed_page_count, question_count, extraction_confidence, review_status, review_notes, fingerprint,
    approved_by, approved_at, published_at)
  values (eid, p_exam->>'document_id', p_exam->>'schema_version', p_exam->>'authority', p_exam->>'exam_title', (p_exam->>'exam_year')::int,
    p_exam->>'exam_session', p_exam->>'specialty', array(select jsonb_array_elements_text(coalesce(p_exam->'specialty_codes', '[]'))),
    p_exam->>'subject', p_exam->>'subject_code', p_exam->>'paper_number', p_exam->>'paper_type', p_exam->>'duration',
    (p_exam->>'duration_minutes')::int, (p_exam->>'total_marks')::numeric, p_exam->>'credit', p_exam->>'language',
    coalesce(p_exam->'general_instructions', '[]'), coalesce(p_exam->'sections', '[]'), p_exam->>'source_filename',
    array(select jsonb_array_elements_text(coalesce(p_exam->'source_pages', '[]'))::int), (p_exam->>'printed_page_count')::int,
    jsonb_array_length(p_questions), (p_exam->>'extraction_confidence')::numeric, 'verified', p_exam->>'review_notes', p_exam->>'fingerprint',
    p_exam->>'approved_by', (p_exam->>'approved_at')::timestamptz, now())
  on conflict (id) do update set document_id = excluded.document_id, schema_version = excluded.schema_version, authority = excluded.authority,
    exam_title = excluded.exam_title, exam_year = excluded.exam_year, exam_session = excluded.exam_session, specialty = excluded.specialty,
    specialty_codes = excluded.specialty_codes, subject = excluded.subject, subject_code = excluded.subject_code, paper_number = excluded.paper_number,
    paper_type = excluded.paper_type, duration = excluded.duration, duration_minutes = excluded.duration_minutes, total_marks = excluded.total_marks,
    credit = excluded.credit, language = excluded.language, general_instructions = excluded.general_instructions, sections = excluded.sections,
    source_filename = excluded.source_filename, source_pages = excluded.source_pages, printed_page_count = excluded.printed_page_count,
    question_count = excluded.question_count, extraction_confidence = excluded.extraction_confidence, review_status = 'verified',
    review_notes = excluded.review_notes, fingerprint = excluded.fingerprint, approved_by = excluded.approved_by, approved_at = excluded.approved_at,
    published_at = now();

  -- The paper's questions are replaced as a whole (inside this one transaction), so a corrected paper never keeps a stale
  -- question and a re-ordered one cannot collide on (exam_id, position). Ids are stable, so links to questions keep working.
  delete from public.hnd_questions where exam_id = eid;
  insert into public.hnd_questions (id, exam_id, position, section_id, question_number, label, question_text, marks, marks_text, question_type,
    options, subquestions, diagrams, tables, formulas, unreadable, source_filename, source_page, source_pages, extraction_confidence,
    review_status, review_flags, search_text)
  select q->>'id', eid, (q->>'position')::int, q->>'section_id', q->>'question_number', q->>'label', coalesce(q->>'text', ''),
         (q->>'marks')::numeric, q->>'marks_text', q->>'question_type', coalesce(q->'options', '[]'), coalesce(q->'subquestions', '[]'),
         coalesce(q->'diagrams', '[]'), coalesce(q->'tables', '[]'), coalesce(q->'formulas', '[]'), coalesce(q->'unreadable', '[]'),
         q->>'source_filename', (q->>'source_page')::int, array(select jsonb_array_elements_text(coalesce(q->'source_pages', '[]'))::int),
         (q->>'extraction_confidence')::numeric, 'verified', array(select jsonb_array_elements_text(coalesce(q->'review_flags', '[]'))),
         coalesce(q->>'search_text', '')
    from jsonb_array_elements(p_questions) q;

  delete from public.hnd_assets where exam_id = eid;
  insert into public.hnd_assets (id, exam_id, kind, caption, source_page, bbox, width, height, sha256, path)
  select a->>'id', eid, a->>'kind', a->>'caption', (a->>'source_page')::int, a->'bbox', (a->>'width')::int, (a->>'height')::int, a->>'sha256', a->>'path'
    from jsonb_array_elements(coalesce(p_assets, '[]')) a;

  select id into dup from public.hnd_exams where fingerprint = p_exam->>'fingerprint' and id <> eid limit 1;
  return jsonb_build_object('exam', eid, 'questions', jsonb_array_length(p_questions), 'assets', jsonb_array_length(coalesce(p_assets, '[]')), 'duplicate_of', dup);
end;
$$;

-- Takes a paper out of the bank (its questions and figures go with it). Returns true when something was removed.
create or replace function public.hnd_unpublish_exam(p_exam text)
returns boolean
language sql
as $$
  with d as (delete from public.hnd_exams where id = p_exam returning 1) select exists (select 1 from d);
$$;

-- ------------------------------------------------------------------------------------------------ reading (students)

-- A paper's summary for lists (no questions).
create or replace function public.hnd_exam_summary(e public.hnd_exams)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', e.id, 'year', e.exam_year, 'session', e.exam_session, 'specialty', e.specialty, 'specialtyCodes', to_jsonb(e.specialty_codes),
    'subject', e.subject, 'subjectCode', e.subject_code, 'paperNumber', e.paper_number, 'paperType', e.paper_type, 'duration', e.duration,
    'durationMinutes', e.duration_minutes, 'totalMarks', e.total_marks, 'questionCount', e.question_count, 'language', e.language);
$$;

-- True when a verified paper matches the filters {specialty, subject, year, yearFrom, yearTo, session, paperNumber}.
-- `specialty` matches the printed specialty (any part of it, any capitals) or one of its codes.
create or replace function public.hnd_exam_matches(e public.hnd_exams, f jsonb)
returns boolean
language sql
immutable
as $$
  select e.review_status = 'verified'
    and (f->>'specialty' is null or e.specialty ilike '%' || (f->>'specialty') || '%' or upper(f->>'specialty') = any (e.specialty_codes))
    and (f->>'subject' is null or e.subject_key = lower(regexp_replace(f->>'subject', '[^A-Za-z0-9]+', ' ', 'g')))
    and (f->>'year' is null or e.exam_year = (f->>'year')::int)
    and (f->>'yearFrom' is null or e.exam_year >= (f->>'yearFrom')::int)
    and (f->>'yearTo' is null or e.exam_year <= (f->>'yearTo')::int)
    and (f->>'session' is null or e.exam_session ilike (f->>'session'))
    and (f->>'paperNumber' is null or e.paper_number = f->>'paperNumber');
$$;

-- What the filter screen can offer: {"specialties": [{"name", "codes", "papers"}], "subjects": [{"name", "papers"}], "years": [..], "sessions": [..]}
create or replace function public.hnd_facets()
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'specialties', coalesce((select jsonb_agg(jsonb_build_object('name', specialty, 'codes', codes, 'papers', n) order by specialty)
                               from (select specialty, to_jsonb(min(specialty_codes)) codes, count(*) n from public.hnd_exams
                                      where review_status = 'verified' and specialty is not null group by specialty) s), '[]'),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('name', subject, 'papers', n) order by subject)
                            from (select min(subject) subject, count(*) n from public.hnd_exams
                                   where review_status = 'verified' and subject is not null group by subject_key) s), '[]'),
    'years', coalesce((select jsonb_agg(y order by y desc) from (select distinct exam_year y from public.hnd_exams where review_status = 'verified' and exam_year is not null) s), '[]'),
    'sessions', coalesce((select jsonb_agg(s order by s) from (select distinct exam_session s from public.hnd_exams where review_status = 'verified' and exam_session is not null) s), '[]'));
$$;

-- Papers matching the filters, newest first, a page at a time. p_cursor is the "next" of the previous page (or null).
-- Returns {"items": [summary...], "next": {"y": int, "id": text} | null}
create or replace function public.hnd_search_exams(p_filters jsonb default '{}', p_limit integer default 20, p_cursor jsonb default null)
returns jsonb
language sql
stable
as $$
  with lim as (select least(greatest(coalesce(p_limit, 20), 1), 50) n),
  page as (
    select row_number() over (order by coalesce(e.exam_year, 0) desc, e.id desc) rn, coalesce(e.exam_year, 0) y, e.id, public.hnd_exam_summary(e) v
      from public.hnd_exams e
     where public.hnd_exam_matches(e, coalesce(p_filters, '{}'))
       and (p_cursor is null or (coalesce(e.exam_year, 0), e.id) < ((p_cursor->>'y')::int, p_cursor->>'id'))
     order by coalesce(e.exam_year, 0) desc, e.id desc
     limit (select n + 1 from lim)
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(v order by rn) from page where rn <= (select n from lim)), '[]'),
    'next', (select jsonb_build_object('y', y, 'id', id) from page where rn = (select n from lim)
              and exists (select 1 from page where rn > (select n from lim))));
$$;

-- One question as the app sees it, with where it came from.
create or replace function public.hnd_question_view(q public.hnd_questions, e public.hnd_exams)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', q.id, 'examId', q.exam_id, 'position', q.position, 'sectionId', q.section_id, 'number', q.question_number,
    'label', q.label, 'text', q.question_text, 'marks', q.marks, 'marksText', q.marks_text, 'type', q.question_type, 'options', q.options,
    'subquestions', q.subquestions, 'diagrams', q.diagrams, 'tables', q.tables, 'sourcePage', q.source_page,
    'exam', public.hnd_exam_summary(e));
$$;

-- Questions matching paper filters plus {examId, q (words)}, newest paper first then in paper order, a page at a time.
-- Returns {"items": [question view...], "next": {"y", "e", "p"} | null}
create or replace function public.hnd_search_questions(p_filters jsonb default '{}', p_limit integer default 20, p_cursor jsonb default null)
returns jsonb
language sql
stable
as $$
  with lim as (select least(greatest(coalesce(p_limit, 20), 1), 50) n),
  f as (select coalesce(p_filters, '{}') f),
  page as (
    select row_number() over (order by coalesce(e.exam_year, 0) desc, e.id desc, q.position) rn,
           coalesce(e.exam_year, 0) y, e.id e, q.position p, public.hnd_question_view(q, e) v
      from public.hnd_questions q join public.hnd_exams e on e.id = q.exam_id, f
     where public.hnd_exam_matches(e, f.f) and q.review_status = 'verified'
       and (f.f->>'examId' is null or e.id = f.f->>'examId')
       and (f.f->>'q' is null or q.search @@ plainto_tsquery('simple', f.f->>'q'))
       and (p_cursor is null
            or (coalesce(e.exam_year, 0), e.id) < ((p_cursor->>'y')::int, p_cursor->>'e')
            or (coalesce(e.exam_year, 0) = (p_cursor->>'y')::int and e.id = p_cursor->>'e' and q.position > (p_cursor->>'p')::int))
     order by coalesce(e.exam_year, 0) desc, e.id desc, q.position
     limit (select n + 1 from lim)
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(v order by rn) from page where rn <= (select n from lim)), '[]'),
    'next', (select jsonb_build_object('y', y, 'e', e, 'p', p) from page where rn = (select n from lim)
              and exists (select 1 from page where rn > (select n from lim))));
$$;

-- A whole verified paper: {"exam": {...all metadata, sections, instructions}, "questions": [...], "assets": [...]}, or null.
create or replace function public.hnd_get_exam(p_id text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'exam', to_jsonb(e) - 'subject_key' - 'review_notes' - 'approved_by',
    'questions', coalesce((select jsonb_agg(to_jsonb(q) - 'search' - 'search_text' order by q.position) from public.hnd_questions q where q.exam_id = e.id and q.review_status = 'verified'), '[]'),
    'assets', coalesce((select jsonb_agg(to_jsonb(a)) from public.hnd_assets a where a.exam_id = e.id), '[]'))
  from public.hnd_exams e where e.id = p_id and e.review_status = 'verified';
$$;

-- Verified questions by id, in the order asked, each with its paper and that paper's figures. Unknown ids are left out
-- (the caller compares counts to tell the student which ones are missing).
create or replace function public.hnd_get_questions(p_ids text[])
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'question', to_jsonb(q) - 'search' - 'search_text',
      'exam', to_jsonb(e) - 'subject_key' - 'review_notes' - 'approved_by',
      'assets', coalesce((select jsonb_agg(to_jsonb(a)) from public.hnd_assets a where a.exam_id = e.id and a.id in (select jsonb_array_elements(q.diagrams)->>'asset_id')), '[]'))
    order by array_position(p_ids, q.id)), '[]')
  from public.hnd_questions q join public.hnd_exams e on e.id = q.exam_id
  where q.id = any (p_ids[1:100]) and q.review_status = 'verified' and e.review_status = 'verified';
$$;

-- Remembers a generated PDF (same request id = same file, so it is made once).
create or replace function public.hnd_pdf_put(p_id text, p_user text, p_kind text, p_request jsonb, p_path text, p_pages integer)
returns void
language sql
as $$
  insert into public.hnd_pdf_requests (id, user_id, kind, request, storage_path, pages) values (p_id, p_user, p_kind, p_request, p_path, p_pages)
  on conflict (id) do nothing;
$$;

create or replace function public.hnd_pdf_get(p_id text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('path', storage_path, 'pages', pages) from public.hnd_pdf_requests where id = p_id;
$$;

-- Account deletion: forget which PDFs this student asked for (the PDFs hold only public bank content and stay cached).
create or replace function public.hnd_pdf_delete_user(p_user text)
returns integer
language sql
as $$
  with d as (delete from public.hnd_pdf_requests where user_id = p_user returning 1) select count(*)::int from d;
$$;

-- The private storage bucket for source PDFs, figures and generated PDFs (only exists on Supabase, not in tests).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    insert into storage.buckets (id, name, public) values ('hnd', 'hnd', false) on conflict (id) do nothing;
  end if;
end $$;

-- Locked: only our server (service role) may call these or read the tables.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'hnd\_%' loop
    execute format('revoke all on function %s from public', r.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', r.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', r.sig); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.hnd_documents, public.hnd_exams, public.hnd_questions, public.hnd_assets, public.hnd_pdf_requests from anon, authenticated;
  end if;
end $$;

/* ================================================================== 0009_notifications.sql */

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

/* ================================================================== 0010_sync_study_log.sql */

-- BoshPlus: sync the study-time log (the heat map, calendar notes and weekly goal) to the student's account.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql (and 0006). It can be run again safely.
--
-- The study log is one more small JSON document per student, kept in the same table as the others. This only teaches the
-- table the new document name, `studylog`. Until it is run, the app keeps the study log on the phone only and carries on
-- normally: nothing else is affected.

do $$
declare
  c record;
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first: this adds one more kind of document to the table it creates.';
  end if;

  -- Already accepted (this file, or a later one that knows more names, has been run): leave the list alone. Replacing it
  -- here would drop names a later migration added, and the rows students already saved under them would break the check.
  if exists (select 1 from pg_constraint con
               join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
              where con.conrelid = 'public.user_data'::regclass and con.contype = 'c' and att.attname = 'key'
                and pg_get_constraintdef(con.oid) like '%''studylog''%') then
    return;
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
    check (key in ('profile', 'progress', 'mistakes', 'chats', 'settings', 'revision', 'studylog'));
end;
$$;

-- The document names this database accepts. Read-only: the setup checker calls it to see that this file was run.
create or replace function public.sync_doc_keys()
returns text[]
language sql
immutable
as $$
  select array['profile', 'progress', 'mistakes', 'chats', 'settings', 'revision', 'studylog'];
$$;

-- Read-only: true once this file has been run (the setup checker calls it).
create or replace function public.sync_study_log_ready()
returns boolean
language sql
immutable
as $$
  select true;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.sync_doc_keys() from public, anon, authenticated;
    revoke all on function public.sync_study_log_ready() from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0011_push.sql */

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

/* ================================================================== 0012_website.sql */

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

/* ================================================================== 0013_website_stats.sql */

-- BoshPlus website: the live numbers on its stats card (students learning, questions answered).
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql. It can be run again safely.
--
-- Only totals leave the database: no names, no ids. They are counted from the students' synced progress (0001), so
-- they cover students with an account; someone using the app without one is not counted. Only the website's server
-- (website/lib/server/stats.ts, with the secret key) may call it.

do $$
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first (this one needs the table public.user_data). The migrations go in order, 0001 to 0013.';
  end if;
end;
$$;

-- {"students": <accounts that have earned any XP>, "answered": <questions they have answered, all paths together>}
-- A progress document comes from a student's phone, so each number in it is checked, and one account counts for at
-- most 100,000 answers: a broken or tampered phone cannot blow up the total.
create or replace function public.website_stats()
returns jsonb
language sql
stable
as $$
  with progress as (
    select data from public.user_data where key = 'progress'
  ),
  per_student as (
    select
      case when jsonb_typeof(data->'totalXp') = 'number' and (data->>'totalXp')::numeric > 0 then 1 else 0 end as learning,
      least(100000, coalesce((
        select sum((s.value->>'answered')::numeric)
        from jsonb_each(case when jsonb_typeof(data->'pathStats') = 'object' then data->'pathStats' else '{}'::jsonb end) as s
        where jsonb_typeof(s.value) = 'object'
          and jsonb_typeof(s.value->'answered') = 'number'
          and (s.value->>'answered')::numeric between 0 and 100000
      ), 0)) as answered
    from progress
  )
  select jsonb_build_object(
    'students', coalesce(sum(learning), 0)::bigint,
    'answered', coalesce(sum(floor(answered)), 0)::bigint
  )
  from per_student;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.website_stats() from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0014_past_papers.sql */

-- BoshPlus past-paper library: real exam PDFs (GCE O Level, A Level, HND, BTS) that students browse, download and read offline.
--
-- Run this once in the Supabase SQL editor, after 0013 (it needs 0004 for Premium). It can be run again safely.
--
-- How it works:
--   * The PDFs live in the PRIVATE storage bucket `boshplus-papers` (created at the bottom). Nobody can read that bucket
--     directly: our server (/api/papers) checks the student's Clerk login and, for a Premium paper, their Premium
--     (public.entitlement_get), then hands out a signed link that works for a few minutes.
--   * Rows here are written only by the import tool (scripts/papers/import.mjs) with the secret key. An imported paper
--     starts as `needs_review`. It can only become `published` after someone has checked its level, subject, year AND
--     that we may share it (rights): the table refuses anything else (constraint `past_papers_publish_checked`).
--   * Students never touch these tables. Row level security is on, the anonymous and signed-in Supabase roles are
--     locked out, and restrictive policies keep them out even if a broad policy is added later by mistake.
--
-- Owner, after checking a paper (see docs/backend-setup.md, "Past-paper library"):
--     select public.paper_review('pp_...', 'publish', 'owner', '{"level": true, "subject": true, "year": true}', 'board', 'GCE Board permission letter, 2026');
--     select public.paper_review('pp_...', 'reject', 'owner', '{}', null, 'blurred scan');
--     select public.paper_withdraw('pp_...', 'Board asked us to remove it');

create table if not exists public.past_papers (
  id               text        primary key check (id ~ '^pp_[a-z0-9][a-z0-9_.-]{2,120}$'),
  academic_path    text        not null check (academic_path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  -- The app's subject catalogue id (src/academic/subjects.ts), for example `ol-math`. GCE papers need one to be published.
  subject_id       text        check (subject_id is null or subject_id ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  subject_name     text        not null check (length(subject_name) between 2 and 120),
  -- The GCE Board subject code as printed on the paper (for example 0570), or an HND/BTS course code.
  subject_code     text        check (subject_code is null or subject_code ~ '^[A-Za-z0-9 ./-]{1,20}$'),
  -- Official HND / BTS specialty ids (src/academic/syllabus/specialties.json). Empty = for every student of the path.
  specialty_ids    text[]      not null default '{}',
  exam_year        integer     check (exam_year is null or exam_year between 1980 and 2100),
  exam_session     text        check (exam_session is null or length(exam_session) <= 40),
  paper_number     text        check (paper_number is null or paper_number ~ '^[A-Za-z0-9 ]{1,10}$'),
  kind             text        not null default 'question_paper'
                               check (kind in ('question_paper', 'marking_scheme', 'examiner_report', 'specimen')),
  language         text        not null default 'en' check (language in ('en', 'fr', 'bilingual')),
  title            text        not null check (length(title) between 3 and 200),
  description      text        check (description is null or length(description) <= 1000),
  page_count       integer     check (page_count is null or page_count between 1 and 2000),
  bytes            bigint      not null check (bytes between 1 and 104857600),
  -- sha256 identifies the file (the same file is never imported twice); md5 is what the phone can check after a download.
  sha256           text        not null unique check (sha256 ~ '^[a-f0-9]{64}$'),
  md5              text        not null check (md5 ~ '^[a-f0-9]{32}$'),
  storage_path     text        not null unique check (storage_path ~ '^papers/[a-z0-9][a-z0-9_.-]{2,200}\.pdf$'),
  access           text        not null default 'premium' check (access in ('free', 'premium')),
  status           text        not null default 'needs_review' check (status in ('needs_review', 'published', 'rejected', 'withdrawn')),
  -- What a person has checked against the paper itself. All three, plus known rights, before it can be published.
  level_checked    boolean     not null default false,
  subject_checked  boolean     not null default false,
  year_checked     boolean     not null default false,
  -- May we give this file to students? unknown = nobody has checked, so it can never be published.
  rights           text        not null default 'unknown' check (rights in ('unknown', 'own', 'board', 'licensed', 'public')),
  rights_note      text        check (rights_note is null or length(rights_note) <= 500),
  checked_by       text,
  checked_at       timestamptz,
  review_note      text        check (review_note is null or length(review_note) <= 1000),
  -- Where the file came from: a manifest import by hand, or the HND bank pipeline (services/hnd-bank) later on.
  source           text        not null default 'manual' check (source in ('manual', 'hnd_bank')),
  source_ref       text        check (source_ref is null or length(source_ref) <= 200),
  -- Goes up when the file is replaced; the app uses it to offer the newer copy.
  version          integer     not null default 1 check (version >= 1),
  search_text      text        not null default '',
  search           tsvector    generated always as (to_tsvector('simple', search_text)) stored,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  published_at     timestamptz,
  constraint past_papers_publish_checked check (
    status <> 'published'
    or (level_checked and subject_checked and year_checked and rights <> 'unknown' and exam_year is not null
        and (academic_path not in ('GCE_OL', 'GCE_AL') or subject_id is not null))
  )
);

-- Who downloaded which paper, when: for abuse checks only. Removed with the student's account.
create table if not exists public.past_paper_downloads (
  id         bigint      generated always as identity primary key,
  user_id    text        not null check (length(user_id) between 4 and 128),
  paper_id   text        not null references public.past_papers (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists past_papers_browse on public.past_papers (academic_path, status, (coalesce(exam_year, 0)) desc, id desc);
create index if not exists past_papers_subject on public.past_papers (academic_path, subject_id);
create index if not exists past_papers_specialty on public.past_papers using gin (specialty_ids);
create index if not exists past_papers_search on public.past_papers using gin (search);
create index if not exists past_paper_downloads_user on public.past_paper_downloads (user_id, created_at desc);

alter table public.past_papers enable row level security;
alter table public.past_paper_downloads enable row level security;

-- ------------------------------------------------------------------------------------------------ reading (students, via our server)

-- What the app is told about a paper. Never the storage path, the checker's name or the review notes.
create or replace function public.paper_summary(p public.past_papers)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', p.id, 'academicPath', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject_name,
    'subjectCode', p.subject_code, 'specialtyIds', to_jsonb(p.specialty_ids), 'year', p.exam_year, 'session', p.exam_session,
    'paperNumber', p.paper_number, 'kind', p.kind, 'language', p.language, 'title', p.title, 'description', p.description,
    'pages', p.page_count, 'bytes', p.bytes, 'md5', p.md5, 'access', p.access, 'version', p.version, 'publishedAt', p.published_at);
$$;

-- True when a published paper of path `p_path` matches the filters
-- {subject, specialty, year, yearFrom, yearTo, session, paperNumber, kind, language, access, q}.
create or replace function public.paper_matches(p public.past_papers, p_path text, f jsonb)
returns boolean
language sql
immutable
as $$
  select p.status = 'published' and p.academic_path = p_path
    and (f->>'subject' is null or p.subject_id = f->>'subject')
    and (f->>'specialty' is null or cardinality(p.specialty_ids) = 0 or (f->>'specialty') = any (p.specialty_ids))
    and (f->>'year' is null or p.exam_year = (f->>'year')::int)
    and (f->>'yearFrom' is null or p.exam_year >= (f->>'yearFrom')::int)
    and (f->>'yearTo' is null or p.exam_year <= (f->>'yearTo')::int)
    and (f->>'session' is null or p.exam_session ilike (f->>'session'))
    and (f->>'paperNumber' is null or p.paper_number = f->>'paperNumber')
    and (f->>'kind' is null or p.kind = f->>'kind')
    and (f->>'language' is null or p.language = f->>'language')
    and (f->>'access' is null or p.access = f->>'access')
    and (f->>'q' is null
         or p.search @@ plainto_tsquery('simple', f->>'q')
         or p.title ilike '%' || replace(replace(f->>'q', '%', ''), '_', '') || '%'
         or upper(coalesce(p.subject_code, '')) = upper(f->>'q'));
$$;

-- Published papers of one path, newest year first, a page at a time. p_cursor is the "next" of the previous page (or null).
-- Returns {"items": [summary...], "next": {"y": int, "id": text} | null}
create or replace function public.paper_search(p_path text, p_filters jsonb default '{}', p_limit integer default 20, p_cursor jsonb default null)
returns jsonb
language sql
stable
as $$
  with lim as (select least(greatest(coalesce(p_limit, 20), 1), 50) n),
  page as (
    select row_number() over (order by coalesce(p.exam_year, 0) desc, p.id desc) rn, coalesce(p.exam_year, 0) y, p.id, public.paper_summary(p) v
      from public.past_papers p
     where public.paper_matches(p, p_path, coalesce(p_filters, '{}'))
       and (p_cursor is null or (coalesce(p.exam_year, 0), p.id) < ((p_cursor->>'y')::int, p_cursor->>'id'))
     order by coalesce(p.exam_year, 0) desc, p.id desc
     limit (select n + 1 from lim)
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(v order by rn) from page where rn <= (select n from lim)), '[]'),
    'next', (select jsonb_build_object('y', y, 'id', id) from page where rn = (select n from lim)
              and exists (select 1 from page where rn > (select n from lim))));
$$;

-- What the filter chips can offer for one path: {"total", "subjects": [{"id", "name", "code", "papers"}], "years", "kinds", "languages"}
create or replace function public.paper_facets(p_path text)
returns jsonb
language sql
stable
as $$
  with p as (select * from public.past_papers where status = 'published' and academic_path = p_path)
  select jsonb_build_object(
    'total', (select count(*) from p),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', subject_id, 'name', name, 'code', code, 'papers', n) order by name)
                            from (select subject_id, min(subject_name) name, min(subject_code) code, count(*) n from p group by subject_id) s), '[]'),
    'years', coalesce((select jsonb_agg(y order by y desc) from (select distinct exam_year y from p where exam_year is not null) s), '[]'),
    'kinds', coalesce((select jsonb_agg(k order by k) from (select distinct kind k from p) s), '[]'),
    'languages', coalesce((select jsonb_agg(l order by l) from (select distinct language l from p) s), '[]'));
$$;

-- One published paper of that path, for our server only: {"paper": summary, "storagePath": text} or null.
create or replace function public.paper_get(p_path text, p_id text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('paper', public.paper_summary(p), 'storagePath', p.storage_path)
    from public.past_papers p where p.id = p_id and p.academic_path = p_path and p.status = 'published';
$$;

-- For papers already on a phone: which are still published, and at which version. Unknown or withdrawn ids say "gone".
-- Returns [{"id", "status": "published" | "gone", "version", "md5", "access"}] in the order asked (at most 500 ids).
create or replace function public.paper_check(p_path text, p_ids text[])
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(
           case when p.id is null then jsonb_build_object('id', i.id, 'status', 'gone')
                else jsonb_build_object('id', i.id, 'status', 'published', 'version', p.version, 'md5', p.md5, 'access', p.access) end
           order by i.n), '[]')
    from unnest(p_ids[1:500]) with ordinality as i(id, n)
    left join public.past_papers p on p.id = i.id and p.academic_path = p_path and p.status = 'published';
$$;

-- Remembers that a student was given a download link.
create or replace function public.paper_log_download(p_user text, p_paper text)
returns void
language sql
as $$
  insert into public.past_paper_downloads (user_id, paper_id) values (p_user, p_paper);
$$;

-- Account deletion: forget which papers this student downloaded. Returns how many rows were removed.
create or replace function public.paper_delete_user(p_user text)
returns integer
language sql
as $$
  with d as (delete from public.past_paper_downloads where user_id = p_user returning 1) select count(*)::int from d;
$$;

-- ------------------------------------------------------------------------------------------------ writing (import tool and owner)

-- Adds or updates one paper from the import tool. The file must already be in the bucket at `storage_path`.
-- Never publishes: a new paper is `needs_review`; a paper whose FILE changed goes back to `needs_review` with its checks
-- cleared and its version raised (a corrected scan has to be looked at again); a metadata-only change keeps its review.
-- Returns {"id", "action": "inserted" | "updated" | "file_changed" | "unchanged", "version", "status"}; a changed file also
-- says which storage object it replaced ("replacedPath"), so the import tool can delete it.
create or replace function public.paper_upsert(p jsonb)
returns jsonb
language plpgsql
as $$
declare
  cur public.past_papers;
  pid text := p->>'id';
  specs text[] := array(select jsonb_array_elements_text(coalesce(p->'specialty_ids', '[]')));
  v_search text := concat_ws(' ', p->>'title', p->>'subject_name', p->>'subject_code', p->>'exam_year', p->>'exam_session',
                           case when p->>'paper_number' is not null then 'paper ' || (p->>'paper_number') end,
                           replace(coalesce(p->>'kind', ''), '_', ' '), p->>'description');
  same_file public.past_papers;
  lvl boolean;
  subj boolean;
  yr boolean;
begin
  if coalesce(p->>'status', 'needs_review') <> 'needs_review' then
    raise exception 'the import tool cannot publish: use paper_review after checking the paper';
  end if;
  select * into same_file from public.past_papers where sha256 = p->>'sha256' and id <> pid;
  if found then
    raise exception 'this file is already in the library as %', same_file.id;
  end if;

  select * into cur from public.past_papers where id = pid for update;
  if not found then
    insert into public.past_papers (id, academic_path, subject_id, subject_name, subject_code, specialty_ids, exam_year, exam_session,
      paper_number, kind, language, title, description, page_count, bytes, sha256, md5, storage_path, access, source, source_ref, search_text)
    values (pid, p->>'academic_path', p->>'subject_id', p->>'subject_name', p->>'subject_code', specs, (p->>'exam_year')::int,
      p->>'exam_session', p->>'paper_number', coalesce(p->>'kind', 'question_paper'), coalesce(p->>'language', 'en'), p->>'title',
      p->>'description', (p->>'page_count')::int, (p->>'bytes')::bigint, p->>'sha256', p->>'md5', p->>'storage_path',
      coalesce(p->>'access', 'premium'), coalesce(p->>'source', 'manual'), p->>'source_ref', v_search);
    return jsonb_build_object('id', pid, 'action', 'inserted', 'version', 1, 'status', 'needs_review');
  end if;

  if cur.sha256 <> p->>'sha256' then
    update public.past_papers set academic_path = p->>'academic_path', subject_id = p->>'subject_id', subject_name = p->>'subject_name',
      subject_code = p->>'subject_code', specialty_ids = specs, exam_year = (p->>'exam_year')::int, exam_session = p->>'exam_session',
      paper_number = p->>'paper_number', kind = coalesce(p->>'kind', 'question_paper'), language = coalesce(p->>'language', 'en'),
      title = p->>'title', description = p->>'description', page_count = (p->>'page_count')::int, bytes = (p->>'bytes')::bigint,
      sha256 = p->>'sha256', md5 = p->>'md5', storage_path = p->>'storage_path', access = coalesce(p->>'access', 'premium'),
      source = coalesce(p->>'source', 'manual'), source_ref = p->>'source_ref', search_text = v_search,
      status = 'needs_review', level_checked = false, subject_checked = false, year_checked = false, checked_by = null, checked_at = null,
      version = cur.version + 1, updated_at = now(), published_at = null
    where id = pid;
    return jsonb_build_object('id', pid, 'action', 'file_changed', 'version', cur.version + 1, 'status', 'needs_review',
                              'replacedPath', case when cur.storage_path <> p->>'storage_path' then cur.storage_path end);
  end if;

  if cur.academic_path is distinct from p->>'academic_path' or cur.subject_id is distinct from p->>'subject_id'
     or cur.subject_name is distinct from p->>'subject_name' or cur.subject_code is distinct from p->>'subject_code'
     or cur.specialty_ids is distinct from specs or cur.exam_year is distinct from (p->>'exam_year')::int
     or cur.exam_session is distinct from p->>'exam_session' or cur.paper_number is distinct from p->>'paper_number'
     or cur.kind is distinct from coalesce(p->>'kind', 'question_paper') or cur.language is distinct from coalesce(p->>'language', 'en')
     or cur.title is distinct from p->>'title' or cur.description is distinct from p->>'description'
     or cur.page_count is distinct from (p->>'page_count')::int or cur.access is distinct from coalesce(p->>'access', 'premium') then
    -- What was checked still holds only where it did not change; a published paper that lost a check goes back for review.
    lvl := cur.level_checked and cur.academic_path = p->>'academic_path';
    subj := cur.subject_checked and cur.subject_id is not distinct from p->>'subject_id' and cur.subject_name = p->>'subject_name';
    yr := cur.year_checked and cur.exam_year is not distinct from (p->>'exam_year')::int;
    update public.past_papers set academic_path = p->>'academic_path', subject_id = p->>'subject_id', subject_name = p->>'subject_name',
      subject_code = p->>'subject_code', specialty_ids = specs, exam_year = (p->>'exam_year')::int, exam_session = p->>'exam_session',
      paper_number = p->>'paper_number', kind = coalesce(p->>'kind', 'question_paper'), language = coalesce(p->>'language', 'en'),
      title = p->>'title', description = p->>'description', page_count = (p->>'page_count')::int, access = coalesce(p->>'access', 'premium'),
      source_ref = p->>'source_ref', search_text = v_search, updated_at = now(),
      level_checked = lvl, subject_checked = subj, year_checked = yr,
      status = case when cur.status = 'published' and not (lvl and subj and yr) then 'needs_review' else cur.status end,
      published_at = case when cur.status = 'published' and not (lvl and subj and yr) then null else cur.published_at end
    where id = pid;
    return (select jsonb_build_object('id', id, 'action', 'updated', 'version', version, 'status', status) from public.past_papers where id = pid);
  end if;

  return jsonb_build_object('id', pid, 'action', 'unchanged', 'version', cur.version, 'status', cur.status);
end;
$$;

-- What the import tool needs to know before uploading: which of these ids exist, with which file. At most 500 ids.
-- Returns [{"id", "sha256", "storagePath", "status"}] for the ids that exist.
create or replace function public.paper_import_state(p_ids text[])
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'sha256', sha256, 'storagePath', storage_path, 'status', status) order by id), '[]')
    from public.past_papers where id = any (p_ids[1:500]);
$$;

-- The owner's decision on one paper, after looking at it.
--   p_decision 'publish': p_checks must say {"level": true, "subject": true, "year": true} and p_rights must be known
--                         ('own', 'board', 'licensed' or 'public'); otherwise the table's constraint refuses it.
--   p_decision 'reject':  takes it out of the library (or keeps it out).
create or replace function public.paper_review(p_id text, p_decision text, p_by text, p_checks jsonb default '{}', p_rights text default null, p_note text default null)
returns jsonb
language plpgsql
as $$
declare
  r public.past_papers;
begin
  if p_decision not in ('publish', 'reject') then
    raise exception 'decision must be publish or reject';
  end if;
  if coalesce(trim(p_by), '') = '' then
    raise exception 'say who checked the paper (p_by)';
  end if;
  update public.past_papers set
    level_checked = coalesce((p_checks->>'level')::boolean, level_checked),
    subject_checked = coalesce((p_checks->>'subject')::boolean, subject_checked),
    year_checked = coalesce((p_checks->>'year')::boolean, year_checked),
    rights = coalesce(p_rights, rights),
    rights_note = case when p_decision = 'publish' then coalesce(p_note, rights_note) else rights_note end,
    review_note = p_note,
    checked_by = p_by,
    checked_at = now(),
    status = case when p_decision = 'publish' then 'published' else 'rejected' end,
    published_at = case when p_decision = 'publish' then coalesce(published_at, now()) else null end,
    updated_at = now()
  where id = p_id
  returning * into r;
  if not found then
    raise exception 'no paper %', p_id;
  end if;
  return jsonb_build_object('id', r.id, 'status', r.status, 'version', r.version);
end;
$$;

-- Takes a published paper out of the library (phones that have it are told it is gone the next time they check).
create or replace function public.paper_withdraw(p_id text, p_note text default null)
returns boolean
language sql
as $$
  with u as (update public.past_papers set status = 'withdrawn', review_note = coalesce(p_note, review_note), published_at = null, updated_at = now()
              where id = p_id and status <> 'withdrawn' returning 1)
  select exists (select 1 from u);
$$;

-- The review list: papers waiting for a decision, oldest first, with what still has to be checked.
create or replace function public.paper_review_queue(p_limit integer default 50)
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'path', academic_path, 'subject', subject_name, 'year', exam_year,
           'title', title, 'storagePath', storage_path, 'source', source, 'sourceRef', source_ref, 'version', version,
           'missing', array_remove(array[case when not level_checked then 'level' end, case when not subject_checked then 'subject' end,
                                         case when not year_checked then 'year' end, case when rights = 'unknown' then 'rights' end], null))
         order by created_at), '[]')
    from (select * from public.past_papers where status = 'needs_review' order by created_at limit least(greatest(coalesce(p_limit, 50), 1), 500)) s;
$$;

-- ------------------------------------------------------------------------------------------------ the private bucket

-- Only exists on Supabase (not in plain Postgres tests): the bucket, PDF only, 100 MB per file, never public.
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('boshplus-papers', 'boshplus-papers', false, 104857600, array['application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- Restrictive policies: the anonymous and signed-in Supabase roles can never read, list, upload, change or delete anything in
-- `boshplus-papers`, whatever other (permissive) storage policies exist now or later. Our server uses the service role,
-- which bypasses row level security, to sign links and upload.
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'objects')
     and exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'drop policy if exists "boshplus-papers: no direct access" on storage.objects';
    execute $p$create policy "boshplus-papers: no direct access" on storage.objects as restrictive for all to anon, authenticated
              using (bucket_id <> 'boshplus-papers') with check (bucket_id <> 'boshplus-papers')$p$;
  end if;
end $$;

-- The same for the tables, and the functions are for our server only.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'paper\_%' loop
    execute format('revoke all on function %s from public', r.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', r.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', r.sig); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.past_papers, public.past_paper_downloads from anon, authenticated;
    execute 'drop policy if exists "past_papers: no direct access" on public.past_papers';
    execute 'create policy "past_papers: no direct access" on public.past_papers as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "past_paper_downloads: no direct access" on public.past_paper_downloads';
    execute 'create policy "past_paper_downloads: no direct access" on public.past_paper_downloads as restrictive for all to anon, authenticated using (false) with check (false)';
  end if;
end $$;

/* ================================================================== 0015_paper_processing.sql */

-- BoshPlus past-paper processing: clearer, branded copies of the library's PDFs, made by the paper worker
-- (services/paper-worker) and served instead of the originals once they pass validation.
--
-- Run this once in the Supabase SQL editor, after 0014. It can be run again safely.
--
-- How it works:
--   * Every paper has one processing job per (source file, pipeline version). A new or changed paper gets a job by itself
--     (trigger below), and `paper_jobs_enqueue` adds jobs for anything a new pipeline version has not processed yet.
--   * The worker claims jobs (`paper_job_claim`, one worker per job thanks to a lease), downloads the ORIGINAL from the
--     private bucket, makes the enhanced PDF, validates it, uploads it under `enhanced/...` (the original is never touched),
--     then reports with `paper_job_complete`. Only a job that passed validation, for the paper's CURRENT file, switches the
--     paper to the enhanced copy: students then download it (same signed-link route, same Premium rules).
--   * Anything uncertain ends as `needs_review` (the original keeps being served); errors are retried, then `failed`.
--   * Students never touch these tables or functions: row level security is on and the client roles are locked out.
--
-- Owner, in the SQL editor:
--     select public.paper_processing_summary();          -- counts, progress by level and subject, recent errors
--     select public.paper_jobs_retry(null);              -- every failed / needs_review job back in the queue
--     select public.paper_jobs_retry('pp_...');          -- one paper

alter table public.past_papers add column if not exists enhanced_path text;
alter table public.past_papers add column if not exists enhanced_md5 text;
alter table public.past_papers add column if not exists enhanced_bytes bigint;
alter table public.past_papers add column if not exists enhanced_pages integer;
alter table public.past_papers add column if not exists enhanced_pipeline integer;
alter table public.past_papers add column if not exists enhanced_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'past_papers_enhanced_shape') then
    alter table public.past_papers add constraint past_papers_enhanced_shape check (
      (enhanced_path is null and enhanced_md5 is null and enhanced_bytes is null)
      or (enhanced_path ~ '^enhanced/[A-Za-z0-9][A-Za-z0-9_./-]+\.pdf$' and length(enhanced_path) <= 320 and enhanced_md5 ~ '^[a-f0-9]{32}$'
          and enhanced_bytes between 1 and 104857600 and enhanced_path not like '%..%'));
  end if;
end $$;

create table if not exists public.paper_jobs (
  id               bigint      generated always as identity primary key,
  paper_id         text        not null references public.past_papers (id) on delete cascade,
  -- The source file this job is for: a job for a file the paper no longer has can never switch the paper.
  source_sha256    text        not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  pipeline_version integer     not null check (pipeline_version >= 1),
  status           text        not null default 'pending' check (status in ('pending', 'processing', 'completed', 'failed', 'needs_review')),
  attempts         integer     not null default 0,
  max_attempts     integer     not null default 3,
  next_attempt_at  timestamptz not null default now(),
  locked_by        text,
  locked_until     timestamptz,
  last_error       text        check (last_error is null or length(last_error) <= 2000),
  -- What the worker found and did: digital | scanned | mixed | damaged; ocr: done | low_confidence | skipped | unavailable;
  -- latex: reconstructed | skipped (with the reason in the report).
  classification   text,
  ocr_status       text,
  latex_status     text,
  report           jsonb,
  output_path      text,
  output_sha256    text,
  output_md5       text,
  output_bytes     bigint,
  output_pages     integer,
  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  finished_at      timestamptz,
  updated_at       timestamptz not null default now(),
  unique (paper_id, source_sha256, pipeline_version)
);

create index if not exists paper_jobs_queue on public.paper_jobs (status, next_attempt_at, id);
create index if not exists paper_jobs_paper on public.paper_jobs (paper_id, pipeline_version desc);

alter table public.paper_jobs enable row level security;

-- The highest pipeline version any job has used (1 when there are none): new papers are queued for it.
create or replace function public.paper_pipeline_current()
returns integer
language sql
stable
as $$
  select coalesce(max(pipeline_version), 1) from public.paper_jobs;
$$;

-- Queues every paper (not rejected or withdrawn) that has no job yet for its current file at this pipeline version.
-- p_paper limits it to one paper. Returns how many jobs were added.
create or replace function public.paper_jobs_enqueue(p_version integer, p_paper text default null)
returns integer
language sql
as $$
  with ins as (
    insert into public.paper_jobs (paper_id, source_sha256, pipeline_version)
    select p.id, p.sha256, p_version from public.past_papers p
     where p.status in ('needs_review', 'published') and (p_paper is null or p.id = p_paper)
    on conflict (paper_id, source_sha256, pipeline_version) do nothing
    returning 1)
  select count(*)::int from ins;
$$;

-- A new paper, or a paper whose file changed, is queued at once; a changed file also stops serving the old enhanced copy.
create or replace function public.paper_jobs_on_paper_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.sha256 is distinct from old.sha256 then
    new.enhanced_path := null; new.enhanced_md5 := null; new.enhanced_bytes := null; new.enhanced_pages := null;
    new.enhanced_pipeline := null; new.enhanced_at := null;
  end if;
  return new;
end;
$$;

create or replace function public.paper_jobs_after_paper_change()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('needs_review', 'published') and (tg_op = 'INSERT' or new.sha256 is distinct from old.sha256 or new.status is distinct from old.status) then
    insert into public.paper_jobs (paper_id, source_sha256, pipeline_version)
    values (new.id, new.sha256, public.paper_pipeline_current())
    on conflict (paper_id, source_sha256, pipeline_version) do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists past_papers_enhanced_reset on public.past_papers;
create trigger past_papers_enhanced_reset before update of sha256 on public.past_papers
  for each row execute function public.paper_jobs_on_paper_change();
drop trigger if exists past_papers_queue_job on public.past_papers;
create trigger past_papers_queue_job after insert or update of sha256, status on public.past_papers
  for each row execute function public.paper_jobs_after_paper_change();

-- Gives a worker up to p_limit jobs it may work on for p_lease_seconds: waiting ones whose time has come, and ones whose
-- previous worker's lease ran out (it crashed). Each job goes to one worker only (row locks, SKIP LOCKED).
-- Returns [{job, paper: {...metadata, storagePath, sha256}}].
create or replace function public.paper_job_claim(p_worker text, p_limit integer default 5, p_lease_seconds integer default 900)
returns jsonb
language plpgsql
as $$
declare
  claimed jsonb;
begin
  if coalesce(trim(p_worker), '') = '' then
    raise exception 'name the worker';
  end if;
  with picked as (
    select j.id from public.paper_jobs j
     where (j.status = 'pending' and j.next_attempt_at <= now())
        or (j.status = 'processing' and j.locked_until < now())
     order by j.next_attempt_at, j.id
     limit least(greatest(coalesce(p_limit, 5), 1), 50)
     for update skip locked),
  upd as (
    update public.paper_jobs j set status = 'processing', attempts = j.attempts + 1, locked_by = p_worker,
           locked_until = now() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 900), 60), 7200)),
           started_at = now(), updated_at = now()
      from picked where j.id = picked.id
    returning j.*)
  select coalesce(jsonb_agg(jsonb_build_object(
           'job', jsonb_build_object('id', u.id, 'attempts', u.attempts, 'maxAttempts', u.max_attempts, 'pipelineVersion', u.pipeline_version, 'sourceSha256', u.source_sha256),
           'paper', jsonb_build_object('id', p.id, 'academicPath', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject_name,
             'subjectCode', p.subject_code, 'year', p.exam_year, 'session', p.exam_session, 'paperNumber', p.paper_number, 'kind', p.kind,
             'language', p.language, 'title', p.title, 'pages', p.page_count, 'storagePath', p.storage_path, 'sha256', p.sha256,
             'bytes', p.bytes, 'status', p.status, 'source', p.source, 'sourceRef', p.source_ref))
         order by u.id), '[]')
    into claimed
    from upd u join public.past_papers p on p.id = u.paper_id;
  return claimed;
end;
$$;

-- The worker's result for a job it holds. p_result: {"status": "completed" | "needs_review", "classification", "ocrStatus",
-- "latexStatus", "report", "output": {"path", "sha256", "md5", "bytes", "pages"}}.
-- A completed job switches the paper to the enhanced copy only when the paper still has the file the job was made from;
-- the paper's version goes up so phones offer the new copy. Returns {"applied": bool, "replacedPath": text | null}.
create or replace function public.paper_job_complete(p_job bigint, p_worker text, p_result jsonb)
returns jsonb
language plpgsql
as $$
declare
  j public.paper_jobs;
  p public.past_papers;
  st text := p_result->>'status';
  o jsonb := p_result->'output';
  old_path text;
begin
  if st not in ('completed', 'needs_review') then
    raise exception 'status must be completed or needs_review';
  end if;
  select * into j from public.paper_jobs where id = p_job for update;
  if not found or j.status <> 'processing' or j.locked_by is distinct from p_worker then
    raise exception 'job % is not held by %', p_job, p_worker;
  end if;
  if st = 'completed' and (o is null or o->>'path' is null or o->>'md5' is null) then
    raise exception 'a completed job needs its output';
  end if;
  update public.paper_jobs set status = st, locked_by = null, locked_until = null, last_error = null, finished_at = now(), updated_at = now(),
         classification = p_result->>'classification', ocr_status = p_result->>'ocrStatus', latex_status = p_result->>'latexStatus',
         report = p_result->'report', output_path = o->>'path', output_sha256 = o->>'sha256', output_md5 = o->>'md5',
         output_bytes = (o->>'bytes')::bigint, output_pages = (o->>'pages')::int
   where id = p_job;
  if st <> 'completed' then
    return jsonb_build_object('applied', false, 'replacedPath', null);
  end if;
  select * into p from public.past_papers where id = j.paper_id for update;
  if not found or p.sha256 <> j.source_sha256 or coalesce(p.enhanced_pipeline, 0) > j.pipeline_version then
    -- The paper's file changed meanwhile, or a newer pipeline already serves it: keep what is there.
    return jsonb_build_object('applied', false, 'replacedPath', null);
  end if;
  old_path := p.enhanced_path;
  update public.past_papers set enhanced_path = o->>'path', enhanced_md5 = o->>'md5', enhanced_bytes = (o->>'bytes')::bigint,
         enhanced_pages = (o->>'pages')::int, enhanced_pipeline = j.pipeline_version, enhanced_at = now(), updated_at = now(),
         version = case when p.enhanced_md5 is distinct from o->>'md5' then p.version + 1 else p.version end
   where id = p.id;
  return jsonb_build_object('applied', true, 'replacedPath', case when old_path is distinct from o->>'path' then old_path end);
end;
$$;

-- A failed attempt. Retryable errors wait (1, 4, 9 ... minutes) until max_attempts; then, or for a permanent error, `failed`.
create or replace function public.paper_job_fail(p_job bigint, p_worker text, p_error text, p_retryable boolean default true)
returns text
language plpgsql
as $$
declare
  j public.paper_jobs;
  st text;
begin
  select * into j from public.paper_jobs where id = p_job for update;
  if not found or j.status <> 'processing' or j.locked_by is distinct from p_worker then
    raise exception 'job % is not held by %', p_job, p_worker;
  end if;
  st := case when p_retryable and j.attempts < j.max_attempts then 'pending' else 'failed' end;
  update public.paper_jobs set status = st, locked_by = null, locked_until = null, last_error = left(p_error, 2000),
         next_attempt_at = now() + make_interval(mins => j.attempts * j.attempts), finished_at = case when st = 'failed' then now() end,
         updated_at = now()
   where id = p_job;
  return st;
end;
$$;

-- Owner: put failed and needs_review jobs (of one paper, or all) back in the queue with fresh attempts. Returns how many.
create or replace function public.paper_jobs_retry(p_paper text default null)
returns integer
language sql
as $$
  with u as (update public.paper_jobs set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
              where status in ('failed', 'needs_review') and (p_paper is null or paper_id = p_paper) returning 1)
  select count(*)::int from u;
$$;

-- For the owner and the admin route: where processing stands. Looks at each paper's latest job only.
create or replace function public.paper_processing_summary()
returns jsonb
language sql
stable
as $$
  with latest as (
    select distinct on (j.paper_id) j.*, p.academic_path, p.subject_name
      from public.paper_jobs j join public.past_papers p on p.id = j.paper_id
     order by j.paper_id, j.pipeline_version desc, j.id desc)
  select jsonb_build_object(
    'papers', (select count(*) from public.past_papers),
    'skipped', (select jsonb_build_object('rejected', count(*) filter (where status = 'rejected'), 'withdrawn', count(*) filter (where status = 'withdrawn')) from public.past_papers),
    'withoutJob', (select count(*) from public.past_papers p where p.status in ('needs_review', 'published') and not exists (select 1 from public.paper_jobs j where j.paper_id = p.id)),
    'byStatus', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from latest group by status) s), '{}'),
    'byLevel', coalesce((select jsonb_object_agg(academic_path, s) from (
                  select academic_path, jsonb_object_agg(status, n) s from (select academic_path, status, count(*) n from latest group by 1, 2) x group by 1) y), '{}'),
    'bySubject', coalesce((select jsonb_agg(jsonb_build_object('path', academic_path, 'subject', subject_name, 'total', total, 'completed', done) order by academic_path, subject_name)
                  from (select academic_path, subject_name, count(*) total, count(*) filter (where status = 'completed') done from latest group by 1, 2) z), '[]'),
    'serving', (select count(*) from public.past_papers where enhanced_path is not null),
    'outputBytes', (select coalesce(sum(enhanced_bytes), 0) from public.past_papers),
    'lastCompletedAt', (select max(finished_at) from public.paper_jobs where status = 'completed'),
    'errors', coalesce((select jsonb_agg(jsonb_build_object('paper', paper_id, 'status', status, 'attempts', attempts, 'error', last_error) order by updated_at desc)
                  from (select * from latest where status in ('failed', 'needs_review') or last_error is not null order by updated_at desc limit 25) e), '[]'));
$$;

-- Two papers can never share an enhanced file.
create unique index if not exists past_papers_enhanced_path on public.past_papers (enhanced_path) where enhanced_path is not null;

-- True when no OTHER paper serves, or has a job that produced, this output path (the worker picks another name otherwise).
create or replace function public.paper_output_path_free(p_path text, p_paper text)
returns boolean
language sql
stable
as $$
  select not exists (select 1 from public.past_papers where enhanced_path = p_path and id <> p_paper)
     and not exists (select 1 from public.paper_jobs where output_path = p_path and paper_id <> p_paper);
$$;

-- Every paper in the library, whatever its status, a page at a time (keyset on id), with its latest job: for the worker's
-- inventory report. Returns {"items": [...], "next": id | null}.
create or replace function public.paper_inventory(p_after text default null, p_limit integer default 200)
returns jsonb
language sql
stable
as $$
  with lim as (select least(greatest(coalesce(p_limit, 200), 1), 1000) n),
  page as (
    select p.*, row_number() over (order by p.id) rn from public.past_papers p
     where p_after is null or p.id > p_after order by p.id limit (select n + 1 from lim))
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'academicPath', g.academic_path, 'subject', g.subject_name, 'subjectCode', g.subject_code,
        'year', g.exam_year, 'session', g.exam_session, 'paperNumber', g.paper_number, 'kind', g.kind, 'language', g.language, 'title', g.title,
        'pages', g.page_count, 'bytes', g.bytes, 'sha256', g.sha256, 'storagePath', g.storage_path, 'status', g.status, 'access', g.access,
        'rights', g.rights, 'enhancedPath', g.enhanced_path, 'enhancedPipeline', g.enhanced_pipeline,
        'job', (select jsonb_build_object('status', j.status, 'pipelineVersion', j.pipeline_version, 'attempts', j.attempts, 'error', j.last_error,
                  'classification', j.classification, 'ocrStatus', j.ocr_status, 'latexStatus', j.latex_status, 'outputPath', j.output_path)
                  from public.paper_jobs j where j.paper_id = g.id order by j.pipeline_version desc, j.id desc limit 1))
        order by g.rn) from page g where g.rn <= (select n from lim)), '[]'),
    'next', (select id from page where rn = (select n from lim) and exists (select 1 from page where rn > (select n from lim))));
$$;

-- ------------------------------------------------------------------------------------------------ serving the enhanced copy

-- What the app is told about a paper: the file it will download is the enhanced one when there is one.
create or replace function public.paper_summary(p public.past_papers)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', p.id, 'academicPath', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject_name,
    'subjectCode', p.subject_code, 'specialtyIds', to_jsonb(p.specialty_ids), 'year', p.exam_year, 'session', p.exam_session,
    'paperNumber', p.paper_number, 'kind', p.kind, 'language', p.language, 'title', p.title, 'description', p.description,
    'pages', coalesce(p.enhanced_pages, p.page_count), 'bytes', coalesce(p.enhanced_bytes, p.bytes), 'md5', coalesce(p.enhanced_md5, p.md5),
    'access', p.access, 'version', p.version, 'publishedAt', p.published_at, 'enhanced', p.enhanced_path is not null);
$$;

create or replace function public.paper_get(p_path text, p_id text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('paper', public.paper_summary(p), 'storagePath', coalesce(p.enhanced_path, p.storage_path))
    from public.past_papers p where p.id = p_id and p.academic_path = p_path and p.status = 'published';
$$;

create or replace function public.paper_check(p_path text, p_ids text[])
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(
           case when p.id is null then jsonb_build_object('id', i.id, 'status', 'gone')
                else jsonb_build_object('id', i.id, 'status', 'published', 'version', p.version, 'md5', coalesce(p.enhanced_md5, p.md5), 'access', p.access) end
           order by i.n), '[]')
    from unnest(p_ids[1:500]) with ordinality as i(id, n)
    left join public.past_papers p on p.id = i.id and p.academic_path = p_path and p.status = 'published';
$$;

-- Locked: only our server and the worker (service role) may call these or read the table.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'paper\_%') loop
    execute format('revoke all on function %s from public', r.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', r.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', r.sig); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.paper_jobs from anon, authenticated;
    execute 'drop policy if exists "paper_jobs: no direct access" on public.paper_jobs';
    execute 'create policy "paper_jobs: no direct access" on public.paper_jobs as restrictive for all to anon, authenticated using (false) with check (false)';
  end if;
end $$;

/* ================================================================== 0016_quiz_rooms.sql */

-- BoshPlus Study Rooms, quiz battles: students answer the same questions at the same time and see a live leaderboard.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql (it reads names and pictures from public.user_data).
-- It can be run again safely. It sits beside the focus-timer rooms of 0007 and does not change them.
--
-- HOW IT STAYS FAIR WITHOUT A GAME SERVER
--   There is no long-running process. Every call (a phone polling the room, an answer, a host action) first runs
--   `qr_advance`, which locks the room's row and moves the game on from the times stored in it:
--
--       waiting -> countdown (3, 2, 1, GO) -> question -> locked -> results -> next -> question ... -> finished
--
--   A question is scored when it moves from locked to results (the reveal), so nothing on screen changes while answers
--   are locked.
--
--   (spec names: WAITING, COUNTDOWN, QUESTION_ACTIVE, ANSWER_LOCKED, QUESTION_RESULTS, NEXT_QUESTION, FINISHED; a room can
--   also be `closed`: ended by its host, abandoned, or left without a host). Each phase ends at a time worked out from the
--   previous phase's end, never from when somebody happened to poll, so a slow phone or a gap in polling changes nothing:
--   the next call catches the room up exactly. The phone's clock is never used: answers are timed with the database's
--   `now()` against the question's stored start, and every answer the app receives carries the server's clock.
--
--   The row lock also makes the races safe: two students taking the last place, two answers from one phone, an answer
--   arriving as the question closes. Answers are unique per (session, question, student) in the table itself.
--
-- WHAT A STUDENT CAN SEE
--   `qr_snapshot` is the only thing that leaves the database for a student. It never carries an account id (players are
--   named by a per-room `pid`), never anybody's answer before the reveal, and never the correct answer before the reveal.
--   A country flag is only there when that student chose to share it. No email, phone or location is stored here at all.
--
-- Only our own server (src/app/api/study-rooms+api.ts, with the Supabase secret key) calls these functions. It checks the
-- caller's Clerk token and passes their own id as p_user. The anonymous and signed-in roles are locked out at the bottom.
--
-- The scoring rules are mirrored in src/rooms/quiz/rules.ts (for the app's explanations and tests): change both together.

do $$
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first (this one reads names from public.user_data). The migrations go in order.';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

create table if not exists public.quiz_rooms (
  id                  uuid primary key default gen_random_uuid(),
  -- BOSH- and four characters with no look-alikes (no 0/O, 1/I/L). Cleared once a finished or closed room's code expires,
  -- so codes can be reused.
  code                text unique check (code is null or code ~ '^BOSH-[A-Z0-9]{4}$'),
  name                text not null check (char_length(name) between 1 and 40),
  visibility          text not null check (visibility in ('public', 'private')),
  -- classic: everyone for themself. teams: red against blue (team score = the sum of its players' scores).
  mode                text not null default 'classic' check (mode in ('classic', 'teams')),
  host_id             text not null check (length(host_id) between 1 and 128),
  level               text not null check (level in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  subject             text not null check (subject ~ '^[a-z0-9-]{1,80}$'),
  topic               text check (topic is null or char_length(topic) between 1 and 120),
  difficulty          text not null check (difficulty in ('easy', 'medium', 'hard', 'mixed')),
  language            text not null check (language in ('en', 'fr')),
  question_count      integer not null check (question_count between 1 and 30),
  time_per_question   integer not null check (time_per_question between 5 and 120),
  max_players         integer not null check (max_players between 2 and 50),
  source              text not null check (source in ('official', 'custom', 'ai')),
  -- sha256 of "<room id>:<password>", or null. Private rooms only.
  password_hash       text check (password_hash is null or password_hash ~ '^[0-9a-f]{64}$'),
  approval            boolean not null default false,
  locked              boolean not null default false,
  chat                boolean not null default true,
  -- Made by Quick Match: starts by itself once two students are in (see qr_join and qr_ready).
  quick               boolean not null default false,
  status              text not null default 'waiting'
                      check (status in ('waiting', 'countdown', 'question', 'locked', 'results', 'next', 'finished', 'closed')),
  phase_ends_at       timestamptz,
  current_index       integer not null default 0,
  session_id          uuid,
  session_number      integer not null default 0,
  started_at          timestamptz,
  question_started_at timestamptz,
  question_ends_at    timestamptz,
  auto_start_at       timestamptz,
  scheduled_at        timestamptz,
  closed_reason       text check (closed_reason is null or closed_reason in ('host_ended', 'host_left', 'abandoned', 'idle', 'empty')),
  -- 'fallback': the AI could not write questions, so official ones are used. 'relaxed': not enough questions on the exact
  -- topic or difficulty, so some come from nearby.
  questions_note      text check (questions_note is null or questions_note in ('fallback', 'relaxed')),
  expires_at          timestamptz not null default now() + interval '24 hours',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  active_at           timestamptz not null default now()
);

-- One game played in a room. A rematch is a new session in the same room. History reads sessions, which outlive their room.
create table if not exists public.quiz_room_sessions (
  id             uuid primary key default gen_random_uuid(),
  room_id        uuid references public.quiz_rooms (id) on delete set null,
  number         integer not null check (number >= 1),
  -- The room's settings when this game was played (name, level, subject, topic, difficulty, language, mode, time).
  settings       jsonb not null,
  question_count integer not null check (question_count between 1 and 30),
  status         text not null default 'waiting' check (status in ('waiting', 'playing', 'finished', 'closed')),
  winner_team    text check (winner_team is null or winner_team in ('red', 'blue')),
  started_at     timestamptz,
  finished_at    timestamptz,
  created_at     timestamptz not null default now()
);
create unique index if not exists quiz_room_sessions_number on public.quiz_room_sessions (room_id, number) where room_id is not null;

create table if not exists public.quiz_room_players (
  -- The player's handle in this room (shown as `pid`): what the app uses to name a player, never their account id.
  id                 uuid primary key default gen_random_uuid(),
  room_id            uuid not null references public.quiz_rooms (id) on delete cascade,
  user_id            text not null check (length(user_id) between 1 and 128),
  role               text not null check (role in ('host', 'player', 'spectator')),
  team               text check (team is null or team in ('red', 'blue')),
  -- pending: waiting for the host to let them in. left / removed: kept for the leaderboard and history.
  status             text not null default 'active' check (status in ('active', 'pending', 'left', 'removed')),
  ready              boolean not null default false,
  -- Running totals for the room's current session (reset when a session starts).
  score              integer not null default 0,
  correct_count      integer not null default 0,
  wrong_count        integer not null default 0,
  unanswered_count   integer not null default 0,
  current_streak     integer not null default 0,
  longest_streak     integer not null default 0,
  total_response_ms  bigint not null default 0,
  rank               integer,
  prev_rank          integer,
  -- ISO 3166 alpha-2, only when the student chose to show their flag.
  country            text check (country is null or country ~ '^[A-Z]{2}$'),
  reaction           text,
  reaction_at        timestamptz,
  joined_at          timestamptz not null default now(),
  last_seen          timestamptz not null default now(),
  left_at            timestamptz,
  unique (room_id, user_id)
);
create index if not exists quiz_room_players_user on public.quiz_room_players (user_id) where status in ('active', 'pending');

create table if not exists public.quiz_room_questions (
  session_id  uuid not null references public.quiz_room_sessions (id) on delete cascade,
  idx         integer not null check (idx between 0 and 29),
  -- Where the question came from (a lesson question id, 'ai:...', 'custom:...'), for "same questions" rematches.
  ref         text not null default '' check (char_length(ref) <= 200),
  -- Multiple choice today. 'image' and 'diagram' questions carry their picture in `media` ({ "url": ..., "alt": ... }).
  kind        text not null default 'mcq' check (kind in ('mcq', 'image', 'diagram')),
  prompt      text not null check (char_length(prompt) between 1 and 1000),
  options     jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct     integer not null check (correct between 0 and 5),
  explanation text not null default '' check (char_length(explanation) <= 1500),
  media       jsonb,
  started_at  timestamptz,
  ends_at     timestamptz,
  locked_at   timestamptz,
  primary key (session_id, idx)
);

create table if not exists public.quiz_room_answers (
  session_id   uuid not null,
  idx          integer not null,
  user_id      text not null check (length(user_id) between 1 and 128),
  -- Null: not answered in time.
  choice       integer check (choice is null or choice between 0 and 5),
  correct      boolean,
  points       integer not null default 0,
  speed_bonus  integer not null default 0,
  streak_bonus integer not null default 0,
  streak       integer not null default 0,
  -- Measured by the database from the question's start; the whole time allowed when not answered.
  response_ms  integer not null default 0 check (response_ms >= 0),
  rank_after   integer,
  answered_at  timestamptz,
  -- One answer per student per question, enforced here and not only in code.
  primary key (session_id, idx, user_id),
  foreign key (session_id, idx) references public.quiz_room_questions (session_id, idx) on delete cascade
);

-- The final leaderboard of a finished session: what history shows.
create table if not exists public.quiz_room_results (
  session_id     uuid not null references public.quiz_room_sessions (id) on delete cascade,
  user_id        text not null check (length(user_id) between 1 and 128),
  pid            uuid,
  rank           integer not null,
  score          integer not null,
  correct        integer not null,
  wrong          integer not null,
  unanswered     integer not null,
  accuracy       integer not null check (accuracy between 0 and 100),
  avg_ms         integer not null,
  longest_streak integer not null,
  team           text,
  awards         text[] not null default '{}',
  left_early     boolean not null default false,
  primary key (session_id, user_id)
);
create index if not exists quiz_room_results_user on public.quiz_room_results (user_id);

create table if not exists public.quiz_room_achievements (
  user_id    text not null check (length(user_id) between 1 and 128),
  kind       text not null check (kind in ('champion', 'hot_streak', 'global_learner', 'social_scholar', 'quiz_warrior')),
  session_id uuid,
  earned_at  timestamptz not null default now(),
  primary key (user_id, kind)
);

-- What a student earned, once: the unique key is what makes a retry or a refresh unable to pay twice. The app claims a
-- reward (adds the XP on the phone) and then acknowledges it.
create table if not exists public.quiz_room_rewards (
  id         uuid primary key default gen_random_uuid(),
  user_id    text not null check (length(user_id) between 1 and 128),
  session_id uuid not null,
  kind       text not null check (kind ~ '^(game|achievement:[a-z_]+)$'),
  xp         integer not null check (xp between 0 and 1000),
  coins      integer not null check (coins between 0 and 1000),
  answered   integer not null default 0,
  correct    integer not null default 0,
  level      text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  unique (user_id, session_id, kind)
);

create table if not exists public.quiz_room_invitations (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.quiz_rooms (id) on delete cascade,
  session_id uuid,
  from_user  text not null,
  to_user    text not null,
  created_at timestamptz not null default now(),
  unique (room_id, session_id, to_user)
);

create table if not exists public.quiz_room_reports (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid references public.quiz_rooms (id) on delete set null,
  reporter   text not null,
  reported   text not null,
  reason     text not null check (reason in ('abuse', 'cheating', 'spam', 'name', 'other')),
  created_at timestamptz not null default now(),
  unique (room_id, reporter, reported)
);

create table if not exists public.quiz_room_blocks (
  blocker    text not null,
  blocked    text not null,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

-- Lobby chat (before and after a game only). The text is checked on our server before it gets here.
create table if not exists public.quiz_room_chat (
  id         bigserial primary key,
  room_id    uuid not null references public.quiz_rooms (id) on delete cascade,
  user_id    text not null,
  body       text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists quiz_room_chat_room on public.quiz_room_chat (room_id, id);

-- The room's events, read by phones with a cursor (and ready for a realtime subscription later).
create table if not exists public.quiz_room_events (
  id         bigserial primary key,
  room_id    uuid not null references public.quiz_rooms (id) on delete cascade,
  type       text not null check (type in (
               'room_created', 'player_joined', 'player_left', 'player_removed', 'player_ready', 'player_reconnected',
               'approval_requested', 'player_approved', 'host_changed', 'room_locked', 'room_unlocked', 'settings_changed',
               'code_changed', 'team_changed', 'countdown_started', 'question_started', 'answer_submitted', 'question_ended',
               'results_revealed', 'leaderboard_updated', 'next_question', 'room_finished', 'room_closed', 'rematch_started',
               'reaction', 'chat_message')),
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists quiz_room_events_room on public.quiz_room_events (room_id, id);

-- Notification hooks: things worth telling a student who is not looking at the room. A dispatcher takes them with
-- qr_hooks_take and delivers them (inbox, push). `dedupe` stops one event being told twice.
create table if not exists public.quiz_room_hooks (
  id           bigserial primary key,
  user_id      text not null,
  kind         text not null check (kind in ('room_invited', 'room_starting', 'match_found', 'player_joined', 'session_scheduled')),
  room_id      uuid,
  payload      jsonb not null default '{}'::jsonb,
  dedupe       text unique,
  created_at   timestamptz not null default now(),
  delivered_at timestamptz
);

alter table public.quiz_rooms enable row level security;
alter table public.quiz_room_sessions enable row level security;
alter table public.quiz_room_players enable row level security;
alter table public.quiz_room_questions enable row level security;
alter table public.quiz_room_answers enable row level security;
alter table public.quiz_room_results enable row level security;
alter table public.quiz_room_achievements enable row level security;
alter table public.quiz_room_rewards enable row level security;
alter table public.quiz_room_invitations enable row level security;
alter table public.quiz_room_reports enable row level security;
alter table public.quiz_room_blocks enable row level security;
alter table public.quiz_room_chat enable row level security;
alter table public.quiz_room_events enable row level security;
alter table public.quiz_room_hooks enable row level security;

/* ------------------------------------------------------------------ rules (mirrored in src/rooms/quiz/rules.ts) */

create or replace function public.qr_rule(p_name text) returns integer language sql immutable as $$
  select case p_name
    when 'countdown_ms'   then 4000   -- 3, 2, 1, GO
    when 'grace_ms'       then 500    -- an answer sent just before the end still counts after a slow network
    when 'lock_ms'        then 1500   -- "answers locked" before the reveal
    when 'results_ms'     then 7000   -- the reveal, then the leaderboard
    when 'next_ms'        then 1500   -- "question 4 of 10"
    when 'here_sec'       then 20     -- a phone that has not polled for this long is "away"
    when 'abandon_sec'    then 90     -- a game nobody has looked at for this long is closed
    when 'idle_min'       then 30     -- a waiting room nobody has looked at for this long is closed
    when 'points'         then 100
    when 'speed_max'      then 50
    when 'streak3'        then 25
    when 'streak5'        then 50
    when 'auto_start_sec' then 20     -- a Quick Match room starts this long after the second student arrives
    when 'spectators'     then 30
  end
$$;

create or replace function public.qr_ms(p_ms integer) returns interval language sql immutable as $$
  select p_ms * interval '1 millisecond'
$$;

create or replace function public.qr_here() returns timestamptz language sql stable as $$
  select now() - make_interval(secs => public.qr_rule('here_sec'))
$$;

/* ------------------------------------------------------------------ helpers */

create or replace function public.qr_new_code() returns text language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..4 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    end loop;
    -- Never digits only: a code should not look like a PIN.
    if c ~ '[A-Z]' then
      return 'BOSH-' || c;
    end if;
  end loop;
end;
$$;

create or replace function public.qr_password_hash(p_room uuid, p_password text) returns text language sql immutable as $$
  select case when p_password is null or p_password = '' then null
              else encode(sha256(convert_to(p_room::text || ':' || p_password, 'UTF8')), 'hex') end
$$;

create or replace function public.qr_emit(p_room uuid, p_type text, p_payload jsonb default '{}'::jsonb) returns void language sql as $$
  insert into public.quiz_room_events (room_id, type, payload) values (p_room, p_type, coalesce(p_payload, '{}'::jsonb));
$$;

create or replace function public.qr_hook(p_user text, p_kind text, p_room uuid, p_payload jsonb, p_dedupe text) returns void language sql as $$
  insert into public.quiz_room_hooks (user_id, kind, room_id, payload, dedupe) values (p_user, p_kind, p_room, coalesce(p_payload, '{}'::jsonb), p_dedupe)
  on conflict (dedupe) do nothing;
$$;

-- A student's first name as they typed it at sign-up (the server cleans it again before it reaches anybody).
create or replace function public.qr_name(p_user text) returns text language sql stable as $$
  select coalesce(nullif(split_part(btrim(coalesce((select data ->> 'name' from public.user_data where user_id = p_user and key = 'profile'), '')), ' ', 1), ''), 'Student')
$$;

create or replace function public.qr_pid(p_room uuid, p_user text) returns uuid language sql stable as $$
  select id from public.quiz_room_players where room_id = p_room and user_id = p_user
$$;

-- Players (not spectators) who are in the room now.
create or replace function public.qr_player_count(p_room uuid) returns integer language sql stable as $$
  select count(*)::integer from public.quiz_room_players where room_id = p_room and status = 'active' and role in ('host', 'player')
$$;

create or replace function public.qr_blocked(a text, b text) returns boolean language sql stable as $$
  select exists (select 1 from public.quiz_room_blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
$$;

-- The team with fewer players in it (red on a tie), for a player joining a team game.
create or replace function public.qr_open_team(p_room uuid) returns text language sql stable as $$
  select case when (select count(*) from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator' and team = 'blue')
                 < (select count(*) from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator' and team = 'red')
              then 'blue' else 'red' end
$$;

create or replace function public.qr_close(p_room uuid, p_reason text) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
begin
  select * into r from public.quiz_rooms where id = p_room;
  if not found or r.status = 'closed' then return; end if;
  update public.quiz_rooms
     set status = 'closed', closed_reason = p_reason, phase_ends_at = null, auto_start_at = null, updated_at = now(),
         expires_at = least(expires_at, now() + interval '2 hours')
   where id = p_room;
  -- A game that did not finish pays nothing and is not in anybody's history.
  update public.quiz_room_sessions set status = 'closed' where id = r.session_id and status in ('waiting', 'playing');
  perform public.qr_emit(p_room, 'room_closed', jsonb_build_object('reason', p_reason));
end;
$$;

-- THE HOST RULE (when the host leaves the room or deletes their account):
--   1. the room passes to the player who is here (polled in the last 20 seconds) and has been in the room longest;
--   2. failing that, to the player who has been in the room longest even while away (they may be reconnecting);
--   3. spectators and students waiting for approval never become host: with no player left the room closes ('host_left').
-- Promoting someone else is the host's own choice (qr_host 'promote'); the host cannot remove themself.
create or replace function public.qr_hand_over(p_room uuid) returns void language plpgsql as $$
declare
  heir public.quiz_room_players;
begin
  select * into heir from public.quiz_room_players
   where room_id = p_room and status = 'active' and role = 'player'
   order by (last_seen > public.qr_here()) desc, joined_at, id
   limit 1;
  if not found then
    perform public.qr_close(p_room, 'host_left');
    return;
  end if;
  update public.quiz_room_players set role = 'host' where id = heir.id;
  update public.quiz_rooms set host_id = heir.user_id, updated_at = now() where id = p_room;
  perform public.qr_emit(p_room, 'host_changed', jsonb_build_object('pid', heir.id, 'name', public.qr_name(heir.user_id)));
end;
$$;

-- Takes a student out of a room (they left, or the host removed them). Their totals stay for the leaderboard.
create or replace function public.qr_drop(p_room uuid, p_user text, p_status text) returns void language plpgsql as $$
declare
  p public.quiz_room_players;
  r public.quiz_rooms;
begin
  select * into p from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if not found or p.status in ('left', 'removed') then return; end if;
  select * into r from public.quiz_rooms where id = p_room;
  update public.quiz_room_players
     set status = p_status, ready = false, left_at = now(), role = case when role = 'host' then 'player' else role end
   where id = p.id;
  perform public.qr_emit(p_room, case when p_status = 'removed' then 'player_removed' else 'player_left' end,
                         jsonb_build_object('pid', p.id, 'name', public.qr_name(p_user)));
  if r.status = 'closed' then return; end if;
  if p.role = 'host' and p.status = 'active' then
    perform public.qr_hand_over(p_room);
  elsif public.qr_player_count(p_room) = 0 then
    perform public.qr_close(p_room, 'empty');
  end if;
end;
$$;

-- Leaves every other room the student is still in (a student plays in one room at a time).
create or replace function public.qr_leave_others(p_user text, p_keep uuid) returns void language plpgsql as $$
declare
  old record;
begin
  for old in
    select p.room_id from public.quiz_room_players p join public.quiz_rooms r on r.id = p.room_id
     where p.user_id = p_user and p.status in ('active', 'pending') and r.status <> 'closed' and (p_keep is null or p.room_id <> p_keep)
  loop
    perform public.qr_drop(old.room_id, p_user, 'left');
  end loop;
end;
$$;

-- Closes rooms nobody uses, frees expired codes, and forgets old events and chat.
create or replace function public.qr_tidy() returns void language plpgsql as $$
declare
  stale record;
begin
  for stale in
    select id, status from public.quiz_rooms
     where (status = 'waiting' and active_at < now() - make_interval(mins => public.qr_rule('idle_min')))
        or (status in ('countdown', 'question', 'locked', 'results', 'next') and active_at < now() - make_interval(secs => public.qr_rule('abandon_sec')))
        or (status = 'finished' and active_at < now() - interval '2 hours')
     limit 50
  loop
    perform public.qr_close(stale.id, case when stale.status = 'waiting' then 'idle' when stale.status = 'finished' then 'empty' else 'abandoned' end);
  end loop;
  update public.quiz_rooms set code = null where code is not null and status in ('finished', 'closed') and expires_at < now();
  delete from public.quiz_room_events where created_at < now() - interval '1 day';
  delete from public.quiz_room_chat where created_at < now() - interval '1 day';
  delete from public.quiz_room_hooks where delivered_at < now() - interval '7 days';
end;
$$;

/* ------------------------------------------------------------------ the game */

-- Puts the given questions in a session (replacing any it had). `p_questions` was built by our server from its own
-- question banks, the AI writer or the host's own questions, already checked.
create or replace function public.qr_put_questions(p_session uuid, p_questions jsonb) returns integer language plpgsql as $$
declare
  q jsonb;
  i integer := 0;
begin
  delete from public.quiz_room_questions where session_id = p_session;
  for q in select value from jsonb_array_elements(coalesce(p_questions, '[]'::jsonb)) loop
    exit when i >= 30;
    insert into public.quiz_room_questions (session_id, idx, ref, kind, prompt, options, correct, explanation, media)
    values (p_session, i, left(coalesce(q ->> 'ref', ''), 200), coalesce(q ->> 'kind', 'mcq'), q ->> 'prompt', q -> 'options',
            (q ->> 'correct')::integer, left(coalesce(q ->> 'explanation', ''), 1500), case when jsonb_typeof(q -> 'media') = 'object' then q -> 'media' end);
    i := i + 1;
  end loop;
  update public.quiz_room_sessions set question_count = greatest(i, 1) where id = p_session;
  return i;
end;
$$;

create or replace function public.qr_session_settings(r public.quiz_rooms) returns jsonb language sql stable as $$
  select jsonb_build_object('name', r.name, 'level', r.level, 'subject', r.subject, 'topic', r.topic, 'difficulty', r.difficulty,
                            'language', r.language, 'mode', r.mode, 'timePerQuestion', r.time_per_question, 'source', r.source,
                            'visibility', r.visibility)
$$;

create or replace function public.qr_begin_countdown(p_room uuid, p_at timestamptz) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  away record;
begin
  select * into r from public.quiz_rooms where id = p_room;
  update public.quiz_room_players
     set score = 0, correct_count = 0, wrong_count = 0, unanswered_count = 0, current_streak = 0, longest_streak = 0,
         total_response_ms = 0, rank = null, prev_rank = null
   where room_id = p_room;
  update public.quiz_room_sessions set status = 'playing', started_at = p_at where id = r.session_id;
  update public.quiz_rooms
     set status = 'countdown', phase_ends_at = p_at + public.qr_ms(public.qr_rule('countdown_ms')), started_at = p_at,
         current_index = 0, auto_start_at = null, scheduled_at = null, updated_at = now()
   where id = p_room;
  perform public.qr_emit(p_room, 'countdown_started', jsonb_build_object('endsAt', p_at + public.qr_ms(public.qr_rule('countdown_ms'))));
  -- Tell players who have looked away (their phone stopped polling) that it is starting.
  for away in select user_id from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator' and last_seen < public.qr_here() loop
    perform public.qr_hook(away.user_id, 'room_starting', p_room, jsonb_build_object('name', r.name), 'starting:' || r.session_id || ':' || away.user_id);
  end loop;
end;
$$;

create or replace function public.qr_start_question(p_room uuid, p_idx integer, p_at timestamptz) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  ends timestamptz;
begin
  select * into r from public.quiz_rooms where id = p_room;
  ends := p_at + make_interval(secs => r.time_per_question);
  update public.quiz_room_questions set started_at = p_at, ends_at = ends where session_id = r.session_id and idx = p_idx;
  update public.quiz_rooms
     set status = 'question', current_index = p_idx, question_started_at = p_at, question_ends_at = ends,
         phase_ends_at = ends + public.qr_ms(public.qr_rule('grace_ms')), updated_at = now()
   where id = p_room;
  perform public.qr_emit(p_room, 'question_started', jsonb_build_object('index', p_idx, 'endsAt', ends));
end;
$$;

-- Scores the current question: everyone still in the room who did not answer gets an empty answer, then every answer is
-- marked and the leaderboard is ranked. Runs once per question, under the room's lock.
--   correct: 100, plus up to 50 for speed (in proportion to the time left when the database received the answer),
--            plus 25 while on a streak of 3 or 4 correct in a row, 50 from 5 in a row on;
--   wrong or not answered: 0, and the streak starts again.
-- Ranking: score, then correct answers, then the lower total response time (an unanswered question counts as all its
-- time, so not answering is never faster). Students level on all three share the rank.
create or replace function public.qr_score(p_room uuid) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  q public.quiz_room_questions;
  a record;
  p public.quiz_room_players;
  limit_ms integer;
  s integer;
  speed integer;
  sb integer;
begin
  select * into r from public.quiz_rooms where id = p_room;
  select * into q from public.quiz_room_questions where session_id = r.session_id and idx = r.current_index;
  if not found or q.locked_at is not null then return; end if;
  limit_ms := r.time_per_question * 1000;

  insert into public.quiz_room_answers (session_id, idx, user_id, choice, response_ms)
  select r.session_id, r.current_index, pl.user_id, null, limit_ms
    from public.quiz_room_players pl
   where pl.room_id = p_room and pl.status = 'active' and pl.role in ('host', 'player')
  on conflict do nothing;

  for a in select * from public.quiz_room_answers where session_id = r.session_id and idx = r.current_index order by user_id loop
    select * into p from public.quiz_room_players where room_id = p_room and user_id = a.user_id;
    if not found then continue; end if;
    if a.choice is not null and a.choice = q.correct then
      s := p.current_streak + 1;
      speed := greatest(0, least(public.qr_rule('speed_max'), round(public.qr_rule('speed_max') * (1 - a.response_ms::numeric / limit_ms))))::integer;
      sb := case when s >= 5 then public.qr_rule('streak5') when s >= 3 then public.qr_rule('streak3') else 0 end;
      update public.quiz_room_answers
         set correct = true, points = public.qr_rule('points') + speed + sb, speed_bonus = speed, streak_bonus = sb, streak = s
       where session_id = a.session_id and idx = a.idx and user_id = a.user_id;
      update public.quiz_room_players
         set score = score + public.qr_rule('points') + speed + sb, correct_count = correct_count + 1, current_streak = s,
             longest_streak = greatest(longest_streak, s), total_response_ms = total_response_ms + a.response_ms
       where id = p.id;
    else
      update public.quiz_room_answers set correct = false, points = 0, speed_bonus = 0, streak_bonus = 0, streak = 0
       where session_id = a.session_id and idx = a.idx and user_id = a.user_id;
      update public.quiz_room_players
         set wrong_count = wrong_count + (a.choice is not null)::integer, unanswered_count = unanswered_count + (a.choice is null)::integer,
             current_streak = 0, total_response_ms = total_response_ms + a.response_ms
       where id = p.id;
    end if;
  end loop;

  update public.quiz_room_players pl
     set prev_rank = pl.rank, rank = ranked.rk
    from (
      select x.id, rank() over (order by x.score desc, x.correct_count desc, x.total_response_ms asc)::integer as rk
        from public.quiz_room_players x
       where x.room_id = p_room and x.role in ('host', 'player')
         and exists (select 1 from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = x.user_id)
    ) ranked
   where pl.id = ranked.id;

  update public.quiz_room_answers an set rank_after = pl.rank
    from public.quiz_room_players pl
   where an.session_id = r.session_id and an.idx = r.current_index and pl.room_id = p_room and pl.user_id = an.user_id;

  update public.quiz_room_questions set locked_at = now() where session_id = r.session_id and idx = r.current_index;
end;
$$;

-- The end of a game: the final leaderboard, awards, rewards and achievements. Every insert is keyed so that running it
-- again (it cannot, under the lock, but a retry of a whole call can) pays nothing twice.
--   Awards, only when truly earned (several students can share one):
--     speed_demon    the fastest average time on correct answers, with at least half the questions right (3 at least),
--                    and faster on average than half the time allowed;
--     brain_master   the best accuracy, at 80 % or more;
--     unstoppable    the longest streak, at 5 or more;
--     sharp_shooter  every question right, in a game of 5 questions or more.
--   Rewards: XP 10 + 2 per correct answer (+15 / +10 / +5 for the top three when two or more played);
--            coins 5 (+25 / +15 / +10 for the top three when two or more played) + 10 per award.
--   Achievements (once ever): champion (win a game with others), hot_streak (10 in a row), global_learner (play with a
--   student who shows a different flag from yours), social_scholar (5 games with others), quiz_warrior (10 games).
--   Each achievement pays 25 XP and 50 coins, once.
create or replace function public.qr_finish(p_room uuid) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  n_players integer;
  ach record;
  member record;
  limit_ms integer;
begin
  select * into r from public.quiz_rooms where id = p_room;
  limit_ms := r.time_per_question * 1000;
  update public.quiz_rooms
     set status = 'finished', phase_ends_at = null, updated_at = now(), expires_at = greatest(expires_at, now() + interval '2 hours')
   where id = p_room;

  insert into public.quiz_room_results (session_id, user_id, pid, rank, score, correct, wrong, unanswered, accuracy, avg_ms, longest_streak, team, left_early)
  select r.session_id, p.user_id, p.id, coalesce(p.rank, 1), p.score, p.correct_count, p.wrong_count, p.unanswered_count,
         case when asked.n > 0 then round(100.0 * p.correct_count / asked.n)::integer else 0 end,
         case when asked.n > 0 then (p.total_response_ms / asked.n)::integer else 0 end,
         p.longest_streak, case when r.mode = 'teams' then p.team end, p.status <> 'active'
    from public.quiz_room_players p
    join lateral (select count(*)::integer as n from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = p.user_id) asked on true
   where p.room_id = p_room and p.role in ('host', 'player') and asked.n > 0
  on conflict do nothing;

  select count(*)::integer into n_players from public.quiz_room_results where session_id = r.session_id;

  -- Awards.
  with base as (
    select res.user_id, res.correct, res.accuracy, res.longest_streak,
           (select coalesce(avg(an.response_ms), 0) from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id and an.correct) as avg_correct_ms,
           (select count(*) from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id) as asked
      from public.quiz_room_results res where res.session_id = r.session_id
  ),
  speedy as (select * from base where correct >= greatest(3, ceil(asked / 2.0)) and avg_correct_ms < limit_ms / 2.0),
  awarded as (
    select b.user_id, array_remove(array[
             case when exists (select 1 from speedy s where s.user_id = b.user_id) and (select min(avg_correct_ms) from speedy) = (select avg_correct_ms from speedy s where s.user_id = b.user_id) then 'speed_demon' end,
             case when b.accuracy >= 80 and b.accuracy = (select max(accuracy) from base) then 'brain_master' end,
             case when b.longest_streak >= 5 and b.longest_streak = (select max(longest_streak) from base) then 'unstoppable' end,
             case when b.asked >= 5 and b.correct = b.asked then 'sharp_shooter' end
           ], null) as list
      from base b
  )
  update public.quiz_room_results res set awards = awarded.list from awarded where res.session_id = r.session_id and res.user_id = awarded.user_id;

  -- The winning team (none on a draw).
  if r.mode = 'teams' then
    update public.quiz_room_sessions set winner_team = (
      select case when sum(score) filter (where team = 'red') > coalesce(sum(score) filter (where team = 'blue'), 0) then 'red'
                  when sum(score) filter (where team = 'blue') > coalesce(sum(score) filter (where team = 'red'), 0) then 'blue' end
        from public.quiz_room_results where session_id = r.session_id)
     where id = r.session_id;
  end if;
  update public.quiz_room_sessions set status = 'finished', finished_at = now() where id = r.session_id;

  -- Rewards for the game.
  insert into public.quiz_room_rewards (user_id, session_id, kind, xp, coins, answered, correct, level)
  select res.user_id, r.session_id, 'game',
         10 + 2 * res.correct + case when n_players >= 2 then case res.rank when 1 then 15 when 2 then 10 when 3 then 5 else 0 end else 0 end,
         5 + case when n_players >= 2 then case res.rank when 1 then 25 when 2 then 15 when 3 then 10 else 0 end else 0 end + 10 * coalesce(array_length(res.awards, 1), 0),
         res.correct + res.wrong + res.unanswered, res.correct, r.level
    from public.quiz_room_results res where res.session_id = r.session_id
  on conflict do nothing;

  -- Achievements, each paid once ever.
  for member in select res.*, pl.country from public.quiz_room_results res left join public.quiz_room_players pl on pl.id = res.pid where res.session_id = r.session_id loop
    for ach in
      select k from (values
        ('champion', member.rank = 1 and n_players >= 2),
        ('hot_streak', member.longest_streak >= 10),
        ('global_learner', member.country is not null and exists (
           select 1 from public.quiz_room_results o join public.quiz_room_players op on op.id = o.pid
            where o.session_id = r.session_id and o.user_id <> member.user_id and op.country is not null and op.country <> member.country)),
        ('social_scholar', (select count(*) from public.quiz_room_results mine
                             where mine.user_id = member.user_id
                               and (select count(*) from public.quiz_room_results o where o.session_id = mine.session_id) >= 2) >= 5),
        ('quiz_warrior', (select count(*) from public.quiz_room_results mine where mine.user_id = member.user_id) >= 10)
      ) as t(k, earned)
      where earned
    loop
      insert into public.quiz_room_achievements (user_id, kind, session_id) values (member.user_id, ach.k, r.session_id) on conflict do nothing;
      if found then
        insert into public.quiz_room_rewards (user_id, session_id, kind, xp, coins, level) values (member.user_id, r.session_id, 'achievement:' || ach.k, 25, 50, r.level)
        on conflict do nothing;
      end if;
    end loop;
  end loop;

  perform public.qr_emit(p_room, 'room_finished', jsonb_build_object('sessionId', r.session_id));
end;
$$;

-- Moves the game on to where it should be now. Locks the room's row for the rest of the call.
create or replace function public.qr_advance(p_room uuid) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  guard integer := 0;
begin
  select * into r from public.quiz_rooms where id = p_room for update;
  if not found then return; end if;
  loop
    guard := guard + 1;
    exit when guard > 200 or r.status in ('finished', 'closed');

    if r.status = 'waiting' then
      if r.active_at < now() - make_interval(mins => public.qr_rule('idle_min')) then
        perform public.qr_close(p_room, 'idle');
      elsif r.auto_start_at is not null and r.auto_start_at <= now() then
        if public.qr_player_count(p_room) >= 2 then
          -- From now, not from when it was due: a room nobody polled must not skip its first questions.
          perform public.qr_begin_countdown(p_room, now());
        else
          update public.quiz_rooms set auto_start_at = null where id = p_room;
        end if;
      elsif r.scheduled_at is not null and r.scheduled_at <= now() and public.qr_player_count(p_room) >= 1 then
        perform public.qr_begin_countdown(p_room, now());
      else
        exit;
      end if;
    else
      -- A game nobody is looking at any more is closed rather than played out to empty seats.
      if not exists (select 1 from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator'
                       and last_seen > now() - make_interval(secs => public.qr_rule('abandon_sec'))) then
        perform public.qr_close(p_room, 'abandoned');
      elsif r.phase_ends_at is null or r.phase_ends_at > now() then
        exit;
      elsif r.status = 'countdown' then
        perform public.qr_start_question(p_room, 0, r.phase_ends_at);
      elsif r.status = 'question' then
        update public.quiz_rooms set status = 'locked', phase_ends_at = r.phase_ends_at + public.qr_ms(public.qr_rule('lock_ms')), updated_at = now() where id = p_room;
        perform public.qr_emit(p_room, 'question_ended', jsonb_build_object('index', r.current_index));
      elsif r.status = 'locked' then
        -- Scored at the reveal, not at the lock: a score that moved while answers are locked would tell a student
        -- whether they were right before everyone sees the answer.
        perform public.qr_score(p_room);
        update public.quiz_rooms set status = 'results', phase_ends_at = r.phase_ends_at + public.qr_ms(public.qr_rule('results_ms')), updated_at = now() where id = p_room;
        perform public.qr_emit(p_room, 'results_revealed', jsonb_build_object('index', r.current_index));
        perform public.qr_emit(p_room, 'leaderboard_updated', jsonb_build_object('index', r.current_index));
      elsif r.status = 'results' then
        if r.current_index + 1 >= (select question_count from public.quiz_room_sessions where id = r.session_id) then
          perform public.qr_finish(p_room);
        else
          update public.quiz_rooms set status = 'next', phase_ends_at = r.phase_ends_at + public.qr_ms(public.qr_rule('next_ms')), updated_at = now() where id = p_room;
          perform public.qr_emit(p_room, 'next_question', jsonb_build_object('index', r.current_index + 1));
        end if;
      elsif r.status = 'next' then
        perform public.qr_start_question(p_room, r.current_index + 1, r.phase_ends_at);
      end if;
    end if;
    select * into r from public.quiz_rooms where id = p_room;
  end loop;
end;
$$;

/* ------------------------------------------------------------------ what a student sees */

create or replace function public.qr_snapshot(p_room uuid, p_user text, p_since bigint) returns jsonb language plpgsql stable as $$
declare
  r public.quiz_rooms;
  me public.quiz_room_players;
  member boolean;
  is_host boolean;
  q public.quiz_room_questions;
  sess public.quiz_room_sessions;
  players jsonb;
  pending jsonb := '[]'::jsonb;
  question jsonb := null;
  reveal jsonb := null;
  final jsonb := null;
  teams jsonb := null;
  chat jsonb := '[]'::jsonb;
  reactions jsonb;
  events jsonb := '[]'::jsonb;
  cursor bigint;
  playing boolean;
begin
  select * into r from public.quiz_rooms where id = p_room;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  member := found;
  is_host := member and me.role = 'host' and me.status = 'active';
  select * into sess from public.quiz_room_sessions where id = r.session_id;
  playing := r.status in ('countdown', 'question', 'locked', 'results', 'next');

  select coalesce(jsonb_agg(jsonb_build_object(
           'pid', p.id,
           'name', coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student'),
           'avatar', pf.data ->> 'avatar',
           'country', p.country,
           'role', p.role,
           'team', p.team,
           'ready', p.ready,
           'here', p.last_seen > public.qr_here(),
           'you', p.user_id = p_user,
           'left', p.status <> 'active',
           'score', p.score,
           'rank', p.rank,
           'prevRank', p.prev_rank,
           'correct', p.correct_count,
           'streak', p.current_streak,
           'answered', r.status in ('question', 'locked') and exists (
              select 1 from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = r.current_index and an.user_id = p.user_id and an.answered_at is not null)
         ) order by p.joined_at, p.id), '[]'::jsonb)
    into players
    from public.quiz_room_players p
    left join public.user_data pf on pf.user_id = p.user_id and pf.key = 'profile'
   where p.room_id = p_room
     and (p.status = 'active' or (p.status = 'left' and p.rank is not null and r.status <> 'waiting'));

  if is_host then
    select coalesce(jsonb_agg(jsonb_build_object(
             'pid', p.id,
             'name', coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student'),
             'avatar', pf.data ->> 'avatar',
             'country', p.country
           ) order by p.joined_at), '[]'::jsonb)
      into pending
      from public.quiz_room_players p
      left join public.user_data pf on pf.user_id = p.user_id and pf.key = 'profile'
     where p.room_id = p_room and p.status = 'pending';
  end if;

  if r.status in ('countdown', 'next') then
    question := jsonb_build_object('index', case when r.status = 'next' then r.current_index + 1 else 0 end, 'total', sess.question_count);
  elsif r.status in ('question', 'locked', 'results') then
    select * into q from public.quiz_room_questions where session_id = r.session_id and idx = r.current_index;
    question := jsonb_build_object(
      'index', q.idx, 'total', sess.question_count, 'kind', q.kind, 'prompt', q.prompt, 'options', q.options, 'media', q.media,
      'startedAt', q.started_at, 'endsAt', q.ends_at,
      'answered', (select count(*) from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = q.idx and an.answered_at is not null),
      'eligible', (select count(*) from public.quiz_room_players pl where pl.room_id = p_room and pl.status = 'active' and pl.role <> 'spectator'),
      'yourChoice', (select an.choice from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = q.idx and an.user_id = p_user)
    );
    -- The correct answer and how everyone answered: only once the question is revealed.
    if r.status = 'results' then
      reveal := jsonb_build_object(
        'index', q.idx, 'correct', q.correct, 'explanation', q.explanation,
        'distribution', (select jsonb_agg((select count(*) from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = q.idx and an.choice = i) order by i)
                           from generate_series(0, jsonb_array_length(q.options) - 1) as i),
        'you', (select jsonb_build_object('choice', an.choice, 'correct', an.correct, 'points', an.points, 'speedBonus', an.speed_bonus,
                                          'streakBonus', an.streak_bonus, 'streak', an.streak, 'responseMs', an.response_ms, 'rank', an.rank_after)
                  from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = q.idx and an.user_id = p_user)
      );
    end if;
  end if;

  if r.mode = 'teams' then
    select jsonb_build_object(
             'red', jsonb_build_object('score', coalesce(sum(p.score) filter (where p.team = 'red'), 0), 'players', count(*) filter (where p.team = 'red')),
             'blue', jsonb_build_object('score', coalesce(sum(p.score) filter (where p.team = 'blue'), 0), 'players', count(*) filter (where p.team = 'blue')))
      into teams
      from public.quiz_room_players p
     where p.room_id = p_room and p.role <> 'spectator' and (p.status = 'active' or (p.status = 'left' and p.rank is not null));
  end if;

  if r.status = 'finished' then
    final := jsonb_build_object(
      'sessionId', r.session_id,
      'winnerTeam', sess.winner_team,
      'standings', (select coalesce(jsonb_agg(jsonb_build_object(
                       'pid', res.pid,
                       'name', coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student'),
                       'avatar', pf.data ->> 'avatar', 'country', pl.country, 'you', res.user_id = p_user,
                       'rank', res.rank, 'score', res.score, 'correct', res.correct, 'wrong', res.wrong, 'unanswered', res.unanswered,
                       'accuracy', res.accuracy, 'avgMs', res.avg_ms, 'longestStreak', res.longest_streak, 'team', res.team,
                       'awards', to_jsonb(res.awards), 'left', res.left_early
                     ) order by res.rank, res.score desc, res.pid), '[]'::jsonb)
                      from public.quiz_room_results res
                      left join public.quiz_room_players pl on pl.id = res.pid
                      left join public.user_data pf on pf.user_id = res.user_id and pf.key = 'profile'
                     where res.session_id = r.session_id),
      'rewards', (select coalesce(jsonb_agg(jsonb_build_object('kind', rw.kind, 'xp', rw.xp, 'coins', rw.coins) order by rw.kind), '[]'::jsonb)
                    from public.quiz_room_rewards rw where rw.user_id = p_user and rw.session_id = r.session_id)
    );
  end if;

  -- Chat is for the lobby only (and after the game): it is never shown during the quiz.
  if member and r.chat and r.status in ('waiting', 'finished') then
    select coalesce(jsonb_agg(m.j order by m.id), '[]'::jsonb) into chat from (
      select c.id, jsonb_build_object(
               'id', c.id, 'pid', public.qr_pid(p_room, c.user_id), 'name', public.qr_name(c.user_id), 'body', c.body,
               'at', c.created_at, 'you', c.user_id = p_user) as j
        from public.quiz_room_chat c
       where c.room_id = p_room and not public.qr_blocked(p_user, c.user_id)
       order by c.id desc limit 30) m;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('pid', p.id, 'kind', p.reaction, 'at', p.reaction_at) order by p.reaction_at), '[]'::jsonb)
    into reactions
    from public.quiz_room_players p
   where p.room_id = p_room and p.reaction_at > now() - interval '8 seconds' and not public.qr_blocked(p_user, p.user_id);

  select coalesce(max(id), 0) into cursor from public.quiz_room_events where room_id = p_room;
  -- The first read only learns where the log is: events are news, not history.
  if p_since is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'type', e.type, 'at', e.created_at, 'data', e.payload) order by e.id), '[]'::jsonb)
      into events
      from (select * from public.quiz_room_events where room_id = p_room and id > p_since order by id limit 50) e;
  end if;

  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'cursor', cursor,
    'room', jsonb_build_object(
      'id', r.id, 'code', r.code, 'name', r.name, 'visibility', r.visibility, 'mode', r.mode, 'level', r.level, 'subject', r.subject,
      'topic', r.topic, 'difficulty', r.difficulty, 'language', r.language, 'questionCount', coalesce(sess.question_count, r.question_count),
      'timePerQuestion', r.time_per_question, 'maxPlayers', r.max_players, 'source', r.source, 'hasPassword', r.password_hash is not null,
      'approval', r.approval, 'locked', r.locked, 'chat', r.chat, 'quick', r.quick, 'status', r.status, 'phaseEndsAt', r.phase_ends_at,
      'index', r.current_index, 'sessionId', r.session_id, 'sessionNumber', r.session_number, 'startedAt', r.started_at,
      'autoStartAt', r.auto_start_at, 'scheduledAt', r.scheduled_at, 'closedReason', r.closed_reason, 'questionsNote', r.questions_note,
      'expiresAt', r.expires_at
    ),
    'you', case when member then jsonb_build_object('pid', me.id, 'role', me.role, 'status', me.status, 'ready', me.ready, 'team', me.team, 'host', is_host) end,
    'players', players,
    'pending', pending,
    'question', question,
    'reveal', reveal,
    'teams', teams,
    'final', final,
    'chat', chat,
    'reactions', reactions,
    'events', events
  );
end;
$$;

-- Every call from a student goes through here: tidy, catch the room up, and check they are in it.
create or replace function public.qr_member(p_room uuid, p_user text) returns text language plpgsql as $$
declare
  p public.quiz_room_players;
begin
  perform public.qr_advance(p_room);
  if not exists (select 1 from public.quiz_rooms where id = p_room) then return 'not_found'; end if;
  select * into p from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if not found or p.status = 'left' then return 'not_member'; end if;
  if p.status = 'removed' then return 'removed'; end if;
  return null;
end;
$$;

create or replace function public.qr_refuse(p_error text) returns jsonb language sql immutable as $$
  select jsonb_build_object('ok', false, 'error', p_error)
$$;

/* ------------------------------------------------------------------ what the server calls */

-- A new room. `p_settings` and `p_questions` were checked by our server (src/server/study-rooms.ts). For Quick Match
-- (`quick: true`) the room is only made when no open room fits after all (checked again under a lock, so two students
-- matching at the same moment end up together rather than in two empty rooms).
create or replace function public.qr_create(p_user text, p_settings jsonb, p_questions jsonb, p_country text) returns jsonb language plpgsql as $$
declare
  s jsonb := coalesce(p_settings, '{}'::jsonb);
  new_id uuid := gen_random_uuid();
  sess_id uuid := gen_random_uuid();
  tries integer := 0;
  n integer;
  r public.quiz_rooms;
  found_room uuid;
begin
  perform public.qr_tidy();
  if coalesce((s ->> 'quick')::boolean, false) then
    perform pg_advisory_xact_lock(hashtext('quiz-room-quick-match'));
    found_room := public.qr_find_match(p_user, s);
    if found_room is not null then
      return public.qr_join(p_user, null, found_room, null, false, p_country);
    end if;
  end if;
  if coalesce(jsonb_array_length(p_questions), 0) = 0 then
    return public.qr_refuse('no_questions');
  end if;
  perform public.qr_leave_others(p_user, null);

  loop
    begin
      insert into public.quiz_rooms (id, code, name, visibility, mode, host_id, level, subject, topic, difficulty, language,
                                     question_count, time_per_question, max_players, source, password_hash, approval, chat, quick,
                                     scheduled_at, questions_note, session_id, session_number)
      values (new_id, public.qr_new_code(), s ->> 'name', s ->> 'visibility', coalesce(s ->> 'mode', 'classic'), p_user, s ->> 'level',
              s ->> 'subject', nullif(s ->> 'topic', ''), s ->> 'difficulty', s ->> 'language', (s ->> 'questionCount')::integer,
              (s ->> 'timePerQuestion')::integer, (s ->> 'maxPlayers')::integer, s ->> 'source',
              public.qr_password_hash(new_id, s ->> 'password'), coalesce((s ->> 'approval')::boolean, false),
              coalesce((s ->> 'chat')::boolean, true), coalesce((s ->> 'quick')::boolean, false),
              (s ->> 'scheduledAt')::timestamptz, nullif(s ->> 'questionsNote', ''), sess_id, 1);
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 20 then return public.qr_refuse('busy'); end if;
    end;
  end loop;

  select * into r from public.quiz_rooms where id = new_id;
  insert into public.quiz_room_sessions (id, room_id, number, settings, question_count) values (sess_id, new_id, 1, public.qr_session_settings(r), 1);
  n := public.qr_put_questions(sess_id, p_questions);
  update public.quiz_rooms set question_count = n where id = new_id;
  insert into public.quiz_room_players (room_id, user_id, role, team, country)
  values (new_id, p_user, 'host', case when r.mode = 'teams' then 'red' end, p_country);
  perform public.qr_emit(new_id, 'room_created', jsonb_build_object('name', r.name));
  if r.scheduled_at is not null then
    perform public.qr_hook(p_user, 'session_scheduled', new_id, jsonb_build_object('name', r.name, 'at', r.scheduled_at), 'scheduled:' || new_id);
  end if;
  return public.qr_snapshot(new_id, p_user, null);
end;
$$;

-- The best open public room for Quick Match, or null. In order:
--   1. the same level, subject, language and difficulty, and the topic asked for (or any topic when none was asked);
--   2. the same level, subject, language and difficulty, any topic;
--   3. near matches: the same level, subject and language, any difficulty; then the same level and language.
-- Within a tier: a room that has not started yet, then the fullest, then the oldest. A game already running is only
-- joined while fewer than half its questions have been asked. Rooms with someone the student blocked (or who blocked
-- them) as host are never offered.
create or replace function public.qr_find_match(p_user text, p_prefs jsonb) returns uuid language sql stable as $$
  with open_rooms as (
    select r.*, (select count(*) from public.quiz_room_players p where p.room_id = r.id and p.status in ('active', 'pending') and p.role <> 'spectator') as taken
      from public.quiz_rooms r
     where r.visibility = 'public' and not r.locked and r.password_hash is null and not r.approval
       and r.status in ('waiting', 'countdown', 'question', 'locked', 'results', 'next')
       and (r.status = 'waiting' or r.current_index < r.question_count / 2)
       and r.active_at > now() - interval '2 minutes'
       and r.level = p_prefs ->> 'level' and r.language = p_prefs ->> 'language'
       and not public.qr_blocked(p_user, r.host_id)
       and not exists (select 1 from public.quiz_room_players me where me.room_id = r.id and me.user_id = p_user and me.status = 'removed')
  ),
  tiered as (
    select o.*, case
             when o.subject = p_prefs ->> 'subject' and o.difficulty = p_prefs ->> 'difficulty'
                  and (coalesce(p_prefs ->> 'topic', '') = '' or o.topic = p_prefs ->> 'topic') then 1
             when o.subject = p_prefs ->> 'subject' and o.difficulty = p_prefs ->> 'difficulty' then 2
             when o.subject = p_prefs ->> 'subject' then 3
             else 4 end as tier
      from open_rooms o
     where o.taken < o.max_players
  )
  select id from tiered order by tier, (status = 'waiting') desc, taken desc, created_at limit 1
$$;

create or replace function public.qr_quick_match(p_user text, p_prefs jsonb) returns jsonb language plpgsql as $$
declare
  found_room uuid;
  tier integer;
begin
  perform public.qr_tidy();
  found_room := public.qr_find_match(p_user, p_prefs);
  if found_room is null then return jsonb_build_object('ok', true, 'room', null); end if;
  select case
           when r.subject = p_prefs ->> 'subject' and r.difficulty = p_prefs ->> 'difficulty' and (coalesce(p_prefs ->> 'topic', '') = '' or r.topic = p_prefs ->> 'topic') then 1
           when r.subject = p_prefs ->> 'subject' and r.difficulty = p_prefs ->> 'difficulty' then 2
           when r.subject = p_prefs ->> 'subject' then 3 else 4 end
    into tier from public.quiz_rooms r where r.id = found_room;
  return jsonb_build_object('ok', true, 'room', found_room, 'tier', tier);
end;
$$;

-- What the join screen needs to know about a code before joining: nothing secret.
create or replace function public.qr_peek(p_user text, p_code text) returns jsonb language plpgsql as $$
declare
  r public.quiz_rooms;
  taken integer;
begin
  perform public.qr_tidy();
  select * into r from public.quiz_rooms where code = upper(btrim(coalesce(p_code, '')));
  if not found then return public.qr_refuse('not_found'); end if;
  perform public.qr_advance(r.id);
  select * into r from public.quiz_rooms where id = r.id;
  select count(*) into taken from public.quiz_room_players where room_id = r.id and status in ('active', 'pending') and role <> 'spectator';
  return jsonb_build_object('ok', true, 'room', jsonb_build_object(
    'id', r.id, 'name', r.name, 'level', r.level, 'subject', r.subject, 'topic', r.topic, 'difficulty', r.difficulty, 'language', r.language,
    'mode', r.mode, 'status', r.status, 'players', taken, 'maxPlayers', r.max_players, 'hostName', public.qr_name(r.host_id),
    'hasPassword', r.password_hash is not null, 'approval', r.approval, 'locked', r.locked,
    'expired', r.status in ('finished', 'closed') and r.expires_at < now() or (r.status = 'closed'),
    'member', exists (select 1 from public.quiz_room_players p where p.room_id = r.id and p.user_id = p_user and p.status in ('active', 'pending'))
  ));
end;
$$;

-- Joining by code (or by id from Explore and Quick Match). Refusals: not_found, expired (the room has ended), removed
-- (the host removed this student), blocked, locked, password (one is needed), wrong_password, full.
-- A student joins a game in progress as a player while fewer than half its questions have been asked (their missed
-- questions count as not answered), later as a spectator.
create or replace function public.qr_join(p_user text, p_code text, p_room uuid, p_password text, p_spectate boolean, p_country text) returns jsonb language plpgsql as $$
declare
  r public.quiz_rooms;
  me public.quiz_room_players;
  spectate boolean;
  taken integer;
  new_status text;
begin
  perform public.qr_tidy();
  if p_room is null then
    select id into p_room from public.quiz_rooms where code = upper(btrim(coalesce(p_code, '')));
    if p_room is null then return public.qr_refuse('not_found'); end if;
  end if;
  perform public.qr_advance(p_room);
  select * into r from public.quiz_rooms where id = p_room;
  if not found then return public.qr_refuse('not_found'); end if;
  if r.status = 'closed' or (r.status = 'finished' and r.expires_at < now()) then return public.qr_refuse('expired'); end if;

  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if found and me.status in ('active', 'pending') then
    update public.quiz_room_players set last_seen = now() where id = me.id;
    return public.qr_snapshot(p_room, p_user, null);
  end if;
  if found and me.status = 'removed' then return public.qr_refuse('removed'); end if;
  if public.qr_blocked(p_user, r.host_id) then return public.qr_refuse('blocked'); end if;
  if r.locked then return public.qr_refuse('locked'); end if;
  if r.password_hash is not null then
    if coalesce(p_password, '') = '' then return public.qr_refuse('password'); end if;
    if public.qr_password_hash(r.id, p_password) <> r.password_hash then return public.qr_refuse('wrong_password'); end if;
  end if;

  spectate := coalesce(p_spectate, false)
              or (r.status in ('countdown', 'question', 'locked', 'results', 'next') and r.current_index >= r.question_count / 2.0)
              or r.status = 'finished';
  if spectate then
    if (select count(*) from public.quiz_room_players where room_id = p_room and status = 'active' and role = 'spectator') >= public.qr_rule('spectators') then
      return public.qr_refuse('full');
    end if;
  else
    -- Under the room's lock, so two students cannot both take the last place.
    select count(*) into taken from public.quiz_room_players where room_id = p_room and status in ('active', 'pending') and role <> 'spectator';
    if taken >= r.max_players then return public.qr_refuse('full'); end if;
  end if;

  perform public.qr_leave_others(p_user, p_room);
  new_status := case when r.approval and not spectate then 'pending' else 'active' end;
  insert into public.quiz_room_players (room_id, user_id, role, team, status, country)
  values (p_room, p_user, case when spectate then 'spectator' else 'player' end,
          case when r.mode = 'teams' and not spectate then public.qr_open_team(p_room) end, new_status, p_country)
  on conflict (room_id, user_id) do update
     set role = excluded.role, team = coalesce(public.quiz_room_players.team, excluded.team), status = excluded.status,
         country = excluded.country, ready = false, left_at = null, last_seen = now();
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;

  if new_status = 'pending' then
    perform public.qr_emit(p_room, 'approval_requested', jsonb_build_object('pid', me.id, 'name', public.qr_name(p_user)));
  else
    perform public.qr_emit(p_room, 'player_joined', jsonb_build_object('pid', me.id, 'name', public.qr_name(p_user), 'role', me.role));
    perform public.qr_hook(r.host_id, 'player_joined', p_room, jsonb_build_object('name', public.qr_name(p_user), 'room', r.name), 'joined:' || p_room || ':' || p_user);
    if r.quick then
      perform public.qr_hook(p_user, 'match_found', p_room, jsonb_build_object('room', r.name), 'match:' || p_room || ':' || p_user);
    end if;
  end if;
  -- A Quick Match room starts by itself a little after the second student arrives.
  if r.quick and r.status = 'waiting' and r.auto_start_at is null and public.qr_player_count(p_room) >= 2 then
    update public.quiz_rooms set auto_start_at = now() + make_interval(secs => public.qr_rule('auto_start_sec')) where id = p_room;
  end if;
  update public.quiz_rooms set active_at = now() where id = p_room;
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Reading the room. Also how a phone says it is here; a phone that had gone quiet is announced as reconnected.
create or replace function public.qr_state(p_user text, p_room uuid, p_since bigint) returns jsonb language plpgsql as $$
declare
  p public.quiz_room_players;
  refusal text;
begin
  select * into p from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if found and p.status in ('active', 'pending') then
    update public.quiz_room_players set last_seen = now() where id = p.id;
    if p.status = 'active' and p.last_seen < public.qr_here() then
      perform public.qr_emit(p_room, 'player_reconnected', jsonb_build_object('pid', p.id, 'name', public.qr_name(p_user)));
    end if;
  end if;
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  update public.quiz_rooms set active_at = now() where id = p_room and status <> 'closed';
  return public.qr_snapshot(p_room, p_user, p_since);
end;
$$;

-- One answer per question, never changed. Refusals: not_open (no question is open, or it is another one),
-- spectator, pending. A second answer returns the first one with `already: true`.
create or replace function public.qr_answer(p_user text, p_room uuid, p_index integer, p_choice integer) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  me public.quiz_room_players;
  q public.quiz_room_questions;
  response integer;
  inserted boolean;
  answered integer;
  eligible integer;
begin
  update public.quiz_room_players set last_seen = now() where room_id = p_room and user_id = p_user and status = 'active';
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if me.status = 'pending' then return public.qr_refuse('pending'); end if;
  if me.role = 'spectator' then return public.qr_refuse('spectator'); end if;

  if exists (select 1 from public.quiz_room_answers where session_id = r.session_id and idx = p_index and user_id = p_user and answered_at is not null) then
    return public.qr_snapshot(p_room, p_user, null) || jsonb_build_object('already', true);
  end if;
  -- `qr_member` already closed the question if its time (plus the grace for the network) has run out.
  if r.status <> 'question' or r.current_index <> p_index then
    return public.qr_refuse('not_open');
  end if;
  select * into q from public.quiz_room_questions where session_id = r.session_id and idx = p_index;
  if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(q.options) then return public.qr_refuse('bad_request'); end if;

  response := least(r.time_per_question * 1000, greatest(0, floor(extract(epoch from (now() - q.started_at)) * 1000)))::integer;
  insert into public.quiz_room_answers (session_id, idx, user_id, choice, response_ms, answered_at)
  values (r.session_id, p_index, p_user, p_choice, response, now())
  on conflict do nothing;
  inserted := found;
  if not inserted then
    return public.qr_snapshot(p_room, p_user, null) || jsonb_build_object('already', true);
  end if;

  select count(*) into answered from public.quiz_room_answers where session_id = r.session_id and idx = p_index and answered_at is not null;
  perform public.qr_emit(p_room, 'answer_submitted', jsonb_build_object('index', p_index, 'pid', me.id, 'answered', answered));
  -- Everyone who is here has answered: close the question now instead of waiting for the clock.
  select count(*) into eligible from public.quiz_room_players
   where room_id = p_room and status = 'active' and role <> 'spectator' and last_seen > public.qr_here()
     and not exists (select 1 from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = p_index and an.user_id = quiz_room_players.user_id and an.answered_at is not null);
  if eligible = 0 then
    update public.quiz_rooms set phase_ends_at = now() where id = p_room;
    perform public.qr_advance(p_room);
  end if;
  return public.qr_snapshot(p_room, p_user, null) || jsonb_build_object('already', false);
end;
$$;

create or replace function public.qr_ready(p_user text, p_room uuid, p_ready boolean) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  me public.quiz_room_players;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if r.status <> 'waiting' or me.status <> 'active' or me.role = 'spectator' then return public.qr_refuse('not_open'); end if;
  update public.quiz_room_players set ready = coalesce(p_ready, false), last_seen = now() where id = me.id;
  perform public.qr_emit(p_room, 'player_ready', jsonb_build_object('pid', me.id, 'ready', coalesce(p_ready, false)));
  -- Quick Match: everyone ready (two at least) starts the game straight away.
  if r.quick and public.qr_player_count(p_room) >= 2
     and not exists (select 1 from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator' and not ready) then
    perform public.qr_begin_countdown(p_room, now());
  end if;
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Host only. Starts the countdown; a host may start alone (a practice run) or before everyone is ready.
create or replace function public.qr_start(p_user text, p_room uuid) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  if r.host_id <> p_user then return public.qr_refuse('forbidden'); end if;
  if r.status <> 'waiting' then return public.qr_refuse('not_open'); end if;
  if not exists (select 1 from public.quiz_room_questions where session_id = r.session_id) then return public.qr_refuse('no_questions'); end if;
  perform public.qr_begin_countdown(p_room, now());
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Host only: lock / unlock, remove, promote, approve / deny, end, new_code, chat on|off, approval on|off, team.
create or replace function public.qr_host(p_user text, p_room uuid, p_action text, p_target uuid, p_value text) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  t public.quiz_room_players;
  tries integer := 0;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  if r.host_id <> p_user then return public.qr_refuse('forbidden'); end if;
  if r.status = 'closed' then return public.qr_refuse('not_open'); end if;
  if p_target is not null then
    select * into t from public.quiz_room_players where id = p_target and room_id = p_room;
    if not found then return public.qr_refuse('not_found'); end if;
    if t.user_id = p_user then return public.qr_refuse('bad_request'); end if;
  end if;

  case p_action
    when 'lock', 'unlock' then
      update public.quiz_rooms set locked = (p_action = 'lock'), updated_at = now() where id = p_room;
      perform public.qr_emit(p_room, case when p_action = 'lock' then 'room_locked' else 'room_unlocked' end, '{}'::jsonb);
    when 'remove' then
      if t.id is null then return public.qr_refuse('bad_request'); end if;
      perform public.qr_drop(p_room, t.user_id, 'removed');
    when 'promote' then
      if t.id is null or t.status <> 'active' or t.role <> 'player' then return public.qr_refuse('bad_request'); end if;
      update public.quiz_room_players set role = 'player' where room_id = p_room and user_id = p_user;
      update public.quiz_room_players set role = 'host' where id = t.id;
      update public.quiz_rooms set host_id = t.user_id, updated_at = now() where id = p_room;
      perform public.qr_emit(p_room, 'host_changed', jsonb_build_object('pid', t.id, 'name', public.qr_name(t.user_id)));
    when 'approve' then
      if t.id is null or t.status <> 'pending' then return public.qr_refuse('bad_request'); end if;
      update public.quiz_room_players set status = 'active', joined_at = now() where id = t.id;
      perform public.qr_emit(p_room, 'player_approved', jsonb_build_object('pid', t.id, 'name', public.qr_name(t.user_id)));
    when 'deny' then
      if t.id is null or t.status <> 'pending' then return public.qr_refuse('bad_request'); end if;
      update public.quiz_room_players set status = 'removed', left_at = now() where id = t.id;
    when 'end' then
      perform public.qr_close(p_room, 'host_ended');
    when 'new_code' then
      if r.status <> 'waiting' then return public.qr_refuse('not_open'); end if;
      loop
        begin
          update public.quiz_rooms set code = public.qr_new_code(), expires_at = now() + interval '24 hours', updated_at = now() where id = p_room;
          exit;
        exception when unique_violation then
          tries := tries + 1;
          if tries > 20 then return public.qr_refuse('busy'); end if;
        end;
      end loop;
      perform public.qr_emit(p_room, 'code_changed', '{}'::jsonb);
    when 'chat' then
      update public.quiz_rooms set chat = (p_value = 'on'), updated_at = now() where id = p_room;
      perform public.qr_emit(p_room, 'settings_changed', jsonb_build_object('chat', p_value = 'on'));
    when 'approval' then
      update public.quiz_rooms set approval = (p_value = 'on' and r.visibility = 'private'), updated_at = now() where id = p_room;
      perform public.qr_emit(p_room, 'settings_changed', jsonb_build_object('approval', p_value = 'on'));
    when 'team' then
      if t.id is null or r.mode <> 'teams' or p_value not in ('red', 'blue') or r.status <> 'waiting' then return public.qr_refuse('bad_request'); end if;
      update public.quiz_room_players set team = p_value where id = t.id;
      perform public.qr_emit(p_room, 'team_changed', jsonb_build_object('pid', t.id, 'team', p_value));
    else
      return public.qr_refuse('bad_request');
  end case;
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Host only, while waiting: new settings (and the questions our server picked for them). Everyone's "ready" is cleared.
-- `password`: absent keeps it, '' removes it, anything else sets it.
create or replace function public.qr_settings(p_user text, p_room uuid, p_settings jsonb, p_questions jsonb) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  s jsonb := coalesce(p_settings, '{}'::jsonb);
  n integer;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  if r.host_id <> p_user then return public.qr_refuse('forbidden'); end if;
  if r.status <> 'waiting' then return public.qr_refuse('not_open'); end if;
  if (select count(*) from public.quiz_room_players where room_id = p_room and status in ('active', 'pending') and role <> 'spectator') > (s ->> 'maxPlayers')::integer then
    return public.qr_refuse('full');
  end if;
  update public.quiz_rooms
     set name = s ->> 'name', visibility = s ->> 'visibility', mode = coalesce(s ->> 'mode', mode), level = s ->> 'level',
         subject = s ->> 'subject', topic = nullif(s ->> 'topic', ''), difficulty = s ->> 'difficulty', language = s ->> 'language',
         time_per_question = (s ->> 'timePerQuestion')::integer, max_players = (s ->> 'maxPlayers')::integer, source = s ->> 'source',
         approval = coalesce((s ->> 'approval')::boolean, approval) and s ->> 'visibility' = 'private',
         chat = coalesce((s ->> 'chat')::boolean, chat),
         password_hash = case when s ->> 'visibility' = 'public' then null
                              when s ? 'password' then public.qr_password_hash(id, s ->> 'password') else password_hash end,
         questions_note = nullif(s ->> 'questionsNote', ''), updated_at = now()
   where id = p_room;
  if p_questions is not null and jsonb_array_length(p_questions) > 0 then
    n := public.qr_put_questions(r.session_id, p_questions);
    update public.quiz_rooms set question_count = n where id = p_room;
  end if;
  select * into r from public.quiz_rooms where id = p_room;
  update public.quiz_room_sessions set settings = public.qr_session_settings(r) where id = r.session_id;
  if r.mode = 'teams' then
    update public.quiz_room_players p set team = coalesce(p.team, 'red') where p.room_id = p_room and p.role <> 'spectator';
  else
    update public.quiz_room_players set team = null where room_id = p_room;
  end if;
  update public.quiz_room_players set ready = false where room_id = p_room;
  perform public.qr_emit(p_room, 'settings_changed', '{}'::jsonb);
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Host only, after a game: a new game in the same room with the same group (new questions, the same ones, harder, or
-- another topic: our server works out which and sends them). Players who left are invited back.
create or replace function public.qr_rematch(p_user text, p_room uuid, p_settings jsonb, p_questions jsonb) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  sess_id uuid := gen_random_uuid();
  prev uuid;
  s jsonb := coalesce(p_settings, '{}'::jsonb);
  n integer;
  gone record;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  if r.host_id <> p_user then return public.qr_refuse('forbidden'); end if;
  if r.status <> 'finished' then return public.qr_refuse('not_open'); end if;
  if coalesce(jsonb_array_length(p_questions), 0) = 0 then return public.qr_refuse('no_questions'); end if;
  prev := r.session_id;
  update public.quiz_rooms
     set status = 'waiting', phase_ends_at = null, current_index = 0, session_id = sess_id, session_number = session_number + 1,
         topic = coalesce(nullif(s ->> 'topic', ''), case when s ? 'topic' then null else topic end),
         difficulty = coalesce(s ->> 'difficulty', difficulty), source = coalesce(s ->> 'source', source),
         questions_note = nullif(s ->> 'questionsNote', ''), expires_at = now() + interval '24 hours', updated_at = now(), active_at = now()
   where id = p_room;
  select * into r from public.quiz_rooms where id = p_room;
  insert into public.quiz_room_sessions (id, room_id, number, settings, question_count) values (sess_id, p_room, r.session_number, public.qr_session_settings(r), 1);
  n := public.qr_put_questions(sess_id, p_questions);
  update public.quiz_rooms set question_count = n where id = p_room;
  update public.quiz_room_players set ready = false where room_id = p_room;
  for gone in select res.user_id from public.quiz_room_results res
               where res.session_id = prev and not exists (select 1 from public.quiz_room_players p where p.room_id = p_room and p.user_id = res.user_id and p.status = 'active') loop
    insert into public.quiz_room_invitations (room_id, session_id, from_user, to_user) values (p_room, sess_id, p_user, gone.user_id) on conflict do nothing;
    perform public.qr_hook(gone.user_id, 'room_invited', p_room, jsonb_build_object('room', r.name, 'from', public.qr_name(p_user), 'code', r.code), 'invite:' || sess_id || ':' || gone.user_id);
  end loop;
  perform public.qr_emit(p_room, 'rematch_started', jsonb_build_object('sessionNumber', r.session_number));
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

create or replace function public.qr_switch_team(p_user text, p_room uuid, p_team text) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  me public.quiz_room_players;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if r.mode <> 'teams' or r.status <> 'waiting' or me.role = 'spectator' or p_team not in ('red', 'blue') then return public.qr_refuse('bad_request'); end if;
  update public.quiz_room_players set team = p_team, ready = false where id = me.id;
  perform public.qr_emit(p_room, 'team_changed', jsonb_build_object('pid', me.id, 'team', p_team));
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

create or replace function public.qr_leave(p_user text, p_room uuid) returns jsonb language plpgsql as $$
begin
  perform public.qr_advance(p_room);
  perform public.qr_drop(p_room, p_user, 'left');
  return jsonb_build_object('ok', true);
end;
$$;

-- A preset reaction. Spectators have two (clap, wow); players have all of them. At most one every 1.5 seconds.
create or replace function public.qr_react(p_user text, p_room uuid, p_kind text) returns jsonb language plpgsql as $$
declare
  refusal text;
  me public.quiz_room_players;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if me.status <> 'active' then return public.qr_refuse('pending'); end if;
  if p_kind is null or p_kind not in ('clap', 'fire', 'wow', 'laugh', 'heart', 'think')
     or (me.role = 'spectator' and p_kind not in ('clap', 'wow')) then
    return public.qr_refuse('bad_request');
  end if;
  if me.reaction_at is null or me.reaction_at < now() - interval '1.5 seconds' then
    update public.quiz_room_players set reaction = p_kind, reaction_at = now(), last_seen = now() where id = me.id;
    perform public.qr_emit(p_room, 'reaction', jsonb_build_object('pid', me.id, 'kind', p_kind));
  end if;
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- A lobby message (already checked by our server). Never during a game; at most one every 3 seconds and 8 a minute.
create or replace function public.qr_chat(p_user text, p_room uuid, p_body text) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  me public.quiz_room_players;
  new_id bigint;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if me.status <> 'active' then return public.qr_refuse('pending'); end if;
  if not r.chat or r.status not in ('waiting', 'finished') then return public.qr_refuse('chat_off'); end if;
  if p_body is null or char_length(btrim(p_body)) = 0 or char_length(p_body) > 200 then return public.qr_refuse('bad_request'); end if;
  if exists (select 1 from public.quiz_room_chat where room_id = p_room and user_id = p_user and created_at > now() - interval '3 seconds')
     or (select count(*) from public.quiz_room_chat where room_id = p_room and user_id = p_user and created_at > now() - interval '1 minute') >= 8 then
    return public.qr_refuse('slow_down');
  end if;
  insert into public.quiz_room_chat (room_id, user_id, body) values (p_room, p_user, btrim(p_body)) returning id into new_id;
  perform public.qr_emit(p_room, 'chat_message', jsonb_build_object('id', new_id, 'pid', me.id));
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

create or replace function public.qr_report(p_user text, p_room uuid, p_target uuid, p_reason text, p_block boolean) returns jsonb language plpgsql as $$
declare
  t public.quiz_room_players;
begin
  select * into t from public.quiz_room_players where id = p_target and room_id = p_room;
  if not found or t.user_id = p_user then return public.qr_refuse('not_found'); end if;
  if not exists (select 1 from public.quiz_room_players where room_id = p_room and user_id = p_user) then return public.qr_refuse('not_member'); end if;
  if p_reason is not null then
    insert into public.quiz_room_reports (room_id, reporter, reported, reason) values (p_room, p_user, t.user_id, p_reason) on conflict do nothing;
  end if;
  if coalesce(p_block, false) then
    insert into public.quiz_room_blocks (blocker, blocked) values (p_user, t.user_id) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Explore: open public rooms. Filters (all optional): q, level, subject, topic, difficulty, language, status
-- ('waiting' | 'playing'), free (only rooms with a place). Sort: popular (most people in it), newest, soon (starting
-- soonest), players (most players). Hosts the student blocked, or who blocked them, are left out.
create or replace function public.qr_explore(p_user text, p_filters jsonb) returns jsonb language plpgsql as $$
declare
  f jsonb := coalesce(p_filters, '{}'::jsonb);
  result jsonb;
begin
  perform public.qr_tidy();
  with rooms as (
    select r.*,
           (select count(*) from public.quiz_room_players p where p.room_id = r.id and p.status = 'active' and p.role <> 'spectator') as players,
           (select count(*) from public.quiz_room_players p where p.room_id = r.id and p.status = 'active') as people,
           (select coalesce(jsonb_agg(distinct p.country), '[]'::jsonb) from public.quiz_room_players p where p.room_id = r.id and p.status = 'active' and p.country is not null) as flags
      from public.quiz_rooms r
     where r.visibility = 'public' and r.status not in ('finished', 'closed') and r.active_at > now() - interval '10 minutes'
       and not public.qr_blocked(p_user, r.host_id)
       and (coalesce(f ->> 'level', '') = '' or r.level = f ->> 'level')
       and (coalesce(f ->> 'subject', '') = '' or r.subject = f ->> 'subject')
       and (coalesce(f ->> 'topic', '') = '' or r.topic = f ->> 'topic')
       and (coalesce(f ->> 'difficulty', '') = '' or r.difficulty = f ->> 'difficulty')
       and (coalesce(f ->> 'language', '') = '' or r.language = f ->> 'language')
       and (coalesce(f ->> 'status', '') = '' or (f ->> 'status' = 'waiting' and r.status = 'waiting') or (f ->> 'status' = 'playing' and r.status <> 'waiting'))
       and (coalesce(f ->> 'q', '') = '' or r.name ilike '%' || (f ->> 'q') || '%' or r.topic ilike '%' || (f ->> 'q') || '%' or r.subject ilike '%' || (f ->> 'q') || '%')
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'name', x.name, 'level', x.level, 'subject', x.subject, 'topic', x.topic, 'difficulty', x.difficulty,
           'language', x.language, 'mode', x.mode, 'players', x.players, 'maxPlayers', x.max_players, 'flags', x.flags,
           'hostName', public.qr_name(x.host_id), 'hostAvatar', (select data ->> 'avatar' from public.user_data where user_id = x.host_id and key = 'profile'),
           'status', x.status, 'startsAt', coalesce(x.auto_start_at, x.scheduled_at), 'questionCount', x.question_count,
           'timePerQuestion', x.time_per_question, 'createdAt', x.created_at, 'quick', x.quick
         ) order by x.ord), '[]'::jsonb)
    into result
    from (
      select rooms.*, row_number() over (order by
               case when f ->> 'sort' = 'newest' then extract(epoch from rooms.created_at) end desc nulls last,
               case when f ->> 'sort' = 'soon' then extract(epoch from coalesce(rooms.auto_start_at, rooms.scheduled_at, rooms.created_at + interval '1 day')) end asc nulls last,
               case when f ->> 'sort' = 'players' then rooms.players end desc nulls last,
               rooms.people desc, rooms.created_at desc) as ord
        from rooms
       where not coalesce((f ->> 'free')::boolean, false) or rooms.players < rooms.max_players
       order by ord
       limit 50
    ) x;
  return jsonb_build_object('ok', true, 'now', now(), 'rooms', result);
end;
$$;

-- What the Study Rooms home shows at the top, counted from the rooms themselves: students in a room whose phone checked in
-- during the last minute, open public and private rooms with someone in them, and how many countries students chose to show.
create or replace function public.qr_live_stats() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'ok', true,
    'students', (select count(distinct p.user_id) from public.quiz_room_players p join public.quiz_rooms r on r.id = p.room_id
                  where p.status = 'active' and r.status not in ('finished', 'closed') and p.last_seen > now() - interval '60 seconds'),
    'rooms', (select count(*) from public.quiz_rooms r where r.status not in ('finished', 'closed') and r.active_at > now() - interval '2 minutes'),
    'countries', (select count(distinct p.country) from public.quiz_room_players p join public.quiz_rooms r on r.id = p.room_id
                   where p.status = 'active' and p.country is not null and r.status not in ('finished', 'closed') and p.last_seen > now() - interval '60 seconds')
  )
$$;

-- The room the student is in now (waiting or playing), so the app can take them back to it.
create or replace function public.qr_mine(p_user text) returns jsonb language sql stable as $$
  select coalesce((select jsonb_build_object('id', r.id, 'status', r.status, 'name', r.name)
                     from public.quiz_room_players p join public.quiz_rooms r on r.id = p.room_id
                    where p.user_id = p_user and p.status in ('active', 'pending') and r.status not in ('finished', 'closed')
                    order by p.joined_at desc limit 1), 'null'::jsonb)
$$;

-- History: the student's finished games, newest first.
create or replace function public.qr_history(p_user text, p_limit integer) returns jsonb language sql stable as $$
  select jsonb_build_object('ok', true, 'games', coalesce(jsonb_agg(g.j order by g.finished_at desc), '[]'::jsonb))
    from (
      select s.finished_at, jsonb_build_object(
               'sessionId', s.id, 'name', s.settings ->> 'name', 'finishedAt', s.finished_at, 'level', s.settings ->> 'level',
               'subject', s.settings ->> 'subject', 'topic', s.settings ->> 'topic', 'mode', s.settings ->> 'mode',
               'players', (select count(*) from public.quiz_room_results o where o.session_id = s.id),
               'rank', res.rank, 'score', res.score, 'correct', res.correct, 'questions', s.question_count, 'awards', to_jsonb(res.awards),
               'team', res.team, 'winnerTeam', s.winner_team) as j
        from public.quiz_room_results res join public.quiz_room_sessions s on s.id = res.session_id
       where res.user_id = p_user and s.status = 'finished'
       order by s.finished_at desc
       limit least(greatest(coalesce(p_limit, 30), 1), 100)
    ) g
$$;

-- One past game in detail: every question with the student's answer, the correct answer and why, points and time, and
-- their rank after each question. Only for a student who played in it.
create or replace function public.qr_game(p_user text, p_session uuid) returns jsonb language plpgsql stable as $$
declare
  s public.quiz_room_sessions;
  mine public.quiz_room_results;
begin
  select * into s from public.quiz_room_sessions where id = p_session and status = 'finished';
  if not found then return public.qr_refuse('not_found'); end if;
  select * into mine from public.quiz_room_results where session_id = p_session and user_id = p_user;
  if not found then return public.qr_refuse('not_found'); end if;
  return jsonb_build_object(
    'ok', true,
    'game', jsonb_build_object(
      'sessionId', s.id, 'settings', s.settings, 'finishedAt', s.finished_at, 'winnerTeam', s.winner_team, 'questionCount', s.question_count,
      'you', jsonb_build_object('rank', mine.rank, 'score', mine.score, 'correct', mine.correct, 'wrong', mine.wrong, 'unanswered', mine.unanswered,
                                'accuracy', mine.accuracy, 'avgMs', mine.avg_ms, 'longestStreak', mine.longest_streak, 'awards', to_jsonb(mine.awards), 'team', mine.team),
      'questions', (select coalesce(jsonb_agg(jsonb_build_object(
                       'index', q.idx, 'prompt', q.prompt, 'options', q.options, 'correct', q.correct, 'explanation', q.explanation, 'kind', q.kind, 'media', q.media,
                       'choice', an.choice, 'isCorrect', an.correct, 'points', coalesce(an.points, 0), 'speedBonus', coalesce(an.speed_bonus, 0),
                       'streakBonus', coalesce(an.streak_bonus, 0), 'responseMs', an.response_ms, 'rank', an.rank_after, 'asked', an.user_id is not null
                     ) order by q.idx), '[]'::jsonb)
                      from public.quiz_room_questions q
                      left join public.quiz_room_answers an on an.session_id = q.session_id and an.idx = q.idx and an.user_id = p_user
                     where q.session_id = p_session),
      'standings', (select coalesce(jsonb_agg(jsonb_build_object(
                       'pid', res.pid, 'name', public.qr_name(res.user_id), 'you', res.user_id = p_user, 'rank', res.rank, 'score', res.score,
                       'correct', res.correct, 'accuracy', res.accuracy, 'team', res.team, 'awards', to_jsonb(res.awards)
                     ) order by res.rank, res.score desc), '[]'::jsonb)
                      from public.quiz_room_results res where res.session_id = p_session)
    )
  );
end;
$$;

-- Rewards not yet added to the student's XP on a phone, with their coins and achievements so far.
create or replace function public.qr_rewards(p_user text) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'ok', true,
    'unclaimed', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'xp', xp, 'coins', coins, 'answered', answered,
                                                               'correct', correct, 'level', level, 'sessionId', session_id) order by created_at), '[]'::jsonb)
                    from public.quiz_room_rewards where user_id = p_user and claimed_at is null),
    'coins', (select coalesce(sum(coins), 0) from public.quiz_room_rewards where user_id = p_user),
    'games', (select count(*) from public.quiz_room_results where user_id = p_user),
    'wins', (select count(*) from public.quiz_room_results res where res.user_id = p_user and res.rank = 1
               and (select count(*) from public.quiz_room_results o where o.session_id = res.session_id) >= 2),
    'achievements', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'earnedAt', earned_at) order by earned_at), '[]'::jsonb)
                       from public.quiz_room_achievements where user_id = p_user)
  )
$$;

-- The phone added these rewards: they are never handed out again.
-- `p_ids` is a JSON array of reward ids (JSON rather than uuid[] so every caller, PostgREST or not, can send it).
drop function if exists public.qr_rewards_ack(text, uuid[]);
create or replace function public.qr_rewards_ack(p_user text, p_ids jsonb) returns jsonb language plpgsql as $$
declare
  n integer;
begin
  update public.quiz_room_rewards set claimed_at = now()
   where user_id = p_user and claimed_at is null
     and id::text in (select jsonb_array_elements_text(case when jsonb_typeof(p_ids) = 'array' then p_ids else '[]'::jsonb end));
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'claimed', n);
end;
$$;

-- For the notification dispatcher: takes up to p_limit hooks not yet delivered and marks them delivered.
create or replace function public.qr_hooks_take(p_limit integer) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  with taken as (
    update public.quiz_room_hooks h set delivered_at = now()
     where h.id in (select id from public.quiz_room_hooks where delivered_at is null order by id limit least(greatest(coalesce(p_limit, 50), 1), 500) for update skip locked)
    returning h.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'userId', user_id, 'kind', kind, 'roomId', room_id, 'payload', payload) order by id), '[]'::jsonb)
    into result from taken;
  return result;
end;
$$;

-- Account deletion: the student leaves every room, and everything about them here is removed.
create or replace function public.qr_delete_user(p_user text) returns integer language plpgsql as $$
declare
  n integer;
begin
  perform public.qr_leave_others(p_user, null);
  delete from public.quiz_room_answers where user_id = p_user;
  delete from public.quiz_room_results where user_id = p_user;
  delete from public.quiz_room_rewards where user_id = p_user;
  delete from public.quiz_room_achievements where user_id = p_user;
  delete from public.quiz_room_chat where user_id = p_user;
  delete from public.quiz_room_invitations where from_user = p_user or to_user = p_user;
  delete from public.quiz_room_blocks where blocker = p_user or blocked = p_user;
  delete from public.quiz_room_reports where reporter = p_user;
  delete from public.quiz_room_hooks where user_id = p_user;
  delete from public.quiz_room_players where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
declare
  fn record;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.quiz_rooms, public.quiz_room_sessions, public.quiz_room_players, public.quiz_room_questions,
      public.quiz_room_answers, public.quiz_room_results, public.quiz_room_achievements, public.quiz_room_rewards,
      public.quiz_room_invitations, public.quiz_room_reports, public.quiz_room_blocks, public.quiz_room_chat,
      public.quiz_room_events, public.quiz_room_hooks from anon, authenticated;
    for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname like 'qr\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end loop;
  end if;
end;
$$;

/* ================================================================== 0017_exam_attempts.sql */

-- BoshPlus Exam Centre: exam papers, attempts and answers, marked here rather than on the phone.
--
-- Run this once in the Supabase SQL editor, after the earlier migrations. It can be run again safely. It adds new tables
-- only and changes nothing that exists.
--
-- WHAT IS STORED
--   exam_papers      one paper as it was when first sat: never changed afterwards. Sitting a paper whose questions have
--                    changed needs a new paper (`ex_start` refuses a known paper whose content differs).
--   exam_questions   that paper's questions, with the right answer and the explanation.
--   exam_attempts    one sitting of one paper by one student, in Learning mode (an answer is checked as it is given) or
--                    Exam mode (timed, nothing is shown until the end).
--   exam_answers     the latest answer and flag for each question of an attempt.
--
-- HOW IT STAYS RELIABLE ON A BAD CONNECTION
--   The phone keeps every answer itself first and sends them in batches. Each answer carries a sequence number that only
--   goes up, so a late or repeated batch never overwrites a newer answer. Starting is idempotent (the phone names the
--   attempt with its own id), and so is handing in: a second submit returns the result already stored.
--
-- HOW TIME IS KEPT
--   An Exam-mode attempt has a deadline set from the database clock when it starts. Answers that arrive later than the
--   deadline plus a short grace (for a phone that was offline at the end) are not saved, and an attempt whose deadline
--   and grace have passed is handed in with what was saved, the next time anything asks about it.
--
-- Only our own server (src/app/api/exams+api.ts, with the Supabase secret key) calls these functions. It checks the
-- caller's Clerk token and passes their own id as p_user. The anonymous and signed-in roles are locked out at the bottom.
--
-- The marking rules are mirrored in src/exams/rules.ts (the provisional result shown offline): change both together.

/* ------------------------------------------------------------------ tables */

create table if not exists public.exam_papers (
  id             uuid primary key default gen_random_uuid(),
  -- Whose paper this is: the student it was written for (an AI paper). Shared papers (typed past papers) come later.
  owner_id       text not null check (length(owner_id) between 1 and 128),
  -- The phone's own name for the paper (for an AI paper, the id it was saved under).
  ref            text not null check (ref ~ '^[A-Za-z0-9._:-]{1,120}$'),
  source         text not null check (source in ('ai', 'typed', 'official')),
  academic_path  text not null check (academic_path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  subject_id     text check (subject_id is null or subject_id ~ '^[a-z0-9-]{1,80}$'),
  subject        text not null check (char_length(subject) between 1 and 120),
  label          text not null check (char_length(label) between 1 and 120),
  duration_min   integer not null check (duration_min between 1 and 600),
  question_count integer not null check (question_count between 1 and 100),
  -- md5 of the questions as stored: the same ref with different content is refused.
  content_hash   text not null,
  created_at     timestamptz not null default now(),
  unique (owner_id, ref)
);

create table if not exists public.exam_questions (
  paper_id     uuid not null references public.exam_papers(id) on delete cascade,
  idx          integer not null check (idx between 0 and 99),
  ref          text not null check (char_length(ref) between 1 and 120),
  prompt       text not null check (char_length(prompt) between 1 and 4000),
  options      jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct      integer not null check (correct between 0 and 5),
  explanation  text not null default '' check (char_length(explanation) <= 6000),
  topic        text check (topic is null or char_length(topic) between 1 and 120),
  marks        integer not null default 1 check (marks between 1 and 20),
  primary key (paper_id, idx)
);

create table if not exists public.exam_attempts (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null check (length(user_id) between 1 and 128),
  paper_id      uuid not null references public.exam_papers(id) on delete cascade,
  -- The phone's id for this attempt: starting twice with the same one returns the same attempt.
  client_id     text not null check (client_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  mode          text not null check (mode in ('learning', 'exam')),
  status        text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  started_at    timestamptz not null default now(),
  -- Exam mode only.
  deadline_at   timestamptz,
  submitted_at  timestamptz,
  -- 'student' (handed in) or 'time' (the deadline passed).
  submitted_by  text check (submitted_by is null or submitted_by in ('student', 'time')),
  score         integer,
  max_score     integer,
  result        jsonb,
  unique (user_id, client_id)
);
create index if not exists exam_attempts_user_idx on public.exam_attempts (user_id, submitted_at desc);

create table if not exists public.exam_answers (
  attempt_id  uuid not null references public.exam_attempts(id) on delete cascade,
  idx         integer not null check (idx between 0 and 99),
  choice      integer check (choice is null or choice between 0 and 5),
  flagged     boolean not null default false,
  seq         bigint not null check (seq >= 0),
  updated_at  timestamptz not null default now(),
  primary key (attempt_id, idx)
);

alter table public.exam_papers enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;

/* ------------------------------------------------------------------ helpers */

-- Answers that come in after the deadline still count for this long (a phone that lost its connection at the end).
create or replace function public.ex_grace() returns interval language sql immutable as $$ select interval '2 minutes' $$;

create or replace function public.ex_err(p_code text) returns jsonb language sql immutable as $$ select jsonb_build_object('error', p_code) $$;

-- Saves a batch of answers [{idx, choice, flagged, seq}], keeping only those newer than what is stored. Returns how many.
create or replace function public.ex_put_answers(p_attempt uuid, p_count integer, p_answers jsonb) returns integer language plpgsql as $$
declare
  a jsonb;
  n integer := 0;
  v_idx integer;
  v_choice integer;
  v_seq bigint;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    return 0;
  end if;
  for a in select * from jsonb_array_elements(p_answers) limit 200 loop
    if jsonb_typeof(a->'idx') <> 'number' or jsonb_typeof(a->'seq') <> 'number' then
      continue;
    end if;
    v_idx := (a->>'idx')::integer;
    v_seq := (a->>'seq')::bigint;
    v_choice := case when jsonb_typeof(a->'choice') = 'number' then (a->>'choice')::integer else null end;
    if v_idx < 0 or v_idx >= p_count or v_seq < 0 or (v_choice is not null and (v_choice < 0 or v_choice > 5)) then
      continue;
    end if;
    insert into public.exam_answers (attempt_id, idx, choice, flagged, seq)
    values (p_attempt, v_idx, v_choice, coalesce((a->>'flagged')::boolean, false), v_seq)
    on conflict (attempt_id, idx) do update
      set choice = excluded.choice, flagged = excluded.flagged, seq = excluded.seq, updated_at = now()
      where public.exam_answers.seq < excluded.seq;
    if found then
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- Marks an attempt from its saved answers and stores the result. The attempt row must be locked by the caller.
create or replace function public.ex_mark(p_attempt uuid, p_by text) returns void language plpgsql as $$
declare
  v_paper uuid;
  v_result jsonb;
  v_score integer;
  v_max integer;
begin
  select paper_id into v_paper from public.exam_attempts where id = p_attempt;
  with per as (
    select q.idx, q.correct, q.marks, q.topic, a.choice,
           (a.choice is not null and a.choice = q.correct) as is_right
      from public.exam_questions q
      left join public.exam_answers a on a.attempt_id = p_attempt and a.idx = q.idx
     where q.paper_id = v_paper
  )
  select coalesce(sum(case when is_right then marks else 0 end), 0)::integer,
         coalesce(sum(marks), 0)::integer,
         jsonb_build_object(
           'right', count(*) filter (where is_right),
           'wrong', count(*) filter (where choice is not null and not is_right),
           'blank', count(*) filter (where choice is null),
           'answers', coalesce(jsonb_agg(jsonb_build_object('idx', idx, 'choice', choice, 'correct', correct, 'right', is_right) order by idx), '[]'::jsonb),
           'topics', coalesce((
             select jsonb_agg(jsonb_build_object('topic', t.topic, 'right', t.r, 'total', t.n) order by t.topic)
               from (select topic, count(*) filter (where is_right) as r, count(*) as n from per where topic is not null group by topic) t
           ), '[]'::jsonb)
         )
    into v_score, v_max, v_result
    from per;

  update public.exam_attempts
     set status = 'submitted', submitted_at = now(), submitted_by = p_by, score = v_score, max_score = v_max,
         result = v_result || jsonb_build_object('score', v_score, 'max', v_max)
   where id = p_attempt;
end;
$$;

-- Hands in an Exam-mode attempt whose deadline and grace have passed. The attempt row must be locked by the caller.
create or replace function public.ex_expire(p_attempt uuid) returns void language plpgsql as $$
begin
  if exists (select 1 from public.exam_attempts where id = p_attempt and status = 'in_progress' and deadline_at is not null and deadline_at + public.ex_grace() < now()) then
    perform public.ex_mark(p_attempt, 'time');
  end if;
end;
$$;

-- What the phone gets back about an attempt. The right answers only once it is handed in.
create or replace function public.ex_snapshot(p_attempt uuid) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', a.id, 'clientId', a.client_id, 'paperRef', p.ref, 'mode', a.mode, 'status', a.status,
    'startedAt', a.started_at, 'deadlineAt', a.deadline_at, 'submittedAt', a.submitted_at, 'submittedBy', a.submitted_by,
    'serverNow', now(), 'count', p.question_count,
    'answers', coalesce((select jsonb_agg(jsonb_build_object('idx', x.idx, 'choice', x.choice, 'flagged', x.flagged, 'seq', x.seq) order by x.idx)
                           from public.exam_answers x where x.attempt_id = a.id), '[]'::jsonb),
    'result', case when a.status = 'submitted' then a.result else null end
  )
  from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
  where a.id = p_attempt;
$$;

/* ------------------------------------------------------------------ calls */

-- Starts (or, with the same client id, returns) an attempt at a paper. The paper is stored the first time it is sat, and
-- must be the same every time after that. p_paper: {ref, source, path, subjectId, subject, label, durationMin}.
-- p_questions: [{ref, prompt, options, correct, explanation, topic?, marks?}]. p_minutes: Exam mode's time (null for
-- Learning mode).
create or replace function public.ex_start(p_user text, p_paper jsonb, p_questions jsonb, p_mode text, p_client text, p_minutes integer)
returns jsonb language plpgsql as $$
declare
  v_paper uuid;
  v_hash text;
  v_existing text;
  v_count integer;
  v_attempt uuid;
  q jsonb;
  i integer := 0;
begin
  if p_mode not in ('learning', 'exam') or p_client is null or p_client !~ '^[A-Za-z0-9_-]{8,64}$' then
    return public.ex_err('bad_request');
  end if;
  if p_mode = 'exam' and (p_minutes is null or p_minutes < 1 or p_minutes > 600) then
    return public.ex_err('bad_request');
  end if;

  -- The same attempt again (a retry after a lost reply).
  select id into v_attempt from public.exam_attempts where user_id = p_user and client_id = p_client;
  if v_attempt is not null then
    perform 1 from public.exam_attempts where id = v_attempt for update;
    perform public.ex_expire(v_attempt);
    return public.ex_snapshot(v_attempt);
  end if;

  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then
    return public.ex_err('bad_request');
  end if;
  v_count := jsonb_array_length(p_questions);
  if v_count < 1 or v_count > 100 then
    return public.ex_err('bad_request');
  end if;
  for q in select * from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q->'options') <> 'array' or jsonb_array_length(q->'options') not between 2 and 6
       or jsonb_typeof(q->'correct') <> 'number' or (q->>'correct')::integer < 0 or (q->>'correct')::integer >= jsonb_array_length(q->'options')
       or coalesce(q->>'prompt', '') = '' or coalesce(q->>'ref', '') = '' then
      return public.ex_err('bad_request');
    end if;
  end loop;
  v_hash := md5(p_questions::text);

  select id, content_hash into v_paper, v_existing from public.exam_papers where owner_id = p_user and ref = p_paper->>'ref';
  if v_paper is not null and v_existing <> v_hash then
    return public.ex_err('paper_changed');
  end if;
  if v_paper is null then
    begin
      insert into public.exam_papers (owner_id, ref, source, academic_path, subject_id, subject, label, duration_min, question_count, content_hash)
      values (p_user, p_paper->>'ref', coalesce(p_paper->>'source', 'ai'), p_paper->>'path', nullif(p_paper->>'subjectId', ''),
              left(coalesce(nullif(p_paper->>'subject', ''), 'Paper'), 120), left(coalesce(nullif(p_paper->>'label', ''), 'Paper'), 120),
              greatest(1, least(600, coalesce((p_paper->>'durationMin')::integer, v_count * 2))), v_count, v_hash)
      returning id into v_paper;
    exception
      when check_violation or not_null_violation or invalid_text_representation then
        return public.ex_err('bad_request');
      when unique_violation then
        -- Two starts of the same new paper at once: the other one stored it.
        select id, content_hash into v_paper, v_existing from public.exam_papers where owner_id = p_user and ref = p_paper->>'ref';
        if v_existing <> v_hash then
          return public.ex_err('paper_changed');
        end if;
    end;
    if not exists (select 1 from public.exam_questions where paper_id = v_paper) then
      for q in select * from jsonb_array_elements(p_questions) loop
        insert into public.exam_questions (paper_id, idx, ref, prompt, options, correct, explanation, topic, marks)
        values (v_paper, i, left(q->>'ref', 120), left(q->>'prompt', 4000), q->'options', (q->>'correct')::integer,
                left(coalesce(q->>'explanation', ''), 6000), nullif(left(coalesce(q->>'topic', ''), 120), ''),
                greatest(1, least(20, coalesce((q->>'marks')::integer, 1))));
        i := i + 1;
      end loop;
    end if;
  end if;

  begin
    insert into public.exam_attempts (user_id, paper_id, client_id, mode, deadline_at)
    values (p_user, v_paper, p_client, p_mode, case when p_mode = 'exam' then now() + make_interval(mins => p_minutes) else null end)
    returning id into v_attempt;
  exception when unique_violation then
    select id into v_attempt from public.exam_attempts where user_id = p_user and client_id = p_client;
  end;
  return public.ex_snapshot(v_attempt);
end;
$$;

-- Saves a batch of answers. Refused once the attempt is handed in, and after the deadline and its grace.
create or replace function public.ex_save(p_user text, p_attempt uuid, p_answers jsonb) returns jsonb language plpgsql as $$
declare
  v public.exam_attempts;
  v_count integer;
  n integer;
begin
  select * into v from public.exam_attempts where id = p_attempt and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  perform public.ex_expire(p_attempt);
  select * into v from public.exam_attempts where id = p_attempt;
  if v.status = 'submitted' then
    return public.ex_snapshot(p_attempt) || jsonb_build_object('saved', 0, 'closed', true);
  end if;
  select question_count into v_count from public.exam_papers where id = v.paper_id;
  n := public.ex_put_answers(p_attempt, v_count, p_answers);
  return public.ex_snapshot(p_attempt) || jsonb_build_object('saved', n);
end;
$$;

-- Hands an attempt in with a last batch of answers and marks it. Handing in again returns the stored result.
create or replace function public.ex_submit(p_user text, p_attempt uuid, p_answers jsonb) returns jsonb language plpgsql as $$
declare
  v public.exam_attempts;
  v_count integer;
begin
  select * into v from public.exam_attempts where id = p_attempt and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  perform public.ex_expire(p_attempt);
  select * into v from public.exam_attempts where id = p_attempt;
  if v.status = 'in_progress' then
    select question_count into v_count from public.exam_papers where id = v.paper_id;
    perform public.ex_put_answers(p_attempt, v_count, p_answers);
    perform public.ex_mark(p_attempt, 'student');
  end if;
  return public.ex_snapshot(p_attempt);
end;
$$;

-- One attempt as it stands (handing it in first if its time ran out).
create or replace function public.ex_attempt(p_user text, p_attempt uuid) returns jsonb language plpgsql as $$
begin
  perform 1 from public.exam_attempts where id = p_attempt and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  perform public.ex_expire(p_attempt);
  return public.ex_snapshot(p_attempt);
end;
$$;

-- The student's handed-in attempts, newest first.
create or replace function public.ex_history(p_user text, p_limit integer) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(row_to_json(h)::jsonb order by h."submittedAt" desc), '[]'::jsonb)
    from (
      select a.id, a.client_id as "clientId", p.ref as "paperRef", p.subject, p.label, p.academic_path as path, a.mode,
             a.score, a.max_score as "maxScore", a.submitted_at as "submittedAt", a.submitted_by as "submittedBy"
        from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
       where a.user_id = p_user and a.status = 'submitted'
       order by a.submitted_at desc
       limit greatest(1, least(coalesce(p_limit, 50), 200))
    ) h;
$$;

-- Account deletion: the student's papers, attempts and answers.
create or replace function public.ex_delete_user(p_user text) returns integer language plpgsql as $$
declare
  n integer;
begin
  delete from public.exam_attempts where user_id = p_user;
  get diagnostics n = row_count;
  delete from public.exam_papers where owner_id = p_user;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
declare
  fn record;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.exam_papers, public.exam_questions, public.exam_attempts, public.exam_answers from anon, authenticated;
    for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname like 'ex\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end loop;
  end if;
end;
$$;

/* ================================================================== 0018_exam_writer.sql */

-- BoshPlus Exam Centre: Professor Ollie writes exam papers on the server.
--
-- Run this once in the Supabase SQL editor, after 0017_exam_attempts.sql. It can be run again safely.
--
-- HOW A PAPER IS WRITTEN
--   The student asks for a paper (subject, full mock or chosen topics, number of questions, time). Our server makes a
--   blueprint from the syllabus: the paper is split into batches of a few questions, each batch on one syllabus topic.
--   Then the phone asks the server to write the next batch, again and again, until all are written:
--
--       ex_job_create  ->  (ex_job_claim -> the AI writes and double-checks the batch -> ex_job_put_batch) x N  ->  ex_job_finish
--
--   Every step is safe to repeat. A batch is claimed for a while before it is written, so two calls never pay for the
--   same batch twice, and a claim that was never finished (the phone went away) runs out and is taken again. A batch
--   stored once is never replaced. The phone can leave and come back: the job waits where it stopped.
--
--   When every batch is in, ex_job_finish puts the questions together (topics mixed, not one after another) into an
--   exam_papers row (0017) that never changes afterwards, with the topic of every question, and the job is ready.
--   Too few good questions (the checks threw too many out) and the job fails instead of making a thin paper.
--
-- WHAT IS RECORDED ABOUT THE AI
--   The model and provider, the prompt version, how many questions each check threw out and how many were written again
--   to replace them. No personal data is sent to the AI: only the subject, the topic and the syllabus text.
--
-- Only our own server (src/app/api/exams+api.ts, with the Supabase secret key) calls these functions.

do $$
begin
  if to_regclass('public.exam_papers') is null then
    raise exception 'Run 0017_exam_attempts.sql first. The migrations go in order.';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

alter table public.exam_papers add column if not exists free boolean not null default true;
alter table public.exam_papers add column if not exists kind text check (kind is null or kind in ('mock', 'topics'));
alter table public.exam_papers add column if not exists language text check (language is null or language in ('en', 'fr'));

create table if not exists public.exam_jobs (
  id              uuid primary key default gen_random_uuid(),
  user_id         text not null check (length(user_id) between 1 and 128),
  client_id       text not null check (client_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  status          text not null default 'writing' check (status in ('writing', 'ready', 'failed', 'cancelled')),
  academic_path   text not null check (academic_path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  subject_id      text not null check (subject_id ~ '^[a-z0-9-]{1,80}$'),
  subject         text not null check (char_length(subject) between 1 and 120),
  kind            text not null check (kind in ('mock', 'topics')),
  language        text not null check (language in ('en', 'fr')),
  question_count  integer not null check (question_count between 5 and 60),
  duration_min    integer not null check (duration_min between 1 and 600),
  -- [{topic, hint, count}] one entry per batch, in order.
  blueprint       jsonb not null check (jsonb_typeof(blueprint) = 'array' and jsonb_array_length(blueprint) between 1 and 12),
  free            boolean not null default false,
  -- Batches being written now, and until when each claim holds: {"0": "2026-11-04T09:02:00Z", ...}.
  claims          jsonb not null default '{}'::jsonb,
  dropped         integer not null default 0,
  replaced        integer not null default 0,
  -- {provider, model, prompt}: what wrote the questions.
  model           jsonb,
  error           text check (error is null or error in ('too_few', 'cancelled', 'failed')),
  paper_id        uuid references public.exam_papers(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, client_id)
);
create index if not exists exam_jobs_user_idx on public.exam_jobs (user_id, created_at desc);

create table if not exists public.exam_job_questions (
  job_id       uuid not null references public.exam_jobs(id) on delete cascade,
  batch        integer not null check (batch between 0 and 11),
  n            integer not null check (n between 0 and 19),
  prompt       text not null check (char_length(prompt) between 1 and 4000),
  options      jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct      integer not null check (correct between 0 and 5),
  explanation  text not null default '' check (char_length(explanation) <= 6000),
  hint         text check (hint is null or char_length(hint) <= 400),
  topic        text not null check (char_length(topic) between 1 and 120),
  verified     boolean not null default true,
  primary key (job_id, batch, n)
);

alter table public.exam_jobs enable row level security;
alter table public.exam_job_questions enable row level security;

-- exam_questions gains the hint shown in Learning mode.
alter table public.exam_questions add column if not exists hint text check (hint is null or char_length(hint) <= 400);

/* ------------------------------------------------------------------ helpers */

-- A claim on a batch lasts this long: longer than writing and checking one batch takes.
create or replace function public.ex_claim_ttl() returns interval language sql immutable as $$ select interval '2 minutes' $$;

-- A paper needs at least this share of the questions asked for, or the job fails.
create or replace function public.ex_min_share() returns numeric language sql immutable as $$ select 0.7::numeric $$;

create or replace function public.ex_job_snapshot(p_job uuid) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', j.id, 'clientId', j.client_id, 'status', j.status, 'path', j.academic_path, 'subjectId', j.subject_id, 'subject', j.subject,
    'kind', j.kind, 'language', j.language, 'questionCount', j.question_count, 'durationMin', j.duration_min, 'free', j.free,
    'topics', coalesce((select jsonb_agg(b->>'topic' order by ord) from jsonb_array_elements(j.blueprint) with ordinality as x(b, ord)), '[]'::jsonb),
    'batches', jsonb_array_length(j.blueprint),
    'done', (select count(distinct q.batch) from public.exam_job_questions q where q.job_id = j.id),
    'written', (select count(*) from public.exam_job_questions q where q.job_id = j.id),
    'dropped', j.dropped, 'replaced', j.replaced, 'error', j.error,
    'paperRef', case when j.paper_id is not null then (select p.ref from public.exam_papers p where p.id = j.paper_id) else null end,
    'createdAt', j.created_at
  )
  from public.exam_jobs j where j.id = p_job;
$$;

/* ------------------------------------------------------------------ calls */

-- Starts writing a paper (or, with the same client id, returns the job already started). p_job: {path, subjectId,
-- subject, kind, language, questionCount, durationMin, blueprint, free, model}. p_daily: how many papers one student may
-- ask for in 24 hours.
create or replace function public.ex_job_create(p_user text, p_job jsonb, p_client text, p_daily integer) returns jsonb language plpgsql as $$
declare
  v_id uuid;
begin
  if p_client is null or p_client !~ '^[A-Za-z0-9_-]{8,64}$' then
    return public.ex_err('bad_request');
  end if;
  select id into v_id from public.exam_jobs where user_id = p_user and client_id = p_client;
  if v_id is not null then
    return public.ex_job_snapshot(v_id);
  end if;
  if (select count(*) from public.exam_jobs where user_id = p_user and created_at > now() - interval '24 hours' and status <> 'cancelled') >= greatest(1, coalesce(p_daily, 6)) then
    return public.ex_err('quota');
  end if;
  begin
    insert into public.exam_jobs (user_id, client_id, academic_path, subject_id, subject, kind, language, question_count, duration_min, blueprint, free, model)
    values (p_user, p_client, p_job->>'path', p_job->>'subjectId', left(coalesce(p_job->>'subject', ''), 120), p_job->>'kind', coalesce(p_job->>'language', 'en'),
            (p_job->>'questionCount')::integer, (p_job->>'durationMin')::integer, p_job->'blueprint', coalesce((p_job->>'free')::boolean, false), p_job->'model')
    returning id into v_id;
  exception
    when check_violation or not_null_violation or invalid_text_representation then
      return public.ex_err('bad_request');
    when unique_violation then
      select id into v_id from public.exam_jobs where user_id = p_user and client_id = p_client;
  end;
  return public.ex_job_snapshot(v_id);
end;
$$;

-- The next batch to write, claimed for this caller: {batch, topic, hint, count} or {batch: null} when every batch is in or
-- being written by another call.
create or replace function public.ex_job_claim(p_user text, p_job uuid) returns jsonb language plpgsql as $$
declare
  j public.exam_jobs;
  v_next integer;
  b jsonb;
begin
  select * into j from public.exam_jobs where id = p_job and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  if j.status <> 'writing' then
    return public.ex_job_snapshot(p_job) || jsonb_build_object('batch', null);
  end if;
  select min(g) into v_next
    from generate_series(0, jsonb_array_length(j.blueprint) - 1) g
   where not exists (select 1 from public.exam_job_questions q where q.job_id = p_job and q.batch = g)
     and coalesce((j.claims->>g::text)::timestamptz, '-infinity'::timestamptz) <= now();
  if v_next is null then
    return public.ex_job_snapshot(p_job) || jsonb_build_object('batch', null);
  end if;
  update public.exam_jobs set claims = claims || jsonb_build_object(v_next::text, now() + public.ex_claim_ttl()), updated_at = now() where id = p_job;
  b := j.blueprint->v_next;
  return public.ex_job_snapshot(p_job) || jsonb_build_object('batch', v_next, 'topic', b->>'topic', 'hint', b->>'hint', 'count', (b->>'count')::integer);
end;
$$;

-- Stores a written batch [{prompt, options, correct, explanation, hint?, verified}] (once: a batch already stored is left
-- as it is). p_dropped: questions the checks threw out; p_replaced: questions written again to make up for them.
create or replace function public.ex_job_put_batch(p_user text, p_job uuid, p_batch integer, p_questions jsonb, p_dropped integer, p_replaced integer, p_model jsonb)
returns jsonb language plpgsql as $$
declare
  j public.exam_jobs;
  q jsonb;
  i integer := 0;
begin
  select * into j from public.exam_jobs where id = p_job and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  if j.status <> 'writing' or p_batch < 0 or p_batch >= jsonb_array_length(j.blueprint) then
    return public.ex_job_snapshot(p_job);
  end if;
  if exists (select 1 from public.exam_job_questions where job_id = p_job and batch = p_batch) then
    return public.ex_job_snapshot(p_job);
  end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) = 0 then
    -- Nothing usable came back: release the claim so the batch is tried again.
    update public.exam_jobs set claims = claims - p_batch::text, updated_at = now() where id = p_job;
    return public.ex_job_snapshot(p_job);
  end if;
  for q in select * from jsonb_array_elements(p_questions) limit 20 loop
    begin
      insert into public.exam_job_questions (job_id, batch, n, prompt, options, correct, explanation, hint, topic, verified)
      values (p_job, p_batch, i, left(q->>'prompt', 4000), q->'options', (q->>'correct')::integer, left(coalesce(q->>'explanation', ''), 6000),
              nullif(left(coalesce(q->>'hint', ''), 400), ''), left(j.blueprint->p_batch->>'topic', 120), coalesce((q->>'verified')::boolean, true));
      i := i + 1;
    exception when check_violation or not_null_violation or invalid_text_representation then
      -- A malformed question is skipped, not stored.
      null;
    end;
  end loop;
  update public.exam_jobs
     set claims = claims - p_batch::text, dropped = dropped + greatest(0, coalesce(p_dropped, 0)),
         replaced = replaced + greatest(0, coalesce(p_replaced, 0)), model = coalesce(p_model, model), updated_at = now()
   where id = p_job;
  return public.ex_job_snapshot(p_job);
end;
$$;

-- When every batch is in: makes the paper (topics mixed: one question from each batch in turn) and marks the job ready,
-- or failed when too few questions survived. Safe to call again.
create or replace function public.ex_job_finish(p_user text, p_job uuid) returns jsonb language plpgsql as $$
declare
  j public.exam_jobs;
  v_batches integer;
  v_done integer;
  v_written integer;
  v_paper uuid;
  v_ref text;
  v_questions jsonb;
  v_label text;
  v_number integer;
begin
  select * into j from public.exam_jobs where id = p_job and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  if j.status <> 'writing' then
    return public.ex_job_snapshot(p_job);
  end if;
  v_batches := jsonb_array_length(j.blueprint);
  select count(distinct batch), count(*) into v_done, v_written from public.exam_job_questions where job_id = p_job;
  if v_done < v_batches then
    return public.ex_job_snapshot(p_job);
  end if;
  if v_written < ceil(j.question_count * public.ex_min_share()) then
    update public.exam_jobs set status = 'failed', error = 'too_few', updated_at = now() where id = p_job;
    return public.ex_job_snapshot(p_job);
  end if;

  select jsonb_agg(jsonb_build_object('ref', 'q' || x.batch || '-' || x.n, 'prompt', x.prompt, 'options', x.options, 'correct', x.correct,
                                      'explanation', x.explanation, 'hint', x.hint, 'topic', x.topic) order by x.n, x.batch)
    into v_questions
    from (select * from public.exam_job_questions where job_id = p_job order by n, batch limit j.question_count) x;

  v_ref := 'job-' || replace(p_job::text, '-', '');
  select count(*) + 1 into v_number from public.exam_papers where owner_id = p_user and subject_id = j.subject_id and kind = j.kind;
  v_label := case when j.kind = 'mock' then case when j.language = 'fr' then 'Examen blanc ' else 'Mock exam ' end
                  else case when j.language = 'fr' then 'Sujet par thème ' else 'Topic paper ' end end || v_number;

  insert into public.exam_papers (owner_id, ref, source, academic_path, subject_id, subject, label, duration_min, question_count, content_hash, free, kind, language)
  values (p_user, v_ref, 'ai', j.academic_path, j.subject_id, j.subject, v_label, j.duration_min, jsonb_array_length(v_questions), md5(v_questions::text), j.free, j.kind, j.language)
  on conflict (owner_id, ref) do nothing
  returning id into v_paper;
  if v_paper is null then
    select id into v_paper from public.exam_papers where owner_id = p_user and ref = v_ref;
  else
    insert into public.exam_questions (paper_id, idx, ref, prompt, options, correct, explanation, topic, hint)
    select v_paper, (o.ord - 1)::integer, o.q->>'ref', o.q->>'prompt', o.q->'options', (o.q->>'correct')::integer, o.q->>'explanation', o.q->>'topic', o.q->>'hint'
      from jsonb_array_elements(v_questions) with ordinality as o(q, ord);
  end if;

  update public.exam_jobs set status = 'ready', paper_id = v_paper, claims = '{}'::jsonb, updated_at = now() where id = p_job;
  return public.ex_job_snapshot(p_job);
end;
$$;

create or replace function public.ex_job(p_user text, p_job uuid) returns jsonb language plpgsql stable as $$
begin
  if not exists (select 1 from public.exam_jobs where id = p_job and user_id = p_user) then
    return public.ex_err('not_found');
  end if;
  return public.ex_job_snapshot(p_job);
end;
$$;

create or replace function public.ex_job_cancel(p_user text, p_job uuid) returns jsonb language plpgsql as $$
begin
  update public.exam_jobs set status = 'cancelled', error = 'cancelled', claims = '{}'::jsonb, updated_at = now()
   where id = p_job and user_id = p_user and status = 'writing';
  if not exists (select 1 from public.exam_jobs where id = p_job and user_id = p_user) then
    return public.ex_err('not_found');
  end if;
  return public.ex_job_snapshot(p_job);
end;
$$;

-- How many papers a student without Premium has already had written for a subject (the first one is free).
create or replace function public.ex_papers_for(p_user text, p_subject text) returns integer language sql stable as $$
  select count(*)::integer from public.exam_jobs where user_id = p_user and subject_id = p_subject and status in ('writing', 'ready');
$$;

-- One of the student's own server-written papers, whole: the phone keeps it to sit it offline.
create or replace function public.ex_paper(p_user text, p_ref text) returns jsonb language sql stable as $$
  select coalesce((
    select jsonb_build_object(
      'ref', p.ref, 'path', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject, 'label', p.label, 'durationMin', p.duration_min,
      'free', p.free, 'kind', p.kind, 'language', p.language, 'createdAt', p.created_at,
      'questions', coalesce((select jsonb_agg(jsonb_build_object('ref', q.ref, 'prompt', q.prompt, 'options', q.options, 'correct', q.correct,
                                                                 'explanation', q.explanation, 'hint', q.hint, 'topic', q.topic) order by q.idx)
                               from public.exam_questions q where q.paper_id = p.id), '[]'::jsonb)
    )
    from public.exam_papers p where p.owner_id = p_user and p.ref = p_ref
  ), public.ex_err('not_found'));
$$;

-- Starting an attempt at a paper the server wrote: the questions are already stored, so the phone sends none.
create or replace function public.ex_start_stored(p_user text, p_ref text, p_mode text, p_client text, p_minutes integer) returns jsonb language plpgsql as $$
declare
  v_attempt uuid;
  v_paper uuid;
begin
  if p_mode not in ('learning', 'exam') or p_client is null or p_client !~ '^[A-Za-z0-9_-]{8,64}$' or (p_mode = 'exam' and (p_minutes is null or p_minutes < 1 or p_minutes > 600)) then
    return public.ex_err('bad_request');
  end if;
  select id into v_attempt from public.exam_attempts where user_id = p_user and client_id = p_client;
  if v_attempt is not null then
    perform 1 from public.exam_attempts where id = v_attempt for update;
    perform public.ex_expire(v_attempt);
    return public.ex_snapshot(v_attempt);
  end if;
  select id into v_paper from public.exam_papers where owner_id = p_user and ref = p_ref;
  if v_paper is null then
    return public.ex_err('not_found');
  end if;
  begin
    insert into public.exam_attempts (user_id, paper_id, client_id, mode, deadline_at)
    values (p_user, v_paper, p_client, p_mode, case when p_mode = 'exam' then now() + make_interval(mins => p_minutes) else null end)
    returning id into v_attempt;
  exception when unique_violation then
    select id into v_attempt from public.exam_attempts where user_id = p_user and client_id = p_client;
  end;
  return public.ex_snapshot(v_attempt);
end;
$$;

-- Account deletion now also removes the student's writing jobs.
create or replace function public.ex_delete_user(p_user text) returns integer language plpgsql as $$
declare
  n integer;
begin
  delete from public.exam_attempts where user_id = p_user;
  get diagnostics n = row_count;
  delete from public.exam_jobs where user_id = p_user;
  delete from public.exam_papers where owner_id = p_user;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
declare
  fn record;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.exam_jobs, public.exam_job_questions from anon, authenticated;
    for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname like 'ex\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end loop;
  end if;
end;
$$;

/* ================================================================== 0019_paper_reports.sql */

-- BoshPlus Exam Centre: "Report a problem" with a paper or a question.
--
-- Run this once in the Supabase SQL editor, after the earlier migrations. It can be run again safely. New table only.
--
-- A student can report an official past paper (missing pages, wrong details, should not be shared, will not open), a
-- typed past paper, or a question Ollie wrote (the answer looks wrong). The owner reads open reports on the app's
-- Moderation page and marks them done. A student sends one report per paper and reason (a second is a no-op), and at
-- most 20 a day. The note is the student's own words, kept short; nothing else about them is stored.
--
-- Only our own server (src/app/api/exams+api.ts, with the Supabase secret key) calls these functions; reading and resolving
-- reports is limited to the owner (ADMIN_USER_IDS) there.

create table if not exists public.paper_reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null check (length(user_id) between 1 and 128),
  source      text not null check (source in ('official', 'typed', 'ai')),
  -- The paper's id in its source; for a question, "<paper>#<question>".
  ref         text not null check (ref ~ '^[A-Za-z0-9._:#-]{1,200}$'),
  -- What the student saw, to read the report without looking the paper up.
  title       text not null default '' check (char_length(title) <= 200),
  reason      text not null check (reason in ('missing_pages', 'wrong_details', 'rights', 'broken_file', 'wrong_answer', 'unclear', 'other')),
  note        text not null default '' check (char_length(note) <= 500),
  status      text not null default 'open' check (status in ('open', 'resolved')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (user_id, source, ref, reason)
);
create index if not exists paper_reports_open_idx on public.paper_reports (status, created_at desc);

alter table public.paper_reports enable row level security;

create or replace function public.pr_report(p_user text, p_source text, p_ref text, p_reason text, p_note text, p_title text) returns jsonb language plpgsql as $$
begin
  if exists (select 1 from public.paper_reports where user_id = p_user and source = p_source and ref = p_ref and reason = p_reason) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  if (select count(*) from public.paper_reports where user_id = p_user and created_at > now() - interval '24 hours') >= 20 then
    return jsonb_build_object('error', 'slow_down');
  end if;
  begin
    insert into public.paper_reports (user_id, source, ref, reason, note, title)
    values (p_user, p_source, p_ref, p_reason, left(coalesce(p_note, ''), 500), left(coalesce(p_title, ''), 200));
  exception
    when check_violation or not_null_violation then
      return jsonb_build_object('error', 'bad_request');
    when unique_violation then
      return jsonb_build_object('ok', true, 'already', true);
  end;
  return jsonb_build_object('ok', true, 'already', false);
end;
$$;

-- Open reports for the owner, grouped by paper and reason (how many students said the same), newest first.
create or replace function public.pr_reports_open(p_limit integer) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(row_to_json(r)::jsonb order by r."lastAt" desc), '[]'::jsonb)
    from (
      select min(id::text) as id, source, ref, max(title) as title, reason, count(*)::integer as students,
             max(created_at) as "lastAt",
             (array_agg(note order by created_at desc) filter (where note <> ''))[1:3] as notes
        from public.paper_reports
       where status = 'open'
       group by source, ref, reason
       order by max(created_at) desc
       limit greatest(1, least(coalesce(p_limit, 100), 300))
    ) r;
$$;

-- Marks every open report of one paper and reason as done.
create or replace function public.pr_resolve(p_source text, p_ref text, p_reason text) returns integer language plpgsql as $$
declare
  n integer;
begin
  update public.paper_reports set status = 'resolved', resolved_at = now()
   where source = p_source and ref = p_ref and reason = p_reason and status = 'open';
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.pr_delete_user(p_user text) returns integer language plpgsql as $$
declare
  n integer;
begin
  delete from public.paper_reports where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

do $$
declare
  fn record;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.paper_reports from anon, authenticated;
    for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname like 'pr\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end loop;
  end if;
end;
$$;

/* ================================================================== 0020_smartscan.sql */

-- BoshPlus SmartScan: the questions of a past paper, read from its PDF (typed text directly, scanned pages by OCR) and split
-- into numbered questions with their parts, marks, pages and diagrams, for the reader's "Questions" and "Ask AI" modes.
--
-- Run this once in the Supabase SQL editor, after 0019 (it needs 0014 for the library). It can be run again safely.
--
-- How it works:
--   * One scan per (paper, source file): `smartscan_docs` is keyed by the paper's sha256, so a paper is read once for
--     everyone and a changed file is read again. A student asking for a paper that is already read costs nothing.
--   * The paper worker (services/paper-worker, `python -m paperworker smartscan`) claims a document, reads it page by page
--     into `smartscan_pages` (text, line positions, OCR confidence, figures) and reports each page as it goes, so a failed
--     page is retried on its own. When every page is read it sends the structured questions (`ss_doc_put`).
--   * Nothing is guessed: a page that cannot be read stays failed (the document is `partial`), and a question the worker is
--     unsure of (confidence under 70, or a serious flag) is held back for an admin (`review`) instead of being shown.
--     Questions an admin has checked are `checked`; the rest that are shown are `auto` ("not checked yet" in the app).
--   * Page images and diagram crops live in the private bucket `boshplus-papers` under `smartscan/<doc>/`; students get
--     short signed links from our server, with the paper's Premium rules.
--   * Students never touch these tables or functions: row level security is on and the client roles are locked out.
--
-- Owner, in the SQL editor:
--     select public.ss_admin_docs(50);            -- every scanned paper and where it stands
--     select public.ss_admin_retry(1, null);      -- failed pages of document 1 back in the queue

create table if not exists public.smartscan_docs (
  id                 bigint      generated always as identity primary key,
  paper_id           text        not null references public.past_papers (id) on delete cascade,
  source_sha256      text        not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  -- queued: waiting for a worker; reading: pages being read; structuring: questions being found;
  -- ready: done; partial: done, but some pages could not be read; empty: read, no questions in it; failed: gave up.
  status             text        not null default 'queued' check (status in ('queued', 'reading', 'structuring', 'ready', 'partial', 'empty', 'failed')),
  -- What the worker is doing now, for the progress screen.
  step               text        check (step is null or step in ('analysing', 'text', 'ocr', 'questions', 'diagrams', 'structuring', 'saving')),
  pages_total        integer     check (pages_total is null or pages_total between 1 and 300),
  -- What the paper says about itself: title, subject, year, level, board, paper number, instructions, sections.
  meta               jsonb       not null default '{}',
  attempts           integer     not null default 0,
  max_attempts       integer     not null default 3,
  next_attempt_at    timestamptz not null default now(),
  locked_by          text,
  locked_until       timestamptz,
  last_error         text        check (last_error is null or length(last_error) <= 2000),
  requested_by       text,
  model              jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  finished_at        timestamptz,
  unique (paper_id, source_sha256)
);

-- One row per page: what kind it is, how it was read and how sure the reader was. The text is kept so questions can be
-- found again without reading the page again, and so an admin can compare.
create table if not exists public.smartscan_pages (
  doc_id          bigint      not null references public.smartscan_docs (id) on delete cascade,
  page_no         integer     not null check (page_no between 1 and 300),
  kind            text        check (kind is null or kind in ('digital', 'scanned')),
  status          text        not null default 'pending' check (status in ('pending', 'done', 'failed')),
  attempts        integer     not null default 0,
  max_attempts    integer     not null default 3,
  next_attempt_at timestamptz not null default now(),
  -- text: the PDF's own text layer; tesseract: OCR; vision: an AI model read the page image (low Tesseract confidence).
  source          text        check (source is null or source in ('text', 'tesseract', 'vision')),
  confidence      numeric(5, 1) check (confidence is null or confidence between 0 and 100),
  rotation        numeric(6, 2),
  text            text        check (text is null or length(text) <= 60000),
  -- [{t, b: [x0, y0, x1, y1]}] with coordinates 0..1 of the page, top left origin.
  lines           jsonb       not null default '[]',
  -- [{id, b: [x0, y0, x1, y1], path, kind}] regions that are pictures, graphs or tables, already cropped to the bucket.
  figures         jsonb       not null default '[]',
  image_path      text        check (image_path is null or (image_path ~ '^smartscan/[0-9]+/[a-z0-9_.-]+\.(png|jpg)$')),
  last_error      text        check (last_error is null or length(last_error) <= 1000),
  updated_at      timestamptz not null default now(),
  primary key (doc_id, page_no)
);

create table if not exists public.smartscan_questions (
  id           bigint      generated always as identity primary key,
  doc_id       bigint      not null references public.smartscan_docs (id) on delete cascade,
  ord          integer     not null check (ord between 0 and 1999),
  number       text        check (number is null or length(number) between 1 and 12),
  section      text        check (section is null or length(section) between 1 and 40),
  text         text        not null check (length(text) between 1 and 8000),
  marks        integer     check (marks is null or marks between 0 and 200),
  page_start   integer     not null check (page_start between 1 and 300),
  page_end     integer     not null check (page_end between 1 and 300),
  -- Where the question is on its first page: {page, b: [x0, y0, x1, y1]} (0..1), for the admin's highlight.
  bbox         jsonb,
  -- The text holds LaTeX between $...$ (or $$...$$) when this is true.
  has_math     boolean     not null default false,
  confidence   integer     not null check (confidence between 0 and 100),
  status       text        not null check (status in ('auto', 'review', 'checked', 'removed')),
  flags        text[]      not null default '{}',
  -- How many times students said something is wrong with it (ss_report).
  reports      integer     not null default 0,
  edited_by    text,
  edited_at    timestamptz,
  checked_by   text,
  checked_at   timestamptz,
  search_text  text        not null default '',
  search       tsvector    generated always as (to_tsvector('english', search_text)) stored,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (page_end >= page_start),
  unique (doc_id, ord)
);

alter table public.smartscan_questions add column if not exists reports integer not null default 0;

create table if not exists public.smartscan_parts (
  question_id bigint  not null references public.smartscan_questions (id) on delete cascade,
  ord         integer not null check (ord between 0 and 99),
  label       text    not null check (length(label) between 1 and 12),
  text        text    not null check (length(text) between 1 and 4000),
  marks       integer check (marks is null or marks between 0 and 200),
  primary key (question_id, ord)
);

create table if not exists public.smartscan_assets (
  id           bigint  generated always as identity primary key,
  question_id  bigint  not null references public.smartscan_questions (id) on delete cascade,
  kind         text    not null check (kind in ('figure', 'table')),
  page_no      integer not null check (page_no between 1 and 300),
  bbox         jsonb,
  storage_path text    not null check (storage_path ~ '^smartscan/[0-9]+/[a-z0-9_.-]+\.(png|jpg)$'),
  caption      text    check (caption is null or length(caption) <= 200)
);

-- Who asked for which paper to be scanned, for the daily limit only. Removed with the student's account.
create table if not exists public.smartscan_requests (
  id         bigint      generated always as identity primary key,
  user_id    text        not null check (length(user_id) between 4 and 128),
  doc_id     bigint      not null references public.smartscan_docs (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists smartscan_docs_queue on public.smartscan_docs (status, next_attempt_at, id);
create index if not exists smartscan_docs_paper on public.smartscan_docs (paper_id);
create index if not exists smartscan_questions_doc on public.smartscan_questions (doc_id, ord);
create index if not exists smartscan_questions_search on public.smartscan_questions using gin (search);
create index if not exists smartscan_assets_question on public.smartscan_assets (question_id);
create index if not exists smartscan_requests_user on public.smartscan_requests (user_id, created_at desc);
create index if not exists smartscan_requests_day on public.smartscan_requests (created_at);

alter table public.smartscan_docs enable row level security;
alter table public.smartscan_pages enable row level security;
alter table public.smartscan_questions enable row level security;
alter table public.smartscan_parts enable row level security;
alter table public.smartscan_assets enable row level security;
alter table public.smartscan_requests enable row level security;

-- ------------------------------------------------------------------------------------------------ shapes

-- A question as the app sees it. Assets carry their storage path for OUR server to sign; it never reaches the app.
create or replace function public.ss_question_json(q public.smartscan_questions, p_admin boolean default false)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('id', q.id, 'ord', q.ord, 'number', q.number, 'section', q.section, 'text', q.text, 'marks', q.marks,
    'pageStart', q.page_start, 'pageEnd', q.page_end, 'hasMath', q.has_math, 'status', q.status,
    'parts', coalesce((select jsonb_agg(jsonb_build_object('label', p.label, 'text', p.text, 'marks', p.marks) order by p.ord)
                         from public.smartscan_parts p where p.question_id = q.id), '[]'),
    'assets', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'page', a.page_no, 'caption', a.caption, 'path', a.storage_path) order by a.id)
                          from public.smartscan_assets a where a.question_id = q.id), '[]'))
    || case when p_admin then jsonb_build_object('confidence', q.confidence, 'flags', to_jsonb(q.flags), 'bbox', q.bbox,
             'reports', q.reports, 'editedBy', q.edited_by, 'editedAt', q.edited_at, 'checkedBy', q.checked_by, 'checkedAt', q.checked_at) else '{}' end;
$$;

create or replace function public.ss_paper_json(p public.past_papers)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', p.id, 'title', p.title, 'subjectId', p.subject_id, 'subject', p.subject_name, 'year', p.exam_year,
    'paperNumber', p.paper_number, 'kind', p.kind, 'academicPath', p.academic_path, 'access', p.access);
$$;

-- Where a document stands, for the progress screen.
create or replace function public.ss_doc_json(d public.smartscan_docs)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('id', d.id, 'status', d.status, 'step', d.step, 'pagesTotal', d.pages_total,
    'pagesDone', (select count(*) from public.smartscan_pages s where s.doc_id = d.id and s.status = 'done'),
    'pagesFailed', coalesce((select jsonb_agg(s.page_no order by s.page_no) from public.smartscan_pages s where s.doc_id = d.id and s.status = 'failed'), '[]'),
    'pagesScanned', (select count(*) from public.smartscan_pages s where s.doc_id = d.id and s.kind = 'scanned'),
    'questions', (select count(*) from public.smartscan_questions q where q.doc_id = d.id and q.status in ('auto', 'checked')),
    'held', (select count(*) from public.smartscan_questions q where q.doc_id = d.id and q.status = 'review'),
    'updatedAt', d.updated_at, 'finishedAt', d.finished_at);
$$;

-- The document for a paper's CURRENT file, or null.
create or replace function public.ss_current_doc(p_paper text)
returns public.smartscan_docs
language sql
stable
as $$
  select d.* from public.smartscan_docs d join public.past_papers p on p.id = d.paper_id and p.sha256 = d.source_sha256
   where d.paper_id = p_paper;
$$;

-- What a question's text is searched by: its section, its own text and its parts.
create or replace function public.ss_refresh_search(p_question bigint)
returns void
language sql
as $$
  update public.smartscan_questions q
     set search_text = left(concat_ws(' ', q.section, q.text, (select string_agg(p.text, ' ' order by p.ord) from public.smartscan_parts p where p.question_id = q.id)), 20000)
   where q.id = p_question;
$$;

-- ------------------------------------------------------------------------------------------------ students (via our server)

-- A student asks for a paper's questions. A paper that is already read (or being read) costs nothing; a new scan counts
-- towards the student's daily limit and the overall one. Only published papers of the student's own path.
-- Returns the document's state, or {"error": "not_found" | "quota" | "busy"}.
create or replace function public.ss_request(p_user text, p_path text, p_paper text, p_daily integer default 5, p_total integer default 200)
returns jsonb
language plpgsql
as $$
declare
  p public.past_papers;
  d public.smartscan_docs;
begin
  if coalesce(length(p_user), 0) not between 4 and 128 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  select * into p from public.past_papers where id = p_paper and academic_path = p_path and status = 'published';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  select * into d from public.smartscan_docs where paper_id = p.id and source_sha256 = p.sha256;
  if found then
    -- A document that gave up can be asked for again, once a day per student.
    if d.status = 'failed' and d.updated_at < now() - interval '1 hour' then
      if (select count(*) from public.smartscan_requests where user_id = p_user and created_at > now() - interval '1 day') >= p_daily then
        return jsonb_build_object('error', 'quota');
      end if;
      update public.smartscan_pages set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
       where doc_id = d.id and status = 'failed';
      update public.smartscan_docs set status = 'queued', step = null, attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
       where id = d.id returning * into d;
      insert into public.smartscan_requests (user_id, doc_id) values (p_user, d.id);
    end if;
    return jsonb_build_object('doc', public.ss_doc_json(d), 'paper', public.ss_paper_json(p));
  end if;
  if (select count(*) from public.smartscan_requests where user_id = p_user and created_at > now() - interval '1 day') >= p_daily then
    return jsonb_build_object('error', 'quota');
  end if;
  if (select count(*) from public.smartscan_docs where created_at > now() - interval '1 day') >= p_total then
    return jsonb_build_object('error', 'busy');
  end if;
  insert into public.smartscan_docs (paper_id, source_sha256, requested_by, pages_total)
  values (p.id, p.sha256, p_user, case when p.page_count between 1 and 300 then p.page_count end)
  on conflict (paper_id, source_sha256) do nothing
  returning * into d;
  if d.id is null then
    select * into d from public.smartscan_docs where paper_id = p.id and source_sha256 = p.sha256;
  else
    insert into public.smartscan_requests (user_id, doc_id) values (p_user, d.id);
  end if;
  return jsonb_build_object('doc', public.ss_doc_json(d), 'paper', public.ss_paper_json(p));
end;
$$;

-- Where the scan of a paper stands: {"doc": {...} | null, "paper": {...}} or {"error": "not_found"}.
create or replace function public.ss_status(p_path text, p_paper text)
returns jsonb
language plpgsql
stable
as $$
declare
  p public.past_papers;
  d public.smartscan_docs;
begin
  select * into p from public.past_papers where id = p_paper and academic_path = p_path and status = 'published';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  d := public.ss_current_doc(p.id);
  return jsonb_build_object('doc', case when d.id is null then null else public.ss_doc_json(d) end, 'paper', public.ss_paper_json(p));
end;
$$;

-- The questions of a paper students may see (checked, or found with enough confidence), in paper order.
create or replace function public.ss_questions(p_path text, p_paper text)
returns jsonb
language plpgsql
stable
as $$
declare
  p public.past_papers;
  d public.smartscan_docs;
begin
  select * into p from public.past_papers where id = p_paper and academic_path = p_path and status = 'published';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  d := public.ss_current_doc(p.id);
  if d.id is null then
    return jsonb_build_object('doc', null, 'paper', public.ss_paper_json(p), 'questions', '[]'::jsonb);
  end if;
  return jsonb_build_object('doc', public.ss_doc_json(d), 'paper', public.ss_paper_json(p),
    'meta', d.meta - 'raw',
    'questions', coalesce((select jsonb_agg(public.ss_question_json(q) order by q.ord) from public.smartscan_questions q
                            where q.doc_id = d.id and q.status in ('auto', 'checked')), '[]'));
end;
$$;

-- One question students may see, with its paper (for the AI helper and the details screen), or {"error": "not_found"}.
create or replace function public.ss_question(p_path text, p_question bigint)
returns jsonb
language sql
stable
as $$
  select coalesce((
    select jsonb_build_object('question', public.ss_question_json(q), 'paper', public.ss_paper_json(p), 'meta', d.meta - 'raw')
      from public.smartscan_questions q
      join public.smartscan_docs d on d.id = q.doc_id
      join public.past_papers p on p.id = d.paper_id and p.sha256 = d.source_sha256
     where q.id = p_question and q.status in ('auto', 'checked') and p.status = 'published' and p.academic_path = p_path),
    jsonb_build_object('error', 'not_found'));
$$;

-- Questions of the student's path matching words (stemmed: "integrate" finds "integration"), best first.
-- p_filters: {subject, year, section, paper}. Returns {items: [{question, paper}], total, years: [int], papers}.
create or replace function public.ss_search(p_path text, p_q text, p_filters jsonb default '{}', p_limit integer default 30)
returns jsonb
language plpgsql
stable
as $$
declare
  tsq tsquery := websearch_to_tsquery('english', left(coalesce(p_q, ''), 200));
  lim integer := least(greatest(coalesce(p_limit, 30), 1), 50);
  f jsonb := coalesce(p_filters, '{}');
begin
  if numnode(tsq) = 0 then
    return jsonb_build_object('items', '[]'::jsonb, 'total', 0, 'years', '[]'::jsonb, 'papers', 0);
  end if;
  return (
    with hits as (
      select q, p, ts_rank_cd(q.search, tsq) as rank
        from public.smartscan_questions q
        join public.smartscan_docs d on d.id = q.doc_id
        join public.past_papers p on p.id = d.paper_id and p.sha256 = d.source_sha256
       where q.search @@ tsq and q.status in ('auto', 'checked') and p.status = 'published' and p.academic_path = p_path
         and (f->>'subject' is null or p.subject_id = f->>'subject')
         and (f->>'year' is null or p.exam_year = (f->>'year')::int)
         and (f->>'section' is null or q.section ilike (f->>'section'))
         and (f->>'paper' is null or p.id = f->>'paper'))
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object('question', public.ss_question_json(h.q), 'paper', public.ss_paper_json(h.p)) order by h.rank desc, (h.p).exam_year desc nulls last, (h.q).id)
                           from (select * from hits order by rank desc, (p).exam_year desc nulls last, (q).id limit lim) h), '[]'),
      'total', (select count(*) from hits),
      'years', coalesce((select jsonb_agg(y order by y) from (select distinct (p).exam_year y from hits where (p).exam_year is not null) ys), '[]'),
      'papers', (select count(distinct (p).id) from hits)));
end;
$$;

-- Questions from OTHER papers of the same path and subject that share the most words with this one.
create or replace function public.ss_related(p_path text, p_question bigint, p_limit integer default 5)
returns jsonb
language plpgsql
stable
as $$
declare
  base record;
  tsq tsquery;
begin
  select q.id, q.search, d.paper_id, p.subject_id, p.subject_name into base
    from public.smartscan_questions q join public.smartscan_docs d on d.id = q.doc_id join public.past_papers p on p.id = d.paper_id
   where q.id = p_question and p.academic_path = p_path and p.status = 'published';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  -- The question's own (already stemmed) words, any of them.
  select to_tsquery('simple', string_agg(quote_literal(l), ' | ')) into tsq from unnest(tsvector_to_array(base.search)) l where length(l) >= 3 and l ~ '^[[:alnum:]]+$';
  if tsq is null then
    return jsonb_build_object('items', '[]'::jsonb);
  end if;
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object('question', public.ss_question_json(r.q), 'paper', public.ss_paper_json(r.p)) order by r.rank desc)
      from (select q, p, ts_rank_cd(q.search, tsq, 1) as rank
              from public.smartscan_questions q
              join public.smartscan_docs d on d.id = q.doc_id
              join public.past_papers p on p.id = d.paper_id and p.sha256 = d.source_sha256
             where q.search @@ tsq and q.status in ('auto', 'checked') and p.status = 'published' and p.academic_path = p_path
               and p.id <> base.paper_id
               and (p.subject_id is not distinct from base.subject_id and p.subject_name = base.subject_name)
             order by rank desc, q.id
             limit least(greatest(coalesce(p_limit, 5), 1), 20)) r
     where r.rank >= 0.05), '[]'));
end;
$$;

-- A student says something is wrong with a question (its text, its diagram, a missing part). The question stays shown (one
-- report must not hide it from everyone); it is flagged so it sorts to the top of the admin's review, with a count.
create or replace function public.ss_report(p_path text, p_question bigint, p_reason text)
returns boolean
language plpgsql
as $$
declare
  flag text := 'reported_' || p_reason;
begin
  if p_reason not in ('wrong_text', 'wrong_figure', 'missing_part') then
    return false;
  end if;
  update public.smartscan_questions q
     set flags = case when flag = any (q.flags) then q.flags else q.flags || flag end,
         reports = q.reports + 1, updated_at = now()
    from public.smartscan_docs d join public.past_papers p on p.id = d.paper_id
   where q.id = p_question and d.id = q.doc_id and q.status in ('auto', 'checked') and p.status = 'published' and p.academic_path = p_path;
  return found;
end;
$$;

-- Account deletion: forget which papers the student asked to be scanned.
create or replace function public.ss_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.smartscan_requests where user_id = p_user;
  get diagnostics n = row_count;
  update public.smartscan_docs set requested_by = null where requested_by = p_user;
  return n;
end;
$$;

-- ------------------------------------------------------------------------------------------------ the worker

-- Gives a worker one document to work on for p_lease_seconds: a queued or unfinished one whose time has come, or one whose
-- previous worker's lease ran out. Returns {doc, paper: {...storagePath, sha256, language}, pages: [...]} or null.
-- Pages that are already read come back with their text and figures, so questions can be found without reading them again.
create or replace function public.ss_doc_claim(p_worker text, p_lease_seconds integer default 1800)
returns jsonb
language plpgsql
as $$
declare
  d public.smartscan_docs;
  p public.past_papers;
begin
  if coalesce(trim(p_worker), '') = '' then
    raise exception 'name the worker';
  end if;
  select * into d from public.smartscan_docs x
   where x.status in ('queued', 'reading', 'structuring') and x.next_attempt_at <= now() and (x.locked_until is null or x.locked_until < now())
   order by x.next_attempt_at, x.id
   limit 1
   for update skip locked;
  if not found then
    return null;
  end if;
  update public.smartscan_docs set locked_by = p_worker, step = coalesce(step, 'analysing'),
         locked_until = now() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 1800), 60), 7200)),
         status = case when status = 'queued' then 'reading' else status end, updated_at = now()
   where id = d.id returning * into d;
  select * into p from public.past_papers where id = d.paper_id;
  return jsonb_build_object(
    'doc', jsonb_build_object('id', d.id, 'status', d.status, 'pagesTotal', d.pages_total, 'attempts', d.attempts, 'sourceSha256', d.source_sha256),
    'paper', jsonb_build_object('id', p.id, 'academicPath', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject_name,
      'subjectCode', p.subject_code, 'year', p.exam_year, 'session', p.exam_session, 'paperNumber', p.paper_number, 'kind', p.kind,
      'language', p.language, 'title', p.title, 'storagePath', p.storage_path, 'sha256', p.sha256, 'current', p.sha256 = d.source_sha256),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('page', s.page_no, 'kind', s.kind, 'status', s.status, 'attempts', s.attempts,
                         'due', s.next_attempt_at <= now(), 'source', s.source, 'confidence', s.confidence,
                         'text', case when s.status = 'done' then s.text end, 'lines', case when s.status = 'done' then s.lines end,
                         'figures', case when s.status = 'done' then s.figures end) order by s.page_no)
                         from public.smartscan_pages s where s.doc_id = d.id), '[]'));
end;
$$;

create or replace function public.ss_holds(p_doc bigint, p_worker text)
returns public.smartscan_docs
language plpgsql
as $$
declare
  d public.smartscan_docs;
begin
  select * into d from public.smartscan_docs where id = p_doc for update;
  if not found or d.locked_by is distinct from p_worker or d.locked_until < now() then
    raise exception 'document % is not held by %', p_doc, p_worker;
  end if;
  return d;
end;
$$;

-- The pages of a document the worker opened: [{page, kind}]. Adds the ones that are missing; never changes read pages.
create or replace function public.ss_doc_pages(p_doc bigint, p_worker text, p_pages jsonb)
returns integer
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
  total integer := jsonb_array_length(coalesce(p_pages, '[]'));
begin
  if total not between 1 and 300 then
    raise exception 'a document has 1 to 300 pages';
  end if;
  insert into public.smartscan_pages (doc_id, page_no, kind)
  select d.id, (e->>'page')::int, e->>'kind' from jsonb_array_elements(p_pages) e
  on conflict (doc_id, page_no) do update set kind = coalesce(public.smartscan_pages.kind, excluded.kind);
  update public.smartscan_docs set pages_total = total, updated_at = now() where id = d.id;
  return total;
end;
$$;

-- What the worker is doing now (for the progress screen); also renews its lease.
create or replace function public.ss_doc_step(p_doc bigint, p_worker text, p_step text, p_lease_seconds integer default 1800)
returns void
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
begin
  update public.smartscan_docs set step = p_step, updated_at = now(),
         status = case when p_step in ('questions', 'diagrams', 'structuring', 'saving') then 'structuring' else status end,
         locked_until = now() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 1800), 60), 7200))
   where id = d.id;
end;
$$;

-- One page read: {kind, source, confidence, rotation, text, lines, figures, imagePath}. Or a failure:
-- {error, retryable}: a retryable failure waits and is tried again (3 times), anything else fails the page for good.
create or replace function public.ss_page_put(p_doc bigint, p_worker text, p_page integer, p_result jsonb)
returns text
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
  s public.smartscan_pages;
begin
  select * into s from public.smartscan_pages where doc_id = d.id and page_no = p_page for update;
  if not found then
    raise exception 'page % is not in document %', p_page, p_doc;
  end if;
  if p_result ? 'error' then
    update public.smartscan_pages set attempts = attempts + 1, last_error = left(p_result->>'error', 1000), updated_at = now(),
           status = case when coalesce((p_result->>'retryable')::boolean, false) and attempts + 1 < max_attempts then 'pending' else 'failed' end,
           next_attempt_at = now() + make_interval(secs => 60 * power(2, attempts)::int)
     where doc_id = d.id and page_no = p_page returning * into s;
    return s.status;
  end if;
  update public.smartscan_pages set status = 'done', attempts = attempts + 1, last_error = null, updated_at = now(),
         kind = coalesce(p_result->>'kind', kind), source = p_result->>'source', confidence = (p_result->>'confidence')::numeric,
         rotation = (p_result->>'rotation')::numeric, text = left(coalesce(p_result->>'text', ''), 60000),
         lines = coalesce(p_result->'lines', '[]'), figures = coalesce(p_result->'figures', '[]'), image_path = p_result->>'imagePath'
   where doc_id = d.id and page_no = p_page;
  update public.smartscan_docs set step = case when p_result->>'source' = 'text' then 'text' else 'ocr' end, updated_at = now() where id = d.id;
  return 'done';
end;
$$;

-- Lets go of a document with pages still waiting to be tried again; it comes back when the first of them is due.
create or replace function public.ss_doc_release(p_doc bigint, p_worker text)
returns void
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
begin
  update public.smartscan_docs set locked_by = null, locked_until = null, updated_at = now(),
         next_attempt_at = coalesce((select min(next_attempt_at) from public.smartscan_pages where doc_id = d.id and status = 'pending'), now())
   where id = d.id;
end;
$$;

-- The questions found in a document whose pages are all read (or failed for good). p_result: {meta, model, questions: [{number,
-- section, text, marks, pageStart, pageEnd, bbox, hasMath, confidence, flags, parts: [{label, text, marks}], assets: [{kind, page,
-- bbox, path, caption}]}]}. Questions an admin already checked or edited are kept; everything else is replaced.
-- Whatever the worker says, a question under 70% or with a serious flag is held for review, never shown.
-- Returns the document's state.
create or replace function public.ss_doc_put(p_doc bigint, p_worker text, p_result jsonb)
returns jsonb
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
  e jsonb;
  part jsonb;
  asset jsonb;
  qid bigint;
  i integer := 0;
  j integer;
  conf integer;
  fl text[];
  kept integer;
  final text;
  serious constant text[] := array['not_in_source', 'merged', 'incomplete', 'missing_number', 'unreadable_symbols', 'missing_figure'];
begin
  if exists (select 1 from public.smartscan_pages where doc_id = d.id and status = 'pending') then
    raise exception 'document % still has pages to read', p_doc;
  end if;
  if jsonb_typeof(coalesce(p_result->'questions', 'null')) <> 'array' or jsonb_array_length(p_result->'questions') > 400 then
    raise exception 'questions must be a list of at most 400';
  end if;
  delete from public.smartscan_questions where doc_id = d.id and status <> 'checked' and edited_at is null;
  select coalesce(max(ord) + 1, 0) into i from public.smartscan_questions where doc_id = d.id;
  for e in select * from jsonb_array_elements(p_result->'questions') loop
    -- A question an admin kept already (same number and section) is not added twice.
    if exists (select 1 from public.smartscan_questions where doc_id = d.id and number is not distinct from nullif(e->>'number', '')
                 and section is not distinct from nullif(e->>'section', '')) then
      continue;
    end if;
    conf := least(greatest(coalesce((e->>'confidence')::numeric, 0), 0), 100)::int;
    fl := coalesce(array(select jsonb_array_elements_text(coalesce(e->'flags', '[]'))), '{}');
    insert into public.smartscan_questions (doc_id, ord, number, section, text, marks, page_start, page_end, bbox, has_math, confidence, status, flags)
    values (d.id, i, nullif(e->>'number', ''), nullif(e->>'section', ''), e->>'text', (e->>'marks')::int, (e->>'pageStart')::int,
            greatest((e->>'pageStart')::int, coalesce((e->>'pageEnd')::int, (e->>'pageStart')::int)), e->'bbox',
            coalesce((e->>'hasMath')::boolean, false), conf,
            case when conf < 70 or fl && serious then 'review' else 'auto' end, fl)
    returning id into qid;
    j := 0;
    for part in select * from jsonb_array_elements(coalesce(e->'parts', '[]')) loop
      insert into public.smartscan_parts (question_id, ord, label, text, marks) values (qid, j, part->>'label', part->>'text', (part->>'marks')::int);
      j := j + 1;
    end loop;
    for asset in select * from jsonb_array_elements(coalesce(e->'assets', '[]')) loop
      insert into public.smartscan_assets (question_id, kind, page_no, bbox, storage_path, caption)
      values (qid, coalesce(asset->>'kind', 'figure'), (asset->>'page')::int, asset->'bbox', asset->>'path', left(asset->>'caption', 200));
    end loop;
    perform public.ss_refresh_search(qid);
    i := i + 1;
  end loop;
  -- Paper order again: kept and new questions together, by page, then by number (9 before 10).
  update public.smartscan_questions set ord = ord + 1000 where doc_id = d.id;
  update public.smartscan_questions q set ord = r.rn - 1
    from (select id, row_number() over (order by page_start, nullif(substring(number from '^[0-9]+'), '')::int nulls last, number, id) rn
            from public.smartscan_questions where doc_id = d.id) r
   where q.id = r.id;
  select count(*) into kept from public.smartscan_questions where doc_id = d.id and status <> 'removed';
  final := case
    when not exists (select 1 from public.smartscan_pages where doc_id = d.id and status = 'done') then 'failed'
    when kept = 0 and exists (select 1 from public.smartscan_pages where doc_id = d.id and status = 'failed') then 'partial'
    when kept = 0 then 'empty'
    when exists (select 1 from public.smartscan_pages where doc_id = d.id and status = 'failed') then 'partial'
    else 'ready' end;
  update public.smartscan_docs set status = final, step = null, meta = coalesce(p_result->'meta', '{}'), model = p_result->'model',
         locked_by = null, locked_until = null, last_error = case when final = 'failed' then 'no page could be read' end,
         finished_at = now(), updated_at = now()
   where id = d.id returning * into d;
  return public.ss_doc_json(d);
end;
$$;

-- Finding the questions failed (the AI was unreachable, its answer was unusable...). Retried 3 times with growing waits.
create or replace function public.ss_doc_fail(p_doc bigint, p_worker text, p_error text, p_retryable boolean default true)
returns text
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
begin
  update public.smartscan_docs set attempts = attempts + 1, last_error = left(p_error, 2000), locked_by = null, locked_until = null, updated_at = now(),
         status = case when p_retryable and attempts + 1 < max_attempts then status else 'failed' end,
         step = case when p_retryable and attempts + 1 < max_attempts then step end,
         next_attempt_at = now() + make_interval(secs => 120 * power(2, attempts)::int),
         finished_at = case when p_retryable and attempts + 1 < max_attempts then null else now() end
   where id = d.id returning * into d;
  return d.status;
end;
$$;

-- ------------------------------------------------------------------------------------------------ admins (ADMIN_USER_IDS, via our server)

-- Every document, newest first, with how many questions wait for a check.
create or replace function public.ss_admin_docs(p_limit integer default 50)
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(x.j order by x.updated_at desc), '[]') from (
    select d.updated_at, public.ss_doc_json(d) || jsonb_build_object('paper', public.ss_paper_json(p), 'current', p.sha256 = d.source_sha256,
             'checked', (select count(*) from public.smartscan_questions q where q.doc_id = d.id and q.status = 'checked'),
             'reported', (select count(*) from public.smartscan_questions q where q.doc_id = d.id and q.reports > 0 and q.status <> 'removed'),
             'lastError', d.last_error) as j
      from public.smartscan_docs d join public.past_papers p on p.id = d.paper_id
     order by d.updated_at desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200)) x;
$$;

-- One document for review: its pages (text, confidence, image) and every question, held ones first.
create or replace function public.ss_admin_doc(p_doc bigint)
returns jsonb
language sql
stable
as $$
  select coalesce((
    select jsonb_build_object('doc', public.ss_doc_json(d) || jsonb_build_object('lastError', d.last_error, 'meta', d.meta),
      'paper', public.ss_paper_json(p),
      'pages', coalesce((select jsonb_agg(jsonb_build_object('page', s.page_no, 'kind', s.kind, 'status', s.status, 'source', s.source,
                  'confidence', s.confidence, 'rotation', s.rotation, 'imagePath', s.image_path, 'error', s.last_error) order by s.page_no)
                  from public.smartscan_pages s where s.doc_id = d.id), '[]'),
      'questions', coalesce((select jsonb_agg(public.ss_question_json(q, true) order by case when q.status = 'review' then 0 when q.reports > 0 then 1 when q.status = 'auto' then 2 else 3 end, q.ord)
                  from public.smartscan_questions q where q.doc_id = d.id and q.status <> 'removed'), '[]'))
      from public.smartscan_docs d join public.past_papers p on p.id = d.paper_id where d.id = p_doc),
    jsonb_build_object('error', 'not_found'));
$$;

-- An admin corrects a question: {number, section, text, marks, hasMath, parts: [{label, text, marks}]} (any of them).
-- p_check marks it checked (shown to students as checked); otherwise it keeps its status. Returns the question.
create or replace function public.ss_admin_save(p_question bigint, p_by text, p_patch jsonb, p_check boolean default false)
returns jsonb
language plpgsql
as $$
declare
  q public.smartscan_questions;
  part jsonb;
  j integer := 0;
begin
  select * into q from public.smartscan_questions where id = p_question and status <> 'removed' for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if p_patch ? 'text' and coalesce(length(trim(p_patch->>'text')), 0) = 0 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  update public.smartscan_questions set
         number = case when p_patch ? 'number' then nullif(trim(p_patch->>'number'), '') else number end,
         section = case when p_patch ? 'section' then nullif(trim(p_patch->>'section'), '') else section end,
         text = case when p_patch ? 'text' then trim(p_patch->>'text') else text end,
         marks = case when p_patch ? 'marks' then (p_patch->>'marks')::int else marks end,
         has_math = case when p_patch ? 'hasMath' then (p_patch->>'hasMath')::boolean else has_math end,
         edited_by = case when p_patch = '{}'::jsonb then edited_by else p_by end,
         edited_at = case when p_patch = '{}'::jsonb then edited_at else now() end,
         status = case when p_check then 'checked' else status end,
         checked_by = case when p_check then p_by else checked_by end,
         checked_at = case when p_check then now() else checked_at end,
         reports = case when p_check then 0 else reports end,
         flags = case when p_check then array(select f from unnest(flags) f where f not like 'reported\_%') else flags end,
         updated_at = now()
   where id = q.id;
  if p_patch ? 'parts' then
    delete from public.smartscan_parts where question_id = q.id;
    for part in select * from jsonb_array_elements(coalesce(p_patch->'parts', '[]')) loop
      insert into public.smartscan_parts (question_id, ord, label, text, marks) values (q.id, j, part->>'label', part->>'text', (part->>'marks')::int);
      j := j + 1;
    end loop;
  end if;
  perform public.ss_refresh_search(q.id);
  select * into q from public.smartscan_questions where id = q.id;
  return public.ss_question_json(q, true);
end;
$$;

-- Not a question (or a duplicate): hidden from students. Kept, so a new run does not bring it back.
create or replace function public.ss_admin_remove(p_question bigint, p_by text)
returns boolean
language plpgsql
as $$
begin
  update public.smartscan_questions set status = 'removed', edited_by = p_by, edited_at = now(), updated_at = now()
   where id = p_question and status <> 'removed';
  return found;
end;
$$;

-- Failed pages (all, or the ones listed) back in the queue; the questions are found again once they are read.
-- Questions an admin checked or edited are kept.
create or replace function public.ss_admin_retry(p_doc bigint, p_pages integer[] default null)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  update public.smartscan_pages set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
   where doc_id = p_doc and (status = 'failed' or (p_pages is not null and page_no = any (p_pages)))
     and (p_pages is null or page_no = any (p_pages));
  get diagnostics n = row_count;
  update public.smartscan_docs set status = 'queued', step = null, attempts = 0, next_attempt_at = now(), last_error = null,
         locked_by = null, locked_until = null, finished_at = null, updated_at = now()
   where id = p_doc and (n > 0 or status in ('failed', 'empty', 'partial'));
  return n;
end;
$$;

-- Read the whole document again from scratch (after a pipeline change, say). Checked and edited questions are kept.
create or replace function public.ss_admin_reprocess(p_doc bigint)
returns boolean
language plpgsql
as $$
begin
  delete from public.smartscan_pages where doc_id = p_doc;
  update public.smartscan_docs set status = 'queued', step = null, attempts = 0, next_attempt_at = now(), last_error = null,
         locked_by = null, locked_until = null, finished_at = null, updated_at = now()
   where id = p_doc;
  return found;
end;
$$;

-- An admin queues a library paper (published or still being reviewed), with no daily limit. Returns the document.
create or replace function public.ss_admin_queue(p_paper text, p_by text)
returns jsonb
language plpgsql
as $$
declare
  p public.past_papers;
  d public.smartscan_docs;
begin
  select * into p from public.past_papers where id = p_paper and status in ('published', 'needs_review');
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  insert into public.smartscan_docs (paper_id, source_sha256, requested_by, pages_total)
  values (p.id, p.sha256, p_by, case when p.page_count between 1 and 300 then p.page_count end)
  on conflict (paper_id, source_sha256) do update set updated_at = now()
  returning * into d;
  return public.ss_doc_json(d) || jsonb_build_object('paper', public.ss_paper_json(p));
end;
$$;

-- Library papers that have no scan for their current file yet, for the admin's "Scan a paper" list.
create or replace function public.ss_admin_unscanned(p_q text default null, p_limit integer default 30)
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(public.ss_paper_json(x) order by x.exam_year desc nulls last, x.id), '[]') from (
    select p.* from public.past_papers p
     where p.status in ('published', 'needs_review')
       and not exists (select 1 from public.smartscan_docs d where d.paper_id = p.id and d.source_sha256 = p.sha256)
       and (coalesce(trim(p_q), '') = '' or p.title ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%' or p.subject_name ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%')
     order by p.exam_year desc nulls last, p.id
     limit least(greatest(coalesce(p_limit, 30), 1), 100)) x;
$$;

-- ------------------------------------------------------------------------------------------------ locked to our server

do $$
declare r record;
begin
  for r in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'ss\_%' loop
    execute format('revoke all on function %s from public', r.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', r.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', r.sig); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.smartscan_docs, public.smartscan_pages, public.smartscan_questions, public.smartscan_parts,
                  public.smartscan_assets, public.smartscan_requests from anon, authenticated;
    execute 'drop policy if exists "smartscan_docs: no direct access" on public.smartscan_docs';
    execute 'create policy "smartscan_docs: no direct access" on public.smartscan_docs as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_pages: no direct access" on public.smartscan_pages';
    execute 'create policy "smartscan_pages: no direct access" on public.smartscan_pages as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_questions: no direct access" on public.smartscan_questions';
    execute 'create policy "smartscan_questions: no direct access" on public.smartscan_questions as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_parts: no direct access" on public.smartscan_parts';
    execute 'create policy "smartscan_parts: no direct access" on public.smartscan_parts as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_assets: no direct access" on public.smartscan_assets';
    execute 'create policy "smartscan_assets: no direct access" on public.smartscan_assets as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_requests: no direct access" on public.smartscan_requests';
    execute 'create policy "smartscan_requests: no direct access" on public.smartscan_requests as restrictive for all to anon, authenticated using (false) with check (false)';
  end if;
end $$;

/* ================================================================== 0021_smartscan_images.sql */

-- BoshPlus SmartScan: the private bucket also takes the pictures SmartScan makes.
--
-- Run this once in the Supabase SQL editor, after 0020. It can be run again safely.
--
-- 0014 created `boshplus-papers` for PDFs only. SmartScan (0020) keeps a small picture of each page it read and the diagrams
-- it cropped under `smartscan/<doc>/` in the same bucket (PNG and JPEG), so the bucket now accepts those too. It stays
-- private: students only ever get short signed links from our server, and the restrictive policies of 0014 still lock the
-- anonymous and signed-in roles out of it.

-- Only exists on Supabase (not in plain Postgres tests).
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    update storage.buckets
       set allowed_mime_types = array(select distinct t from unnest(coalesce(allowed_mime_types, '{}') || array['application/pdf', 'image/png', 'image/jpeg']) t order by t),
           public = false
     where id = 'boshplus-papers';
  end if;
end $$;

/* ================================================================== 0022_website_rate_limit.sql */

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

/* ================================================================== 0023_pawapay.sql */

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

/* ================================================================== 0024_app_feedback.sql */

-- BoshPlus "Rate the app": the private note a student sends after giving 1 to 3 stars.
--
-- Run this once in the Supabase SQL editor, after the earlier migrations. It can be run again safely. New table only.
--
-- Only the BoshPlus team reads these (nothing is posted anywhere). A student can send at most 5 a day. What is stored: the
-- account id, the stars (1 to 5), the topics they ticked, their own short note, and the platform (ios / android / web).
--
-- Only our own server (src/app/api/feedback+api.ts, with the Supabase secret key) calls these functions.

create table if not exists public.app_feedback (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null check (length(user_id) between 1 and 128),
  stars       smallint not null check (stars between 1 and 5),
  topics      text[] not null default '{}' check (cardinality(topics) <= 6),
  note        text not null default '' check (char_length(note) <= 1000),
  platform    text not null default '' check (platform in ('', 'ios', 'android', 'web')),
  created_at  timestamptz not null default now()
);
create index if not exists app_feedback_created_idx on public.app_feedback (created_at desc);

alter table public.app_feedback enable row level security;

create or replace function public.af_send(p_user text, p_stars integer, p_topics text[], p_note text, p_platform text) returns jsonb language plpgsql as $$
begin
  if (select count(*) from public.app_feedback where user_id = p_user and created_at > now() - interval '24 hours') >= 5 then
    return jsonb_build_object('error', 'slow_down');
  end if;
  begin
    insert into public.app_feedback (user_id, stars, topics, note, platform)
    values (p_user, p_stars, coalesce(p_topics, '{}'), left(coalesce(p_note, ''), 1000), coalesce(p_platform, ''));
  exception
    when check_violation or not_null_violation then
      return jsonb_build_object('error', 'bad_request');
  end;
  return jsonb_build_object('ok', true);
end;
$$;

-- Account deletion.
create or replace function public.af_delete_user(p_user text) returns integer language plpgsql as $$
declare n integer;
begin
  delete from public.app_feedback where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.af_send(text, integer, text[], text, text) from public;
revoke all on function public.af_delete_user(text) from public;

-- (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.app_feedback from anon, authenticated;
    revoke all on function public.af_send(text, integer, text[], text, text) from anon, authenticated;
    revoke all on function public.af_delete_user(text) from anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0024_room_tidy_indexes.sql */

-- BoshPlus: indexes for the quiz rooms' housekeeping (0016_quiz_rooms.sql).
--
-- qr_tidy() runs whenever a student opens Explore, creates, joins, peeks at or quick-matches a room, and qr_explore and
-- qr_live_stats run every time the Study Rooms home refreshes. Without these indexes each of their statements reads the
-- whole table: every room ever played (closed rooms are kept for history and only grow), a day of room events and chat,
-- and a week of delivered notification hooks.
--
-- Rooms are indexed by `status`, not `active_at`: qr_state moves `active_at` on about one call a second per player, and
-- an index on it would turn each of those small updates into index writes too. Status changes a few times per question.
-- Closed rooms (the ones that pile up) are left out of the index, so it stays the size of the rooms in use.
--
-- Run this once in the Supabase SQL editor, after 0016_quiz_rooms.sql. It can be run again safely. Only indexes are
-- added: no table, row or function changes.

-- Rooms waiting, playing or just finished: qr_tidy's sweep, qr_explore's list and qr_live_stats' count.
create index if not exists quiz_rooms_open on public.quiz_rooms (status) where status <> 'closed';

-- Finished and closed rooms whose join code is due to be freed (qr_tidy).
create index if not exists quiz_rooms_code_expiry on public.quiz_rooms (expires_at) where code is not null;

-- Old events, chat and delivered hooks cleared by qr_tidy (rows are added in time order, so these stay cheap to keep).
create index if not exists quiz_room_events_age on public.quiz_room_events (created_at);
create index if not exists quiz_room_chat_age on public.quiz_room_chat (created_at);
create index if not exists quiz_room_hooks_delivered on public.quiz_room_hooks (delivered_at) where delivered_at is not null;

/* ================================================================== 0025_edu.sql */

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

/* ================================================================== 0026_inbox_milestones.sql */

-- BoshPlus notifications: three more kinds in the inbox, about the student's own study.
--
-- Run this once in the Supabase SQL editor, after 0009_notifications.sql (and 0003_league.sql). It can be run again safely.
--
--   badge   the student earned one of the Profile badges      subject = the badge id      body = ''
--   goal    the student reached their weekly study-time goal   subject = the week's Monday  body = '<minutes>/<goal>'
--   league  where the student finished last week's league     subject = the week number    body = '<rank>/<total>'
--
-- None of these carries free text: the app turns the codes into words in the student's language. Badges and goals are only
-- ever put in the inbox of the student who earned them (the server passes the signed-in student's own id). The league result
-- is worked out here, from the same ranking the league screen shows, so it is never taken from the phone.
-- These kinds are inbox only: no phone alert is queued for them (0011 only queues reply, answer and announcement).

do $$
begin
  if to_regclass('public.notifications') is null then
    raise exception 'Run 0009_notifications.sql first (this one needs the table public.notifications).';
  end if;
  if to_regprocedure('public.league_board(text, text, text, text, integer)') is null then
    raise exception 'Run 0003_league.sql first (this one needs the function public.league_board).';
  end if;
end;
$$;

-- Teach the table the new kinds (whatever the old check on `kind` happens to be called).
do $$
declare
  c record;
begin
  if exists (select 1 from pg_constraint con
               join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
              where con.conrelid = 'public.notifications'::regclass and con.contype = 'c' and att.attname = 'kind'
                and pg_get_constraintdef(con.oid) like '%''league''%') then
    return;
  end if;
  for c in
    select con.conname
      from pg_constraint con
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
     where con.conrelid = 'public.notifications'::regclass and con.contype = 'c' and att.attname = 'kind'
       and array_length(con.conkey, 1) = 1
  loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
  alter table public.notifications
    add constraint notifications_kind_check
    check (kind in ('reply', 'answer', 'like', 'announcement', 'badge', 'goal', 'league'));
end;
$$;

-- A badge earned or a weekly goal reached, put in the student's own inbox once. Anything that is not one of the known
-- badges or a well-formed week is ignored. Returns true when it was new.
create or replace function public.notif_milestone(p_user text, p_kind text, p_subject text, p_body text)
returns boolean
language plpgsql
as $$
declare
  key text;
begin
  if p_user is null or length(p_user) < 4 then
    return false;
  end if;
  if p_kind = 'badge' then
    if p_subject is null or p_subject not in ('streak7', 'solved100', 'lesson1', 'quizmaster') then
      return false;
    end if;
    key := 'badge:' || p_subject;
    p_body := '';
  elsif p_kind = 'goal' then
    if p_subject is null or p_subject !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or p_body is null or p_body !~ '^[0-9]{1,5}/[0-9]{1,5}$' then
      return false;
    end if;
    key := 'goal:' || p_subject;
  else
    return false;
  end if;
  if exists (select 1 from public.notifications where user_id = p_user and dedupe = key) then
    return false;
  end if;
  perform public.notif_push(p_user, p_kind, null, p_subject, p_body, null, null, key);
  return true;
end;
$$;

-- Last week's league result for the student, from the league's own ranking: only when they joined and were ranked.
-- p_from / p_to are the week's Monday and Sunday day keys, p_week its ISO week number. Returns true when it was new.
create or replace function public.notif_league_week(p_user text, p_path text, p_from text, p_to text, p_week integer)
returns boolean
language plpgsql
as $$
declare
  key text := 'league:' || coalesce(p_from, '');
  board jsonb;
  rnk integer;
  total integer;
begin
  if p_user is null or length(p_user) < 4 or p_from !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or p_to !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or p_week is null or p_week < 1 or p_week > 53 then
    return false;
  end if;
  if exists (select 1 from public.notifications where user_id = p_user and dedupe = key) then
    return false;
  end if;
  board := public.league_board(p_user, p_path, p_from, p_to, 1);
  if board -> 'you' is null or jsonb_typeof(board -> 'you') <> 'object' or jsonb_typeof(board #> '{you,rank}') <> 'number' then
    return false;
  end if;
  rnk := (board #>> '{you,rank}')::integer;
  total := coalesce((board ->> 'total')::integer, 0);
  if rnk < 1 or total < rnk then
    return false;
  end if;
  perform public.notif_push(p_user, 'league', null, p_week::text, rnk || '/' || total, null, null, key);
  return true;
end;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.notif_milestone(text, text, text, text) from public, anon, authenticated;
    revoke all on function public.notif_league_week(text, text, text, text, integer) from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0027_knowledge.sql */

-- 0027: the BoshPlus knowledge store. A syllabus-sized copy of openly licensed knowledge (Wikipedia text, Wikidata facts,
-- Wikimedia Commons pictures), downloaded once by scripts/knowledge and searched here, so Ollie, lessons and search read it
-- from our own database instead of asking an outside service every time.
--
--   kb_documents        one article per source and language, with its licence, attribution and revision (content versioning:
--                       a changed article keeps its row, gets version + 1 and a new hash; an unchanged one is not rewritten).
--   kb_chunks           the article cut into passages, each with a full-text index in its own language (English or French).
--   kb_media            openly licensed pictures (our own copy in Storage), each with its licence, author and attribution.
--   kb_document_media   which pictures illustrate which article.
--   kb_facts            Wikidata facts (CC0) for an article's subject, in English and French.
--   kb_diagrams         diagrams BoshPlus drew itself (SVG), kept by the hash of their description so one is never drawn twice.
--   kb_lessons          lessons the lesson engine wrote, every version kept, with their sources and quality report, waiting
--                       for the owner's review.
--
-- Everything here is PUBLIC knowledge: nothing about a student is stored. All tables are server-only (the app never reads them
-- directly; the server's secret key does). Safe to run more than once.

create or replace function public.kb_cfg(p_lang text) returns regconfig language sql immutable as $$
  select case when p_lang = 'fr' then 'french'::regconfig else 'english'::regconfig end;
$$;

create table if not exists public.kb_documents (
  id            bigserial primary key,
  source        text not null check (source in ('wikipedia', 'wikibooks', 'boshplus')),
  lang          text not null check (lang in ('en', 'fr')),
  external_id   text not null check (char_length(external_id) between 1 and 120),
  title         text not null check (char_length(title) between 1 and 300),
  url           text not null check (url ~ '^https://' and char_length(url) <= 600),
  revision      text check (revision is null or char_length(revision) <= 40),
  licence       text not null check (char_length(licence) between 1 and 60),
  licence_url   text not null check (licence_url ~ '^https://' and char_length(licence_url) <= 300),
  attribution   text not null check (char_length(attribution) between 1 and 600),
  qid           text check (qid is null or qid ~ '^Q[0-9]{1,12}$'),
  subjects      text[] not null default '{}',
  topics        text[] not null default '{}',
  summary       text not null default '' check (char_length(summary) <= 4000),
  content_hash  text not null check (char_length(content_hash) between 8 and 128),
  version       integer not null default 1 check (version >= 1),
  fetched_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (source, lang, external_id)
);
create index if not exists kb_documents_subjects_idx on public.kb_documents using gin (subjects);
create index if not exists kb_documents_qid_idx on public.kb_documents (qid);
create index if not exists kb_documents_title_idx on public.kb_documents (lang, lower(title));

create table if not exists public.kb_chunks (
  id           bigserial primary key,
  document_id  bigint not null references public.kb_documents (id) on delete cascade,
  seq          integer not null check (seq >= 0),
  lang         text not null check (lang in ('en', 'fr')),
  heading      text not null default '' check (char_length(heading) <= 300),
  body         text not null check (char_length(body) between 1 and 4000),
  search       tsvector generated always as (
                 setweight(to_tsvector(public.kb_cfg(lang), heading), 'A') || setweight(to_tsvector(public.kb_cfg(lang), body), 'B')
               ) stored,
  unique (document_id, seq)
);
create index if not exists kb_chunks_search_idx on public.kb_chunks using gin (search);

create table if not exists public.kb_media (
  id              bigserial primary key,
  file_title      text not null unique check (char_length(file_title) between 1 and 300),
  sha1            text not null unique check (sha1 ~ '^[0-9a-f]{40}$'),
  storage_path    text not null check (char_length(storage_path) between 1 and 300),
  source_url      text not null check (source_url ~ '^https://' and char_length(source_url) <= 600),
  mime            text not null check (mime in ('image/png', 'image/jpeg', 'image/svg+xml', 'image/webp', 'image/gif')),
  width           integer not null check (width between 1 and 10000),
  height          integer not null check (height between 1 and 10000),
  licence         text not null check (char_length(licence) between 1 and 60),
  licence_url     text check (licence_url is null or (licence_url ~ '^https?://' and char_length(licence_url) <= 300)),
  artist          text not null default '' check (char_length(artist) <= 300),
  attribution     text not null check (char_length(attribution) between 1 and 600),
  description_en  text not null default '' check (char_length(description_en) <= 1000),
  description_fr  text not null default '' check (char_length(description_fr) <= 1000),
  subjects        text[] not null default '{}',
  search          tsvector generated always as (
                    setweight(to_tsvector('english'::regconfig, replace(file_title, '_', ' ')), 'A')
                    || setweight(to_tsvector('english'::regconfig, description_en), 'B')
                    || setweight(to_tsvector('french'::regconfig, description_fr), 'B')
                  ) stored,
  fetched_at      timestamptz not null default now()
);
create index if not exists kb_media_search_idx on public.kb_media using gin (search);

create table if not exists public.kb_document_media (
  document_id  bigint not null references public.kb_documents (id) on delete cascade,
  media_id     bigint not null references public.kb_media (id) on delete cascade,
  lead         boolean not null default false,
  primary key (document_id, media_id)
);

create table if not exists public.kb_facts (
  qid             text primary key check (qid ~ '^Q[0-9]{1,12}$'),
  label_en        text not null default '' check (char_length(label_en) <= 300),
  label_fr        text not null default '' check (char_length(label_fr) <= 300),
  description_en  text not null default '' check (char_length(description_en) <= 600),
  description_fr  text not null default '' check (char_length(description_fr) <= 600),
  claims          jsonb not null default '[]'::jsonb check (jsonb_typeof(claims) = 'array' and pg_column_size(claims) <= 32768),
  revision        text check (revision is null or char_length(revision) <= 40),
  fetched_at      timestamptz not null default now()
);

create table if not exists public.kb_diagrams (
  id          bigserial primary key,
  spec_hash   text not null unique check (char_length(spec_hash) between 8 and 128),
  kind        text not null check (char_length(kind) between 1 and 40),
  title       text not null check (char_length(title) between 1 and 200),
  lang        text not null check (lang in ('en', 'fr')),
  subjects    text[] not null default '{}',
  spec        jsonb not null check (pg_column_size(spec) <= 65536),
  svg         text not null check (char_length(svg) between 20 and 200000),
  created_at  timestamptz not null default now()
);

create table if not exists public.kb_lessons (
  id            bigserial primary key,
  subject_id    text not null check (char_length(subject_id) between 1 and 80),
  topic         text not null check (char_length(topic) between 1 and 200),
  level         text not null check (char_length(level) between 1 and 40),
  lang          text not null check (lang in ('en', 'fr')),
  version       integer not null check (version >= 1),
  status        text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  content       jsonb not null check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 262144),
  sources       jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  quality       jsonb not null default '{}'::jsonb check (jsonb_typeof(quality) = 'object'),
  content_hash  text not null unique check (char_length(content_hash) between 8 and 128),
  created_by    text not null default '' check (char_length(created_by) <= 128),
  reviewed_by   text check (reviewed_by is null or char_length(reviewed_by) <= 128),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  unique (subject_id, lang, topic, version)
);

alter table public.kb_documents enable row level security;
alter table public.kb_chunks enable row level security;
alter table public.kb_media enable row level security;
alter table public.kb_document_media enable row level security;
alter table public.kb_facts enable row level security;
alter table public.kb_diagrams enable row level security;
alter table public.kb_lessons enable row level security;

-- Stores one article and its passages. p_doc carries the article's fields; p_chunks is [{heading, body}, ...] in order.
-- Unchanged (same hash): nothing is rewritten. Changed: the passages are replaced and the version goes up by one.
-- Returns {id, version, changed}.
create or replace function public.kb_upsert_document(p_doc jsonb, p_chunks jsonb) returns jsonb language plpgsql as $$
declare
  v_id bigint;
  v_hash text;
  v_version integer;
  v_lang text := p_doc ->> 'lang';
  v_chunk jsonb;
  v_seq integer := 0;
begin
  if jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) = 0 or jsonb_array_length(p_chunks) > 200 then
    raise exception 'kb_upsert_document: 1 to 200 passages are required';
  end if;
  select id, content_hash, version into v_id, v_hash, v_version from public.kb_documents
   where source = p_doc ->> 'source' and lang = v_lang and external_id = p_doc ->> 'external_id';
  if v_id is not null and v_hash = p_doc ->> 'content_hash' then
    -- Same text: only the classification may have grown (the article was found again for another subject or topic).
    update public.kb_documents set
      subjects = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(subjects || coalesce(array(select jsonb_array_elements_text(p_doc -> 'subjects')), '{}')) s),
      topics = (select coalesce(array_agg(distinct t order by t), '{}') from unnest(topics || coalesce(array(select jsonb_array_elements_text(p_doc -> 'topics')), '{}')) t)
    where id = v_id;
    return jsonb_build_object('id', v_id, 'version', v_version, 'changed', false);
  end if;
  insert into public.kb_documents as d (source, lang, external_id, title, url, revision, licence, licence_url, attribution, qid, subjects, topics, summary, content_hash, fetched_at)
  values (
    p_doc ->> 'source', v_lang, p_doc ->> 'external_id', p_doc ->> 'title', p_doc ->> 'url', p_doc ->> 'revision',
    p_doc ->> 'licence', p_doc ->> 'licence_url', p_doc ->> 'attribution', nullif(p_doc ->> 'qid', ''),
    coalesce(array(select jsonb_array_elements_text(p_doc -> 'subjects')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p_doc -> 'topics')), '{}'),
    left(coalesce(p_doc ->> 'summary', ''), 4000), p_doc ->> 'content_hash',
    coalesce((p_doc ->> 'fetched_at')::timestamptz, now())
  )
  on conflict (source, lang, external_id) do update set
    title = excluded.title, url = excluded.url, revision = excluded.revision, licence = excluded.licence,
    licence_url = excluded.licence_url, attribution = excluded.attribution, qid = excluded.qid,
    subjects = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(d.subjects || excluded.subjects) s),
    topics = (select coalesce(array_agg(distinct t order by t), '{}') from unnest(d.topics || excluded.topics) t),
    summary = excluded.summary, content_hash = excluded.content_hash, version = d.version + 1,
    fetched_at = excluded.fetched_at, updated_at = now()
  returning id, version into v_id, v_version;
  delete from public.kb_chunks where document_id = v_id;
  for v_chunk in select * from jsonb_array_elements(p_chunks) loop
    insert into public.kb_chunks (document_id, seq, lang, heading, body)
    values (v_id, v_seq, v_lang, left(coalesce(v_chunk ->> 'heading', ''), 300), left(v_chunk ->> 'body', 4000));
    v_seq := v_seq + 1;
  end loop;
  return jsonb_build_object('id', v_id, 'version', v_version, 'changed', true);
end;
$$;

-- Stores one picture (by its Commons file title) and links it to an article. Returns the picture's id.
create or replace function public.kb_upsert_media(p_media jsonb, p_document_id bigint, p_lead boolean) returns bigint language plpgsql as $$
declare
  v_id bigint;
begin
  insert into public.kb_media as m (file_title, sha1, storage_path, source_url, mime, width, height, licence, licence_url, artist, attribution, description_en, description_fr, subjects)
  values (
    p_media ->> 'file_title', p_media ->> 'sha1', p_media ->> 'storage_path', p_media ->> 'source_url', p_media ->> 'mime',
    (p_media ->> 'width')::int, (p_media ->> 'height')::int, p_media ->> 'licence', nullif(p_media ->> 'licence_url', ''),
    left(coalesce(p_media ->> 'artist', ''), 300), p_media ->> 'attribution',
    left(coalesce(p_media ->> 'description_en', ''), 1000), left(coalesce(p_media ->> 'description_fr', ''), 1000),
    coalesce(array(select jsonb_array_elements_text(p_media -> 'subjects')), '{}')
  )
  on conflict (file_title) do update set
    sha1 = excluded.sha1, storage_path = excluded.storage_path, source_url = excluded.source_url, mime = excluded.mime,
    width = excluded.width, height = excluded.height, licence = excluded.licence, licence_url = excluded.licence_url,
    artist = excluded.artist, attribution = excluded.attribution,
    description_en = case when excluded.description_en <> '' then excluded.description_en else m.description_en end,
    description_fr = case when excluded.description_fr <> '' then excluded.description_fr else m.description_fr end,
    subjects = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(m.subjects || excluded.subjects) s),
    fetched_at = now()
  returning id into v_id;
  if p_document_id is not null then
    insert into public.kb_document_media (document_id, media_id, lead) values (p_document_id, v_id, coalesce(p_lead, false))
    on conflict (document_id, media_id) do update set lead = excluded.lead or public.kb_document_media.lead;
  end if;
  return v_id;
end;
$$;

create or replace function public.kb_upsert_fact(p_fact jsonb) returns boolean language plpgsql as $$
begin
  insert into public.kb_facts (qid, label_en, label_fr, description_en, description_fr, claims, revision)
  values (
    p_fact ->> 'qid', left(coalesce(p_fact ->> 'label_en', ''), 300), left(coalesce(p_fact ->> 'label_fr', ''), 300),
    left(coalesce(p_fact ->> 'description_en', ''), 600), left(coalesce(p_fact ->> 'description_fr', ''), 600),
    coalesce(p_fact -> 'claims', '[]'::jsonb), p_fact ->> 'revision'
  )
  on conflict (qid) do update set label_en = excluded.label_en, label_fr = excluded.label_fr, description_en = excluded.description_en,
    description_fr = excluded.description_fr, claims = excluded.claims, revision = excluded.revision, fetched_at = now();
  return true;
end;
$$;

-- The best passages for a question, in one language, optionally only from some subjects. Words are first all required
-- (websearch syntax: "quoted phrases", -excluded); when that finds nothing, any of them will do. At most two passages per
-- article, so one long article cannot fill every place. Each row carries what is needed to credit the source.
-- p_subjects is a JSON list of subject ids (or null), like every list the server sends.
create or replace function public.kb_search(p_query text, p_lang text, p_subjects jsonb default null, p_limit integer default 8)
returns jsonb language plpgsql stable as $$
declare
  v_subjects text[] := case when jsonb_typeof(p_subjects) = 'array' then array(select jsonb_array_elements_text(p_subjects)) else null end;
  v_cfg regconfig := public.kb_cfg(p_lang);
  v_q tsquery;
  v_rows jsonb;
  v_limit integer := least(greatest(coalesce(p_limit, 8), 1), 30);
begin
  if p_query is null or char_length(trim(p_query)) = 0 or char_length(p_query) > 500 then
    return '[]'::jsonb;
  end if;
  v_q := websearch_to_tsquery(v_cfg, p_query);
  if v_q is null or numnode(v_q) = 0 then
    return '[]'::jsonb;
  end if;
  for attempt in 1..2 loop
    if attempt = 2 then
      -- Nothing had every word: accept passages with any of them (ranked, so more matching words still win).
      select string_agg(quote_literal(lexeme), ' | ')::tsquery into v_q from unnest(tsvector_to_array(to_tsvector(v_cfg, p_query))) lexeme;
      exit when v_q is null;
    end if;
    select coalesce(jsonb_agg(r order by (r ->> 'rank')::float8 desc), '[]'::jsonb) into v_rows from (
      select jsonb_build_object(
        'chunkId', c.id, 'documentId', d.id, 'source', d.source, 'lang', d.lang, 'title', d.title, 'heading', c.heading,
        'body', c.body, 'url', d.url, 'revision', d.revision, 'licence', d.licence, 'licenceUrl', d.licence_url,
        'attribution', d.attribution, 'qid', d.qid, 'subjects', to_jsonb(d.subjects), 'version', d.version,
        'rank', ranked.rank
      ) as r
      from (
        select c.id, c.document_id,
               ts_rank_cd(c.search, v_q, 32) * case when c.seq = 0 then 1.25 else 1 end as rank,
               row_number() over (partition by c.document_id order by ts_rank_cd(c.search, v_q, 32) desc) as n
        from public.kb_chunks c
        join public.kb_documents d0 on d0.id = c.document_id
        where c.lang = p_lang and c.search @@ v_q
          and (v_subjects is null or cardinality(v_subjects) = 0 or d0.subjects && v_subjects)
      ) ranked
      join public.kb_chunks c on c.id = ranked.id
      join public.kb_documents d on d.id = ranked.document_id
      where ranked.n <= 2
      order by ranked.rank desc
      limit v_limit
    ) rows;
    exit when jsonb_array_length(v_rows) > 0;
  end loop;
  return v_rows;
end;
$$;

-- Pictures for some articles (their lead picture first), or found by words when no article is given.
-- p_document_ids is a JSON list of article ids (or null).
create or replace function public.kb_media_for(p_document_ids jsonb, p_query text, p_lang text, p_limit integer default 4)
returns jsonb language sql stable as $$
  with ids as (
    select case when jsonb_typeof(p_document_ids) = 'array'
                then array(select (e)::bigint from jsonb_array_elements_text(p_document_ids) e)
                else '{}'::bigint[] end as v
  ),
  by_doc as (
    select m.*, dm.lead, 0::real as rank
    from public.kb_document_media dm join public.kb_media m on m.id = dm.media_id, ids
    where dm.document_id = any (ids.v)
  ),
  by_words as (
    select m.*, false as lead, ts_rank_cd(m.search, q) as rank
    from public.kb_media m, ids, websearch_to_tsquery(public.kb_cfg(p_lang), coalesce(p_query, '')) q
    where cardinality(ids.v) = 0 and coalesce(p_query, '') <> '' and m.search @@ q
  ),
  picked as (
    select distinct on (id) * from (select * from by_doc union all select * from by_words) a order by id, lead desc
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'fileTitle', file_title, 'storagePath', storage_path, 'sourceUrl', source_url, 'mime', mime,
    'width', width, 'height', height, 'licence', licence, 'licenceUrl', licence_url, 'artist', artist,
    'attribution', attribution,
    'description', case when p_lang = 'fr' and description_fr <> '' then description_fr else description_en end
  ) order by lead desc, rank desc, id), '[]'::jsonb)
  from (select * from picked order by lead desc, rank desc, id limit least(greatest(coalesce(p_limit, 4), 1), 12)) p;
$$;

-- p_qids is a JSON list of Wikidata ids.
create or replace function public.kb_facts_for(p_qids jsonb) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(to_jsonb(f) - 'fetched_at'), '[]'::jsonb) from public.kb_facts f
  where jsonb_typeof(p_qids) = 'array' and f.qid in (select jsonb_array_elements_text(p_qids));
$$;

-- One stored article by its title (any case), with its opening passages and lead picture, or null. Lets the existing
-- Explore screens read an article from our own copy before asking Wikipedia.
create or replace function public.kb_document_by_title(p_title text, p_lang text) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', d.id, 'title', d.title, 'url', d.url, 'revision', d.revision, 'licence', d.licence, 'attribution', d.attribution,
    'summary', d.summary, 'qid', d.qid,
    'text', (select string_agg(c.body, E'\n\n' order by c.seq) from (select body, seq from public.kb_chunks where document_id = d.id order by seq limit 3) c),
    'image', (select m.storage_path from public.kb_document_media dm join public.kb_media m on m.id = dm.media_id where dm.document_id = d.id order by dm.lead desc, m.id limit 1)
  )
  from public.kb_documents d
  where d.lang = p_lang and lower(d.title) = lower(trim(p_title))
  order by d.version desc
  limit 1;
$$;

-- A drawn diagram by the hash of its description, or null.
create or replace function public.kb_diagram_get(p_hash text) returns jsonb language sql stable as $$
  select jsonb_build_object('id', id, 'kind', kind, 'title', title, 'lang', lang, 'spec', spec, 'svg', svg)
  from public.kb_diagrams where spec_hash = p_hash;
$$;

create or replace function public.kb_diagram_put(p_diagram jsonb) returns bigint language plpgsql as $$
declare
  v_id bigint;
begin
  insert into public.kb_diagrams (spec_hash, kind, title, lang, subjects, spec, svg)
  values (
    p_diagram ->> 'spec_hash', p_diagram ->> 'kind', left(p_diagram ->> 'title', 200), p_diagram ->> 'lang',
    coalesce(array(select jsonb_array_elements_text(p_diagram -> 'subjects')), '{}'), p_diagram -> 'spec', p_diagram ->> 'svg'
  )
  on conflict (spec_hash) do update set title = excluded.title
  returning id into v_id;
  return v_id;
end;
$$;

-- Keeps a lesson the engine wrote as the next version for its subject, language and topic. The same content twice is kept
-- once (by hash). Returns {id, version, duplicate}.
create or replace function public.kb_lesson_put(p_lesson jsonb) returns jsonb language plpgsql as $$
declare
  v_existing record;
  v_version integer;
  v_id bigint;
begin
  select id, version into v_existing from public.kb_lessons where content_hash = p_lesson ->> 'content_hash';
  if found then
    return jsonb_build_object('id', v_existing.id, 'version', v_existing.version, 'duplicate', true);
  end if;
  perform pg_advisory_xact_lock(hashtext('kb_lesson:' || (p_lesson ->> 'subject_id') || ':' || (p_lesson ->> 'lang') || ':' || lower(p_lesson ->> 'topic')));
  select coalesce(max(version), 0) + 1 into v_version from public.kb_lessons
   where subject_id = p_lesson ->> 'subject_id' and lang = p_lesson ->> 'lang' and lower(topic) = lower(p_lesson ->> 'topic');
  insert into public.kb_lessons (subject_id, topic, level, lang, version, content, sources, quality, content_hash, created_by)
  values (
    p_lesson ->> 'subject_id', p_lesson ->> 'topic', p_lesson ->> 'level', p_lesson ->> 'lang', v_version,
    p_lesson -> 'content', coalesce(p_lesson -> 'sources', '[]'::jsonb), coalesce(p_lesson -> 'quality', '{}'::jsonb),
    p_lesson ->> 'content_hash', left(coalesce(p_lesson ->> 'created_by', ''), 128)
  )
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'version', v_version, 'duplicate', false);
end;
$$;

-- The owner's review: a draft becomes approved or rejected.
create or replace function public.kb_lesson_review(p_id bigint, p_status text, p_by text) returns boolean language plpgsql as $$
begin
  if p_status not in ('approved', 'rejected') then
    return false;
  end if;
  update public.kb_lessons set status = p_status, reviewed_by = left(coalesce(p_by, ''), 128), reviewed_at = now() where id = p_id;
  return found;
end;
$$;

-- Lessons for the owner's review screen or the export script: newest first, optionally only one status.
create or replace function public.kb_lessons_list(p_status text default null, p_limit integer default 50) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'subjectId', subject_id, 'topic', topic, 'level', level, 'lang', lang, 'version', version, 'status', status,
    'content', content, 'sources', sources, 'quality', quality, 'createdAt', (extract(epoch from created_at) * 1000)::bigint
  ) order by created_at desc), '[]'::jsonb)
  from (select * from public.kb_lessons where p_status is null or status = p_status order by created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) l;
$$;

-- How big the store is (for the owner and for the storage budget on the free plan).
create or replace function public.kb_stats() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'documents', (select count(*) from public.kb_documents),
    'documentsByLang', coalesce((select jsonb_object_agg(lang, n) from (select lang, count(*) n from public.kb_documents group by lang) x), '{}'::jsonb),
    'chunks', (select count(*) from public.kb_chunks),
    'media', (select count(*) from public.kb_media),
    'facts', (select count(*) from public.kb_facts),
    'diagrams', (select count(*) from public.kb_diagrams),
    'lessons', (select count(*) from public.kb_lessons),
    'bytes', (select coalesce(sum(pg_total_relation_size(c.oid)), 0) from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relname like 'kb\_%' and c.relkind in ('r', 'm'))
  );
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.kb_upsert_document(jsonb, jsonb)', 'public.kb_upsert_media(jsonb, bigint, boolean)', 'public.kb_upsert_fact(jsonb)',
    'public.kb_search(text, text, jsonb, integer)', 'public.kb_media_for(jsonb, text, text, integer)', 'public.kb_facts_for(jsonb)',
    'public.kb_document_by_title(text, text)', 'public.kb_diagram_get(text)', 'public.kb_diagram_put(jsonb)', 'public.kb_lesson_put(jsonb)', 'public.kb_lesson_review(bigint, text, text)',
    'public.kb_lessons_list(text, integer)', 'public.kb_stats()'
  ] loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function %s from anon, authenticated', f);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.kb_documents, public.kb_chunks, public.kb_media, public.kb_document_media, public.kb_facts,
      public.kb_diagrams, public.kb_lessons from anon, authenticated;
  end if;
end;
$$;

-- Our own copies of the pictures, readable by anyone (they are openly licensed), written only with the secret key.
-- Only on Supabase (the local test database has no storage schema).
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('kb-media', 'kb-media', true, 2097152, array['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp', 'image/gif'])
    on conflict (id) do nothing;
  end if;
end;
$$;

/* ================================================================== 0028_kb_sources.sql */

-- 0028: two more kinds of source in the knowledge store (0027).
--
--   openstax  pages of OpenStax textbooks that are CC BY 4.0 (checked book by book: most OpenStax books are now
--             non-commercial and are never stored)
--   owner     documents the owner uploads in the Lesson Studio (course notes, Ministry syllabuses, law texts) with the
--             permission they chose; they have no public address, so `url` and `licence_url` may be empty for them
--
-- Also: the owner's list of uploaded documents, and deleting one (only owner documents can be deleted this way).
-- Safe to run twice.

alter table public.kb_documents drop constraint if exists kb_documents_source_check;
alter table public.kb_documents add constraint kb_documents_source_check check (source in ('wikipedia', 'wikibooks', 'boshplus', 'openstax', 'owner'));

alter table public.kb_documents alter column url drop not null;
alter table public.kb_documents drop constraint if exists kb_documents_url_check;
alter table public.kb_documents add constraint kb_documents_url_check check (
  -- `is not null` matters: a check on a null value is unknown, and Postgres lets unknown through.
  (url is null and source = 'owner') or (url is not null and url ~ '^https://' and char_length(url) <= 600)
);

alter table public.kb_documents alter column licence_url drop not null;
alter table public.kb_documents drop constraint if exists kb_documents_licence_url_check;
alter table public.kb_documents add constraint kb_documents_licence_url_check check (
  (licence_url is null and source = 'owner') or (licence_url is not null and licence_url ~ '^https://' and char_length(licence_url) <= 300)
);

-- The owner's uploaded documents, newest first, without their text.
create or replace function public.kb_owner_documents() returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'title', d.title, 'lang', d.lang, 'subjects', to_jsonb(d.subjects), 'licence', d.licence,
    'attribution', d.attribution, 'passages', (select count(*) from public.kb_chunks c where c.document_id = d.id),
    'version', d.version, 'updatedAt', (extract(epoch from d.updated_at) * 1000)::bigint
  ) order by d.updated_at desc), '[]'::jsonb)
  from public.kb_documents d where d.source = 'owner';
$$;

-- Deletes one uploaded document and its passages. Articles from the open sources are never deleted this way.
create or replace function public.kb_owner_document_delete(p_id bigint) returns boolean language plpgsql as $$
begin
  delete from public.kb_documents where id = p_id and source = 'owner';
  return found;
end;
$$;

-- Server only (the secret key), like every kb_ function.
revoke all on function public.kb_owner_documents() from public;
revoke all on function public.kb_owner_document_delete(bigint) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.kb_owner_documents() from anon, authenticated;
    revoke all on function public.kb_owner_document_delete(bigint) from anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0029_kb_lessons_page.sql */

-- Reading lessons a page at a time, so nothing is ever cut off.
--
-- kb_lessons_list (0027) returns at most 200 lessons, newest first. Once more than 200 lessons are approved, the oldest
-- ones silently drop out of every student's Learn path (and out of the export and Lesson Studio). kb_lessons_page returns
-- the same rows a page at a time, newest first, with a cursor (`p_before_id`: the smallest id of the page before), so the
-- server can read every lesson of a status however many there are.
--
-- Safe to run again. Only the server (the secret key) can call it, like the other knowledge functions.

create or replace function public.kb_lessons_page(p_status text default null, p_before_id bigint default null, p_limit integer default 200) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'subjectId', subject_id, 'topic', topic, 'level', level, 'lang', lang, 'version', version, 'status', status,
    'content', content, 'sources', sources, 'quality', quality, 'createdAt', (extract(epoch from created_at) * 1000)::bigint
  ) order by id desc), '[]'::jsonb)
  from (
    select * from public.kb_lessons
    where (p_status is null or status = p_status) and (p_before_id is null or id < p_before_id)
    order by id desc
    limit least(greatest(coalesce(p_limit, 200), 1), 200)
  ) l;
$$;

do $$
begin
  revoke all on function public.kb_lessons_page(text, bigint, integer) from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.kb_lessons_page(text, bigint, integer) from anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0030_community_redesign.sql */

-- Community redesign (canvas "BoshPlus Community redesign"): each student's own avatar next to their name in the Study Square
-- and on the Weekly League, and the "Your questions" list.
--
-- The avatar is the picture the student chose in the app (an id such as "avatar-explorer", from a fixed set of drawings, never a
-- photo). It is read from their synced profile when a post or the board is shown, so changing it in the app changes it
-- everywhere, and nothing new is stored. The app only shows ids it knows; anything else falls back to the initials circle.
--
-- Safe to run more than once.

/* ------------------------------------------------------------------ a student's avatar */

create or replace function public.forum_avatar(p_user text)
returns text
language sql
stable
as $$
  select case when (pf.data ->> 'avatar') ~ '^[a-z0-9-]{1,40}$' then pf.data ->> 'avatar' end
    from public.user_data pf
   where pf.user_id = p_user and pf.key = 'profile';
$$;

/* ------------------------------------------------------------------ posts and replies: + authorAvatar */

create or replace function public.forum_post_json(p public.forum_posts, p_user text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', p.id,
    'authorName', p.author_name,
    'authorLevel', p.author_level,
    'authorAvatar', public.forum_avatar(p.user_id),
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
    'authorAvatar', public.forum_avatar(r.user_id),
    'body', r.body,
    'likes', r.like_count,
    'createdAt', r.created_at,
    'liked', exists (select 1 from public.forum_likes l where l.user_id = p_user and l.kind = 'reply' and l.target_id = r.id),
    'mine', r.user_id = p_user,
    -- The asker's own reply to their question is never "the answer", but it is still shown.
    'byAsker', r.user_id = p_post_author
  );
$$;

/* ------------------------------------------------------------------ the Weekly League: + avatar */

-- As in 0003, with each student's avatar added to the rows, to "you" and to "above".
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
           coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student') as name,
           case when (pf.data ->> 'avatar') ~ '^[a-z0-9-]{1,40}$' then pf.data ->> 'avatar' end as avatar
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
           m.avatar,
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
  ranked as (
    select s.*, rank() over (order by s.xp desc) as rnk
      from scored s
     where s.xp > 0
  )
  select jsonb_build_object(
    'total', (select count(*) from ranked),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('rank', t.rnk, 'name', t.name, 'avatar', t.avatar, 'xp', t.xp, 'totalXp', t.total_xp, 'mine', t.user_id = p_user) order by t.rnk, t.name, t.user_id)
        from (select * from ranked order by rnk, name, user_id limit lim) t
    ), '[]'::jsonb),
    'you', (
      select jsonb_build_object(
               'name', s.name,
               'avatar', s.avatar,
               'xp', s.xp,
               'totalXp', s.total_xp,
               'rank', r.rnk,
               'above', (select jsonb_build_object('rank', a.rnk, 'name', a.name, 'avatar', a.avatar, 'xp', a.xp)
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

/* ------------------------------------------------------------------ "Your questions" */

-- All of the student's own visible questions, newest first: [{id, title, topic, replies, solved, createdAt, latestAt}].
-- `replies` counts other students' replies only; `latestAt` is the newest of them (null when there are none).
create or replace function public.forum_my_questions(p_user text, p_limit integer default 50)
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'topic', x.topic, 'replies', x.n, 'solved', x.solved, 'createdAt', x.created_at, 'latestAt', x.latest)
                            order by coalesce(x.latest, x.created_at) desc, x.id), '[]'::jsonb)
    from (
      select p.id, p.title, p.topic, p.created_at, p.solved_reply_id is not null as solved,
             count(r.id)::int as n, max(r.created_at) as latest
        from public.forum_posts p
        left join public.forum_replies r on r.post_id = p.id and r.status = 'visible' and r.user_id <> p.user_id
       where p.user_id = p_user and p.status = 'visible'
       group by p.id
       order by coalesce(max(r.created_at), p.created_at) desc, p.id
       limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ) x;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.forum_avatar(text) from public, anon, authenticated;
    revoke all on function public.forum_my_questions(text, integer) from public, anon, authenticated;
    revoke all on function public.league_board(text, text, text, text, integer) from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0031_invites.sql */

-- BoshPlus "Invite a friend": both students get 3 days of Premium once the friend finishes a first lesson.
--
-- Run this once in the Supabase SQL editor, after 0030_community_redesign.sql. It can be run again safely.
--
-- The rules, all decided here and never on the phone:
--   * Every student has one code, like ADA-7K2M (stored without the dash).
--   * A code works for new accounts only: nothing finished yet, one code per account, and one per phone.
--   * The days are added when the friend's first finished lesson reaches the account (a trigger on their synced progress), to
--     both students, at the end of any Premium they already have.
--   * An inviter is rewarded for at most 5 friends in a month (Cameroon time); later friends still get their own 3 days.
--     The fifth friend of a month gives the gold picture frame, for good.
--   * The week after, both see which days they each studied. 5 days together gives each of them XP, once.
--   * Friends can only send three ready-made cheers, one a day. There is no free text anywhere.
--
-- Useful for the owner:   select public.invite_state('user_2abc...');

do $$
begin
  if to_regclass('public.user_data') is null or to_regclass('public.entitlements') is null or to_regclass('public.notifications') is null
     or to_regprocedure('public.forum_avatar(text)') is null then
    raise exception 'Run the earlier migrations first (this one needs 0001, 0004, 0009 and 0030).';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

create table if not exists public.invite_codes (
  user_id    text        primary key check (length(user_id) between 4 and 128),
  -- Three letters of the first name and four random characters, without the ones that look alike (0 O 1 I L).
  code       text        not null unique check (code ~ '^[A-Z]{3}[2-9A-HJKMNP-Z]{4}$'),
  -- Set when five friends in one month earned the gold frame.
  gold_at    timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.invites (
  id            uuid        primary key default gen_random_uuid(),
  -- Null once that student deleted their account: the other one keeps what they earned.
  inviter       text        check (inviter is null or length(inviter) between 4 and 128),
  friend        text        unique check (friend is null or length(friend) between 4 and 128),
  status        text        not null default 'waiting' check (status in ('waiting', 'done')),
  -- Whether the inviter got their days (not when they already had five rewards that month).
  inviter_paid  boolean     not null default false,
  joined_at     timestamptz not null default now(),
  done_at       timestamptz,
  -- When each of them took the XP of the shared week.
  inviter_xp_at timestamptz,
  friend_xp_at  timestamptz,
  check (inviter is null or friend is null or inviter <> friend)
);
create index if not exists invites_inviter on public.invites (inviter, joined_at desc);

-- Phones that already used a code (the app's random install id, nothing about the student), so one phone cannot collect rewards.
create table if not exists public.invite_devices (
  device  text        primary key check (length(device) between 8 and 80),
  used_at timestamptz not null default now()
);

create table if not exists public.invite_cheers (
  invite_id  uuid        not null references public.invites (id) on delete cascade,
  from_user  text        not null,
  day        date        not null,
  -- 1 "You can do it", 2 "Join me now", 3 "Nice work".
  kind       smallint    not null check (kind between 1 and 3),
  created_at timestamptz not null default now(),
  primary key (invite_id, from_user, day)
);

alter table public.invite_codes enable row level security;
alter table public.invites enable row level security;
alter table public.invite_devices enable row level security;
alter table public.invite_cheers enable row level security;

-- Premium can now also come from an invitation.
do $$
declare
  c record;
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.entitlements'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''invite''%') then
    return;
  end if;
  for c in select conname from pg_constraint where conrelid = 'public.entitlements'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''payment''%' loop
    execute format('alter table public.entitlements drop constraint %I', c.conname);
  end loop;
  alter table public.entitlements add constraint entitlements_source_check check (source in ('manual', 'payment', 'invite'));
end;
$$;

-- And the inbox can hold one more kind:   invite   subject = joined | done | cheer   body = the cheer's number, or ''
do $$
declare
  c record;
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''invite''%') then
    return;
  end if;
  for c in select conname from pg_constraint where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''announcement''%' loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
  alter table public.notifications add constraint notifications_kind_check
    check (kind in ('reply', 'answer', 'like', 'announcement', 'badge', 'goal', 'league', 'invite'));
end;
$$;

/* ------------------------------------------------------------------ small helpers */

-- The date in Cameroon (WAT, one hour ahead of UTC all year).
create or replace function public.invite_day(p_at timestamptz)
returns date
language sql
immutable
as $$
  select ((p_at at time zone 'UTC') + interval '1 hour')::date;
$$;

-- The student's first name as they typed it in the app, or null.
create or replace function public.invite_name(p_user text)
returns text
language sql
stable
as $$
  select nullif(left(split_part(btrim(coalesce(d.data ->> 'name', '')), ' ', 1), 40), '')
    from public.user_data d
   where d.user_id = p_user and d.key = 'profile';
$$;

-- Whether the student did anything on that day, from what the app syncs.
create or replace function public.invite_studied(p_user text, p_day date)
returns boolean
language sql
stable
as $$
  select coalesce((
    select case when jsonb_typeof(x.v -> 'xp') = 'number' then (x.v ->> 'xp')::numeric > 0 else false end
        or case when jsonb_typeof(x.v -> 'lessons') = 'number' then (x.v ->> 'lessons')::numeric > 0 else false end
      from (select d.data -> 'daily' -> to_char(p_day, 'YYYY-MM-DD') as v
              from public.user_data d where d.user_id = p_user and d.key = 'progress') x
     where jsonb_typeof(x.v) = 'object'), false);
$$;

-- An account is new while no lesson is finished on it and it has no study older than a week.
create or replace function public.invite_is_new(p_user text)
returns boolean
language sql
stable
as $$
  select not exists (
    select 1 from public.user_data d
     where d.user_id = p_user and d.key = 'progress'
       and ((jsonb_typeof(d.data -> 'lessonsDone') = 'array' and jsonb_array_length(d.data -> 'lessonsDone') > 0)
         or (jsonb_typeof(d.data -> 'daily') = 'object'
             and exists (select 1 from jsonb_object_keys(d.data -> 'daily') k where k < to_char(public.invite_day(now()) - 7, 'YYYY-MM-DD')))));
$$;

-- The student's code, made the first time it is asked for.
create or replace function public.invite_code(p_user text)
returns text
language plpgsql
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  head text;
  try text;
  found_code text;
begin
  select code into found_code from public.invite_codes where user_id = p_user;
  if found then
    return found_code;
  end if;
  head := upper(translate(coalesce(public.invite_name(p_user), ''), 'àâäáãåçèéêëìíîïñòóôöõùúûüÿÀÂÄÁÃÅÇÈÉÊËÌÍÎÏÑÒÓÔÖÕÙÚÛÜŸ', 'aaaaaaceeeeiiiinooooouuuuyAAAAAACEEEEIIIINOOOOOUUUUY'));
  head := left(regexp_replace(head, '[^A-Z]', '', 'g'), 3);
  -- No name yet, a very short one, or three letters that read badly on their own in English or French.
  if length(head) < 3 or head in ('ASS', 'SEX', 'KKK', 'CON', 'CUL', 'PUT', 'FUC', 'FUK', 'TIT', 'NAZ', 'STU') then
    head := 'BSH';
  end if;
  loop
    try := head;
    for i in 1..4 loop
      try := try || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    end loop;
    begin
      insert into public.invite_codes (user_id, code) values (p_user, try) on conflict (user_id) do nothing;
      select code into found_code from public.invite_codes where user_id = p_user;
      return found_code;
    exception when unique_violation then
      -- Somebody has that code already: draw again.
      null;
    end;
  end loop;
end;
$$;

-- How many friends this student has been rewarded for in the month of p_at.
create or replace function public.invite_month_count(p_user text, p_at timestamptz default now())
returns integer
language sql
stable
as $$
  select count(*)::integer from public.invites
   where inviter = p_user and inviter_paid and date_trunc('month', public.invite_day(done_at)) = date_trunc('month', public.invite_day(p_at));
$$;

/* ------------------------------------------------------------------ joining */

-- Whose code is this? {name, avatar} or null. Shown before the friend takes the gift.
create or replace function public.invite_lookup(p_code text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('name', public.invite_name(c.user_id), 'avatar', public.forum_avatar(c.user_id))
    from public.invite_codes c
   where c.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- A new student takes a friend's gift. {"ok": true} or {"error": "unknown" | "own" | "not_new"}.
create or replace function public.invite_redeem(p_user text, p_code text, p_device text)
returns jsonb
language plpgsql
as $$
declare
  owner text;
  mine public.invites;
begin
  if p_user is null or length(p_user) < 4 or p_device is null or length(p_device) not between 8 and 80 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('invite:' || p_user, 0));
  select user_id into owner from public.invite_codes where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if owner is null then
    return jsonb_build_object('error', 'unknown');
  end if;
  if owner = p_user then
    return jsonb_build_object('error', 'own');
  end if;
  select * into mine from public.invites where friend = p_user;
  if found then
    -- Asked twice (a lost reply): the same answer.
    return case when mine.inviter = owner then jsonb_build_object('ok', true) else jsonb_build_object('error', 'not_new') end;
  end if;
  if not public.invite_is_new(p_user) then
    return jsonb_build_object('error', 'not_new');
  end if;
  insert into public.invite_devices (device) values (p_device) on conflict (device) do nothing;
  if not found then
    return jsonb_build_object('error', 'not_new');
  end if;
  insert into public.invites (inviter, friend) values (owner, p_user) returning * into mine;
  perform public.notif_push(owner, 'invite', public.invite_name(p_user), 'joined', '', null, null, 'invite:joined:' || mine.id);
  return jsonb_build_object('ok', true);
end;
$$;

/* ------------------------------------------------------------------ the reward */

-- Three more days, without hiding that a student's Premium was paid for.
create or replace function public.invite_grant(p_user text)
returns void
language plpgsql
as $$
declare
  src text;
begin
  select source into src from public.entitlements where user_id = p_user and (expires_at is null or expires_at > now());
  perform public.entitlement_grant(p_user, 3, coalesce(src, 'invite'), null);
end;
$$;

-- The friend finished a first lesson: both get their days. Safe to call again; it only ever pays once.
create or replace function public.invite_complete(p_friend text)
returns boolean
language plpgsql
as $$
declare
  i public.invites;
  before_now integer;
begin
  select * into i from public.invites where friend = p_friend and status = 'waiting' for update;
  if not found then
    return false;
  end if;
  perform public.invite_grant(p_friend);
  if i.inviter is not null then
    -- One at a time per inviter, so two friends finishing together cannot both be the fifth.
    perform pg_advisory_xact_lock(hashtextextended('invite-pay:' || i.inviter, 0));
    before_now := public.invite_month_count(i.inviter);
    if before_now < 5 then
      perform public.invite_grant(i.inviter);
      i.inviter_paid := true;
      if before_now = 4 then
        update public.invite_codes set gold_at = coalesce(gold_at, now()) where user_id = i.inviter;
      end if;
    end if;
    perform public.notif_push(i.inviter, 'invite', public.invite_name(p_friend), 'done', case when i.inviter_paid then '3' else '' end, null, null, 'invite:done:' || i.id);
  end if;
  update public.invites set status = 'done', done_at = now(), inviter_paid = i.inviter_paid where id = i.id;
  return true;
end;
$$;

-- Progress reaching the account is what proves the lesson. Whatever goes wrong here must never stop a student's work from being saved.
create or replace function public.invite_on_progress()
returns trigger
language plpgsql
as $$
begin
  if jsonb_typeof(new.data -> 'lessonsDone') = 'array' and jsonb_array_length(new.data -> 'lessonsDone') > 0
     and exists (select 1 from public.invites where friend = new.user_id and status = 'waiting') then
    begin
      perform public.invite_complete(new.user_id);
    exception when others then
      raise warning 'invite_complete failed: %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists invite_progress on public.user_data;
create trigger invite_progress after insert or update on public.user_data
  for each row when (new.key = 'progress') execute function public.invite_on_progress();

/* ------------------------------------------------------------------ the week together */

-- The seven days after the gift opened, for one of the two: which days each studied, and what has been sent and taken.
create or replace function public.invite_week(i public.invites, p_user text)
returns jsonb
language sql
stable
as $$
  with who as (select case when i.inviter = p_user then i.friend else i.inviter end as other, public.invite_day(i.done_at) as first),
       days as (select who.first + n as day, public.invite_studied(p_user, who.first + n) as you, public.invite_studied(who.other, who.first + n) as friend
                  from who, generate_series(0, 6) n)
  select jsonb_build_object(
    'id', i.id,
    'name', public.invite_name(who.other),
    'avatar', public.forum_avatar(who.other),
    'start', to_char(who.first, 'YYYY-MM-DD'),
    'days', (select jsonb_agg(jsonb_build_object('day', to_char(day, 'YYYY-MM-DD'), 'you', you, 'friend', friend) order by day) from days),
    'shared', (select count(*) from days where you and friend),
    'claimed', case when i.inviter = p_user then i.inviter_xp_at is not null else i.friend_xp_at is not null end,
    'cheered', exists (select 1 from public.invite_cheers c where c.invite_id = i.id and c.from_user = p_user and c.day = public.invite_day(now())),
    'cheer', (select c.kind from public.invite_cheers c where c.invite_id = i.id and c.from_user = who.other and c.day >= public.invite_day(now()) - 1 order by c.created_at desc limit 1)
  ) from who;
$$;

-- Everything the invite screens show for this student.
create or replace function public.invite_state(p_user text)
returns jsonb
language plpgsql
as $$
declare
  my_code text := public.invite_code(p_user);
  today date := public.invite_day(now());
  gift public.invites;
begin
  select * into gift from public.invites where friend = p_user;
  return jsonb_build_object(
    'code', my_code,
    'month', public.invite_month_count(p_user),
    'limit', 5,
    'resets', to_char(date_trunc('month', today) + interval '1 month', 'YYYY-MM-DD'),
    'gold', exists (select 1 from public.invite_codes where user_id = p_user and gold_at is not null),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'name', public.invite_name(x.friend), 'avatar', public.forum_avatar(x.friend), 'status', x.status, 'paid', x.inviter_paid,
               'joinedAt', x.joined_at, 'doneAt', x.done_at,
               'cheered', exists (select 1 from public.invite_cheers c where c.invite_id = x.id and c.from_user = p_user and c.day = today))
             order by x.joined_at)
        from (select * from public.invites where inviter = p_user and friend is not null order by joined_at desc limit 30) x), '[]'::jsonb),
    'gift', case when gift.id is null then null else jsonb_build_object(
      'id', gift.id, 'name', public.invite_name(gift.inviter), 'avatar', public.forum_avatar(gift.inviter), 'status', gift.status, 'joinedAt', gift.joined_at, 'doneAt', gift.done_at) end,
    'canEnter', gift.id is null and public.invite_is_new(p_user),
    'weeks', coalesce((
      select jsonb_agg(public.invite_week(w, p_user) order by w.done_at desc)
        from (select * from public.invites
               where status = 'done' and p_user in (inviter, friend) and inviter is not null and friend is not null and public.invite_day(done_at) > today - 14
               order by done_at desc limit 6) w), '[]'::jsonb)
  );
end;
$$;

-- One ready-made cheer a day. {"ok": true} or {"error": ...}.
create or replace function public.invite_cheer(p_user text, p_invite uuid, p_kind integer)
returns jsonb
language plpgsql
as $$
declare
  i public.invites;
  other text;
  today date := public.invite_day(now());
begin
  if p_kind is null or p_kind not between 1 and 3 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  select * into i from public.invites where id = p_invite and p_user in (inviter, friend);
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  other := case when i.inviter = p_user then i.friend else i.inviter end;
  if other is null then
    return jsonb_build_object('error', 'not_found');
  end if;
  insert into public.invite_cheers (invite_id, from_user, day, kind) values (i.id, p_user, today, p_kind) on conflict do nothing;
  if found then
    perform public.notif_push(other, 'invite', public.invite_name(p_user), 'cheer', p_kind::text, null, null, 'invite:cheer:' || i.id || ':' || md5(p_user) || ':' || today);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- The XP for five days together. The number of XP the first time, 0 after that (or when it is not earned).
create or replace function public.invite_claim_week(p_user text, p_invite uuid)
returns integer
language plpgsql
as $$
declare
  i public.invites;
begin
  select * into i from public.invites where id = p_invite and status = 'done' and p_user in (inviter, friend) for update;
  if not found or i.inviter is null or i.friend is null or ((public.invite_week(i, p_user)) ->> 'shared')::integer < 5 then
    return 0;
  end if;
  if i.inviter = p_user then
    update public.invites set inviter_xp_at = now() where id = i.id and inviter_xp_at is null;
  else
    update public.invites set friend_xp_at = now() where id = i.id and friend_xp_at is null;
  end if;
  return case when found then 50 else 0 end;
end;
$$;

/* ------------------------------------------------------------------ account deletion */

-- The student disappears from every invitation; the other one keeps the days they were given.
create or replace function public.invite_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
  m integer;
begin
  delete from public.invite_cheers where from_user = p_user;
  delete from public.invites where friend = p_user and status = 'waiting';
  get diagnostics n = row_count;
  update public.invites set friend = case when friend = p_user then null else friend end, inviter = case when inviter = p_user then null else inviter end
   where p_user in (friend, inviter);
  get diagnostics m = row_count;
  delete from public.invites where friend is null and inviter is null;
  delete from public.invite_codes where user_id = p_user;
  return n + m;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.invite_codes, public.invites, public.invite_devices, public.invite_cheers from anon, authenticated;
    revoke all on function public.invite_day(timestamptz) from public, anon, authenticated;
    revoke all on function public.invite_name(text) from public, anon, authenticated;
    revoke all on function public.invite_studied(text, date) from public, anon, authenticated;
    revoke all on function public.invite_is_new(text) from public, anon, authenticated;
    revoke all on function public.invite_code(text) from public, anon, authenticated;
    revoke all on function public.invite_month_count(text, timestamptz) from public, anon, authenticated;
    revoke all on function public.invite_lookup(text) from public, anon, authenticated;
    revoke all on function public.invite_redeem(text, text, text) from public, anon, authenticated;
    revoke all on function public.invite_grant(text) from public, anon, authenticated;
    revoke all on function public.invite_complete(text) from public, anon, authenticated;
    revoke all on function public.invite_on_progress() from public, anon, authenticated;
    revoke all on function public.invite_week(public.invites, text) from public, anon, authenticated;
    revoke all on function public.invite_state(text) from public, anon, authenticated;
    revoke all on function public.invite_cheer(text, uuid, integer) from public, anon, authenticated;
    revoke all on function public.invite_claim_week(text, uuid) from public, anon, authenticated;
    revoke all on function public.invite_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0032_mock_exam_day.sql */

-- BoshPlus "Mock Exam Day": everyone on a course sits the same papers at the same hours, then sees a score and a private rank.
--
-- Run this once in the Supabase SQL editor, after 0031_invites.sql. It can be run again safely.
--
-- Nothing shows in the app until the owner loads a day. A day is loaded from a file of teacher-checked papers with
--     node scripts/backend/load-mock-day.mjs my-day.json          (see docs/mock-exam-day.md)
-- which calls mock_load below. To call a day off:   update public.mock_events set status = 'cancelled' where id = '...';
--
-- The rules, all decided here and never on the phone:
--   * The questions are sent early, locked; the key leaves the database at the start hour, never before.
--   * The right answers never leave the database before the results hour, for anybody.
--   * The doors close 15 minutes after the start. The end is the same clock time for everyone.
--   * Answers that reach us within `arrive` minutes of the end (90) count for the rank. Later ones still get a score.
--   * A missed paper can be sat later with its own timer: a score, no rank.
--   * With fewer than `rank_min` students ranked in a paper there is a score but no rank.
--   * A rank is only ever told to the student it belongs to. The top ten shows a first name only if that student said yes.

do $$
begin
  if to_regclass('public.user_data') is null or to_regprocedure('public.forum_avatar(text)') is null or to_regprocedure('public.invite_name(text)') is null then
    raise exception 'Run the earlier migrations first (this one needs 0001, 0030 and 0031).';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

create table if not exists public.mock_events (
  id            text        primary key check (id ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  path          text        not null check (path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  day           date        not null,
  -- When everyone can open their results.
  results_at    timestamptz not null,
  rank_min      integer     not null default 20 check (rank_min between 2 and 1000),
  status        text        not null default 'draft' check (status in ('draft', 'open', 'cancelled')),
  -- Who checked the papers, for the owner's records ("two teachers, December 2026"). Never sent to the app.
  checked_by    text        check (checked_by is null or length(checked_by) <= 200),
  created_at    timestamptz not null default now()
);

create table if not exists public.mock_papers (
  id         uuid        primary key default gen_random_uuid(),
  event_id   text        not null references public.mock_events (id) on delete cascade,
  idx        smallint    not null check (idx between 0 and 9),
  subject_id text        not null check (length(subject_id) between 1 and 60),
  subject    text        not null check (length(subject) between 1 and 80),
  subject_fr text        check (subject_fr is null or length(subject_fr) between 1 and 80),
  starts_at  timestamptz not null,
  minutes    integer     not null check (minutes between 5 and 240),
  doors      integer     not null default 15 check (doors between 1 and 60),
  -- Minutes after the end in which answers may still arrive and be ranked (a phone without signal).
  arrive     integer     not null default 90 check (arrive between 0 and 600),
  -- 32 random bytes in hex: what the questions are locked with until starts_at.
  key        text        not null default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')) check (key ~ '^[0-9a-f]{64}$'),
  -- How everyone did, worked out once after the results hour (and again when late papers arrive), not on every visit.
  stats      jsonb,
  stats_at   timestamptz,
  unique (event_id, idx)
);

create table if not exists public.mock_questions (
  paper_id    uuid     not null references public.mock_papers (id) on delete cascade,
  idx         smallint not null check (idx between 0 and 119),
  prompt      text     not null check (length(prompt) between 1 and 4000),
  options     jsonb    not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 5),
  correct     smallint not null check (correct between 0 and 4),
  topic       text     not null check (length(topic) between 1 and 80),
  explanation text     not null default '' check (length(explanation) <= 4000),
  primary key (paper_id, idx)
);

create table if not exists public.mock_seats (
  event_id  text        not null references public.mock_events (id) on delete cascade,
  user_id   text        not null check (length(user_id) between 4 and 128),
  -- 1, 2, 3... in the order students booked: room 1 holds the first fifty.
  seat      integer     not null check (seat >= 1),
  papers    uuid[]      not null check (cardinality(papers) between 1 and 10),
  -- Whether this student's first name may show in the top ten.
  show_name boolean     not null default false,
  booked_at timestamptz not null default now(),
  primary key (event_id, user_id),
  unique (event_id, seat)
);

create table if not exists public.mock_sits (
  paper_id    uuid        not null references public.mock_papers (id) on delete cascade,
  user_id     text        not null check (length(user_id) between 4 and 128),
  opened_at   timestamptz not null default now(),
  -- True for a paper sat after the day: its own timer, a score, never a rank.
  late        boolean     not null default false,
  deadline    timestamptz not null,
  finished_at timestamptz,
  -- When the finished paper reached us; saved_at is the last time any answer did.
  received_at timestamptz,
  saved_at    timestamptz,
  -- Filled in after the results hour, never before.
  score       integer,
  ranked      boolean,
  -- The first opening of the envelope: its XP is given to that one and never again.
  claim       text        check (claim is null or length(claim) between 8 and 64),
  primary key (paper_id, user_id)
);
create index if not exists mock_sits_score on public.mock_sits (paper_id, score desc) where ranked;

create table if not exists public.mock_answers (
  paper_id uuid     not null,
  user_id  text     not null,
  idx      smallint not null check (idx between 0 and 119),
  choice   smallint check (choice is null or choice between 0 and 4),
  seq      integer  not null check (seq >= 0),
  primary key (paper_id, user_id, idx),
  foreign key (paper_id, user_id) references public.mock_sits (paper_id, user_id) on delete cascade
);

-- Who is in the waiting room right now (a phone says so every few seconds).
create table if not exists public.mock_waiting (
  paper_id uuid        not null references public.mock_papers (id) on delete cascade,
  user_id  text        not null,
  seen_at  timestamptz not null default now(),
  primary key (paper_id, user_id)
);

alter table public.mock_events enable row level security;
alter table public.mock_papers enable row level security;
alter table public.mock_questions enable row level security;
alter table public.mock_seats enable row level security;
alter table public.mock_sits enable row level security;
alter table public.mock_answers enable row level security;
alter table public.mock_waiting enable row level security;

/* ------------------------------------------------------------------ the owner loads a day */

-- Loads or corrects a day from one JSON document (see docs/mock-exam-day.md). Raises a plain message when something is wrong with
-- it, and changes nothing then. A day somebody has already sat cannot be changed any more.
create or replace function public.mock_load(p jsonb)
returns jsonb
language plpgsql
as $$
declare
  ev text := p ->> 'id';
  paper jsonb;
  q jsonb;
  n integer := 0;
  m integer;
  pid uuid;
  total integer := 0;
  last_end timestamptz;
begin
  if ev is null or jsonb_typeof(p -> 'papers') <> 'array' or jsonb_array_length(p -> 'papers') not between 1 and 10 then
    raise exception 'The day needs an "id" and 1 to 10 "papers".';
  end if;
  if exists (select 1 from public.mock_sits s join public.mock_papers k on k.id = s.paper_id where k.event_id = ev) then
    raise exception 'Students have already sat papers of "%": it cannot be changed any more.', ev;
  end if;

  insert into public.mock_events (id, path, day, results_at, rank_min, status, checked_by)
  values (ev, p ->> 'path', (p ->> 'day')::date, (p ->> 'resultsAt')::timestamptz,
          coalesce((p ->> 'rankMin')::integer, 20), coalesce(p ->> 'status', 'draft'), p ->> 'checkedBy')
  on conflict (id) do update set path = excluded.path, day = excluded.day, results_at = excluded.results_at,
     rank_min = excluded.rank_min, status = excluded.status, checked_by = excluded.checked_by;

  for paper in select * from jsonb_array_elements(p -> 'papers') loop
    -- The same place in the day keeps its id and key, so a corrected paper still fits the seats already booked.
    insert into public.mock_papers (event_id, idx, subject_id, subject, subject_fr, starts_at, minutes, doors, arrive)
    values (ev, n, paper ->> 'subjectId', paper ->> 'subject', paper ->> 'subjectFr', (paper ->> 'startsAt')::timestamptz, (paper ->> 'minutes')::integer, coalesce((paper ->> 'doors')::integer, 15), coalesce((paper ->> 'arrive')::integer, 90))
    on conflict (event_id, idx) do update set subject_id = excluded.subject_id, subject = excluded.subject, subject_fr = excluded.subject_fr,
       starts_at = excluded.starts_at, minutes = excluded.minutes, doors = excluded.doors, arrive = excluded.arrive
    returning id into pid;
    delete from public.mock_questions where paper_id = pid;
    if jsonb_typeof(paper -> 'questions') <> 'array' or jsonb_array_length(paper -> 'questions') not between 1 and 120 then
      raise exception '% needs 1 to 120 questions.', paper ->> 'subject';
    end if;
    m := 0;
    for q in select * from jsonb_array_elements(paper -> 'questions') loop
      if (q ->> 'correct')::integer >= jsonb_array_length(q -> 'options') then
        raise exception '%, question %: "correct" points at an answer that is not there.', paper ->> 'subject', m + 1;
      end if;
      insert into public.mock_questions (paper_id, idx, prompt, options, correct, topic, explanation)
      values (pid, m, q ->> 'prompt', q -> 'options', (q ->> 'correct')::smallint, q ->> 'topic', coalesce(q ->> 'explanation', ''));
      m := m + 1;
    end loop;
    total := total + m;
    last_end := greatest(coalesce(last_end, '-infinity'), (paper ->> 'startsAt')::timestamptz + make_interval(mins => (paper ->> 'minutes')::integer + coalesce((paper ->> 'arrive')::integer, 90)));
    n := n + 1;
  end loop;
  if last_end > (p ->> 'resultsAt')::timestamptz then
    raise exception 'The results must come after the last answers may arrive (90 minutes after the last paper ends).';
  end if;
  delete from public.mock_papers where event_id = ev and idx >= n;
  return jsonb_build_object('id', ev, 'papers', n, 'questions', total, 'status', coalesce(p ->> 'status', 'draft'));
end;
$$;

/* ------------------------------------------------------------------ marking */

-- Until when answers to a paper may arrive and still be ranked.
create or replace function public.mock_until(k public.mock_papers)
returns timestamptz
language sql
immutable
as $$
  select k.starts_at + make_interval(mins => k.minutes + k.arrive);
$$;

-- Marks every paper that has not been marked yet and works out how everyone did. Only ever called after the results hour.
create or replace function public.mock_mark(p_paper uuid)
returns void
language plpgsql
as $$
declare
  k public.mock_papers;
  max_score integer;
begin
  select * into k from public.mock_papers where id = p_paper;
  if k.stats is not null and not exists (select 1 from public.mock_sits where paper_id = p_paper and score is null and (received_at is not null or deadline < now())) then
    return;
  end if;
  -- Thousands may arrive at the same minute: one of them does the work, the others wait for it and find it done.
  perform pg_advisory_xact_lock(hashtextextended('mock-mark:' || p_paper, 0));
  update public.mock_sits s
     set score = (select count(*)::integer from public.mock_answers a join public.mock_questions q on q.paper_id = a.paper_id and q.idx = a.idx
                   where a.paper_id = s.paper_id and a.user_id = s.user_id and a.choice = q.correct),
         ranked = not s.late and coalesce(s.received_at, s.saved_at) is not null and coalesce(s.received_at, s.saved_at) <= public.mock_until(k)
   where s.paper_id = p_paper and s.score is null and (s.received_at is not null or s.deadline < now());
  -- The ranked papers are all in by now (that is checked when a day is loaded), so how everyone did never changes after this.
  select * into k from public.mock_papers where id = p_paper;
  if k.stats is not null then
    return;
  end if;
  select count(*) into max_score from public.mock_questions where paper_id = p_paper;
  update public.mock_papers p set stats_at = now(), stats = jsonb_build_object(
      'total', (select count(*) from public.mock_sits x where x.paper_id = p_paper and x.ranked),
      'spread', (select jsonb_agg(coalesce(c.n, 0) order by b.band) from generate_series(0, 4) as b(band)
                   left join (select least(4, x.score * 5 / max_score) as band, count(*) as n from public.mock_sits x where x.paper_id = p_paper and x.ranked group by 1) c on c.band = b.band),
      'average', (select round(avg(x.score))::integer from public.mock_sits x where x.paper_id = p_paper and x.ranked),
      'best', (select max(x.score) from public.mock_sits x where x.paper_id = p_paper and x.ranked),
      'hardest', (select jsonb_build_object('idx', h.idx, 'topic', h.topic, 'right', h.r)
                    from (select q.idx, q.topic, count(x.user_id)::integer as r
                            from public.mock_questions q
                            left join public.mock_answers a on a.paper_id = q.paper_id and a.idx = q.idx and a.choice = q.correct
                            left join public.mock_sits x on x.paper_id = a.paper_id and x.user_id = a.user_id and x.ranked
                           where q.paper_id = p_paper group by q.idx, q.topic order by 3, q.idx limit 1) h))
   where p.id = p_paper;
end;
$$;

/* ------------------------------------------------------------------ what the app reads */

-- One paper of one student: opened, handed in, received. Never a score: that waits for the results.
create or replace function public.mock_sit(p_user text, p_paper uuid)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('paper', s.paper_id, 'openedAt', s.opened_at, 'late', s.late, 'deadline', s.deadline, 'finishedAt', s.finished_at, 'receivedAt', s.received_at,
                            'ranked', not s.late and coalesce(s.received_at, s.saved_at) is not null and coalesce(s.received_at, s.saved_at) <= public.mock_until(k),
                            'answered', (select count(*) from public.mock_answers a where a.paper_id = s.paper_id and a.user_id = s.user_id and a.choice is not null),
                            'serverNow', now())
    from public.mock_sits s join public.mock_papers k on k.id = s.paper_id
   where s.paper_id = p_paper and s.user_id = p_user;
$$;

-- The next (or just finished) day of a course, with this student's seat and papers, or null when there is none.
create or replace function public.mock_home(p_user text, p_path text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', e.id, 'path', e.path, 'day', to_char(e.day, 'YYYY-MM-DD'), 'resultsAt', e.results_at, 'rankMin', e.rank_min, 'serverNow', now(),
    'papers', (select jsonb_agg(jsonb_build_object(
                 'id', k.id, 'subjectId', k.subject_id, 'subject', k.subject, 'subjectFr', k.subject_fr, 'startsAt', k.starts_at, 'minutes', k.minutes, 'doors', k.doors,
                 'answersUntil', public.mock_until(k),
                 'questions', (select count(*) from public.mock_questions q where q.paper_id = k.id),
                 -- How many sat it, once the results are out.
                 'sat', case when now() >= e.results_at then (select count(*) from public.mock_sits x where x.paper_id = k.id and not x.late and coalesce(x.received_at, x.saved_at) <= public.mock_until(k)) end) order by k.idx)
                 from public.mock_papers k where k.event_id = e.id),
    'seat', (select jsonb_build_object('seat', s.seat, 'papers', to_jsonb(s.papers), 'showName', s.show_name,
                                       'roomTaken', (select count(*) from public.mock_seats r where r.event_id = e.id and (r.seat - 1) / 50 = (s.seat - 1) / 50),
                                       'takenSeats', (select jsonb_agg((r.seat - 1) % 50 order by r.seat) from public.mock_seats r where r.event_id = e.id and (r.seat - 1) / 50 = (s.seat - 1) / 50))
               from public.mock_seats s where s.event_id = e.id and s.user_id = p_user),
    'sits', coalesce((select jsonb_agg(public.mock_sit(p_user, k.id) order by k.idx) from public.mock_papers k join public.mock_sits s on s.paper_id = k.id and s.user_id = p_user where k.event_id = e.id), '[]'::jsonb)
  )
    from public.mock_events e
   where e.path = p_path and e.status = 'open' and e.results_at + interval '21 days' > now()
     and exists (select 1 from public.mock_papers k where k.event_id = e.id)
   order by e.day, e.id
   limit 1;
$$;

/* ------------------------------------------------------------------ the seat */

-- Books a seat, or changes which papers it is for. {"ok": true} or {"error": ...}.
create or replace function public.mock_book(p_user text, p_event text, p_papers uuid[], p_show boolean)
returns jsonb
language plpgsql
as $$
declare
  wanted uuid[];
  mine public.mock_seats;
begin
  if p_user is null or length(p_user) < 4 or p_papers is null or cardinality(p_papers) not between 1 and 10 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  perform 1 from public.mock_events where id = p_event and status = 'open';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  -- One at a time, so seat numbers have no gap and no double.
  perform pg_advisory_xact_lock(hashtextextended('mock-seat:' || p_event, 0));
  select * into mine from public.mock_seats where event_id = p_event and user_id = p_user;
  -- Only papers of this day whose doors are still open can be added; the ones already booked stay as they were if asked for again.
  select array_agg(k.id order by k.idx) into wanted
    from public.mock_papers k
   where k.event_id = p_event and k.id = any (p_papers)
     and (now() < k.starts_at + make_interval(mins => k.doors) or k.id = any (coalesce(mine.papers, '{}')));
  if wanted is null then
    return jsonb_build_object('error', 'too_late');
  end if;
  -- A paper already opened cannot be taken off the ticket.
  select array_agg(id order by idx) into wanted
    from public.mock_papers k
   where k.event_id = p_event and (k.id = any (wanted) or exists (select 1 from public.mock_sits s where s.paper_id = k.id and s.user_id = p_user and not s.late));
  insert into public.mock_seats (event_id, user_id, seat, papers, show_name)
  values (p_event, p_user, coalesce((select max(seat) from public.mock_seats where event_id = p_event), 0) + 1, wanted, coalesce(p_show, false))
  on conflict (event_id, user_id) do update set papers = excluded.papers, show_name = excluded.show_name;
  return jsonb_build_object('ok', true);
end;
$$;

-- Gives the seat back. Not once a paper of the day has been opened.
create or replace function public.mock_cancel(p_user text, p_event text)
returns jsonb
language plpgsql
as $$
begin
  if exists (select 1 from public.mock_sits s join public.mock_papers k on k.id = s.paper_id where k.event_id = p_event and s.user_id = p_user) then
    return jsonb_build_object('error', 'too_late');
  end if;
  delete from public.mock_seats where event_id = p_event and user_id = p_user;
  return jsonb_build_object('ok', true);
end;
$$;

-- Changes only whether the first name may show in the top ten. Possible at any time, also after the results.
create or replace function public.mock_show_name(p_user text, p_event text, p_show boolean)
returns jsonb
language plpgsql
as $$
begin
  update public.mock_seats set show_name = coalesce(p_show, false) where event_id = p_event and user_id = p_user;
  return case when found then jsonb_build_object('ok', true) else jsonb_build_object('error', 'not_found') end;
end;
$$;

/* ------------------------------------------------------------------ the paper */

-- The questions of a paper WITHOUT their answers, and the key our server locks them with. For our server only: it must never pass
-- the key on from here (mock_open is what gives it to a student).
create or replace function public.mock_pack(p_user text, p_paper uuid)
returns jsonb
language plpgsql
stable
as $$
declare
  k public.mock_papers;
begin
  select p.* into k from public.mock_papers p join public.mock_events e on e.id = p.event_id where p.id = p_paper and e.status = 'open';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if not exists (select 1 from public.mock_seats s where s.event_id = k.event_id and s.user_id = p_user and k.id = any (s.papers))
     and now() < k.starts_at + make_interval(mins => k.minutes) then
    return jsonb_build_object('error', 'no_seat');
  end if;
  return jsonb_build_object('key', k.key, 'questions',
    (select jsonb_agg(jsonb_build_object('prompt', q.prompt, 'options', q.options, 'topic', q.topic) order by q.idx) from public.mock_questions q where q.paper_id = k.id));
end;
$$;

-- "I am in the waiting room." Returns how many students are.
create or replace function public.mock_wait(p_user text, p_paper uuid)
returns integer
language plpgsql
as $$
begin
  if not exists (select 1 from public.mock_papers k join public.mock_seats s on s.event_id = k.event_id and s.user_id = p_user and k.id = any (s.papers) where k.id = p_paper) then
    return 0;
  end if;
  insert into public.mock_waiting (paper_id, user_id) values (p_paper, p_user) on conflict (paper_id, user_id) do update set seen_at = now();
  return (select count(*)::integer from public.mock_waiting where paper_id = p_paper and seen_at > now() - interval '75 seconds');
end;
$$;

-- Opens the paper: gives the key and the time it ends. Opening again gives the same answer, with what was saved so far.
-- {"error": "early" | "doors_closed" | "no_seat" | "not_yet" | "not_found"}, or {"key", "sit", "answers"}.
create or replace function public.mock_open(p_user text, p_paper uuid, p_late boolean default false)
returns jsonb
language plpgsql
as $$
declare
  k public.mock_papers;
  ends timestamptz;
begin
  select p.* into k from public.mock_papers p join public.mock_events e on e.id = p.event_id where p.id = p_paper and e.status = 'open';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  ends := k.starts_at + make_interval(mins => k.minutes);
  if now() < k.starts_at then
    return jsonb_build_object('error', 'early');
  end if;
  if not exists (select 1 from public.mock_sits where paper_id = k.id and user_id = p_user) then
    if coalesce(p_late, false) then
      -- Only once everyone else has finished.
      if now() < ends then
        return jsonb_build_object('error', 'not_yet');
      end if;
      insert into public.mock_sits (paper_id, user_id, late, deadline) values (k.id, p_user, true, now() + make_interval(mins => k.minutes)) on conflict do nothing;
    else
      if now() > k.starts_at + make_interval(mins => k.doors) then
        return jsonb_build_object('error', 'doors_closed');
      end if;
      if not exists (select 1 from public.mock_seats s where s.event_id = k.event_id and s.user_id = p_user and k.id = any (s.papers)) then
        return jsonb_build_object('error', 'no_seat');
      end if;
      insert into public.mock_sits (paper_id, user_id, deadline) values (k.id, p_user, ends) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('key', k.key, 'sit', public.mock_sit(p_user, k.id),
    'answers', coalesce((select jsonb_agg(jsonb_build_object('idx', a.idx, 'choice', a.choice, 'seq', a.seq) order by a.idx) from public.mock_answers a where a.paper_id = k.id and a.user_id = p_user), '[]'::jsonb));
end;
$$;

-- Saves answers ([{idx, choice, seq, at}], `at` in milliseconds on the server's clock) and, with p_finished, hands the paper in.
-- An answer given after the end is dropped; one that only arrives late is kept. Nothing changes after a paper was handed in.
create or replace function public.mock_save(p_user text, p_paper uuid, p_answers jsonb, p_finished timestamptz default null)
returns jsonb
language plpgsql
as $$
declare
  s public.mock_sits;
begin
  select * into s from public.mock_sits where paper_id = p_paper and user_id = p_user for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if s.received_at is not null then
    return public.mock_sit(p_user, p_paper);
  end if;
  if p_answers is not null and jsonb_typeof(p_answers) = 'array' and jsonb_array_length(p_answers) > 0 then
    insert into public.mock_answers (paper_id, user_id, idx, choice, seq)
    select p_paper, p_user, x.idx, x.choice, x.seq
      from (select distinct on ((e ->> 'idx')::smallint) (e ->> 'idx')::smallint as idx, (e ->> 'choice')::smallint as choice, (e ->> 'seq')::integer as seq, (e ->> 'at')::numeric as at
              from jsonb_array_elements(p_answers) e order by (e ->> 'idx')::smallint, (e ->> 'seq')::integer desc) x
      join public.mock_questions q on q.paper_id = p_paper and q.idx = x.idx and (x.choice is null or x.choice < jsonb_array_length(q.options))
     where x.at <= extract(epoch from s.deadline) * 1000 + 30000
    on conflict (paper_id, user_id, idx) do update set choice = excluded.choice, seq = excluded.seq where excluded.seq > public.mock_answers.seq;
    -- A paper that was already marked (nothing came for it until after the results) is marked again, without a rank.
    update public.mock_sits set saved_at = now(), score = null, ranked = null where paper_id = p_paper and user_id = p_user;
  end if;
  if p_finished is not null then
    update public.mock_sits set finished_at = greatest(opened_at, least(p_finished, deadline, now())), received_at = now(), saved_at = coalesce(saved_at, now())
     where paper_id = p_paper and user_id = p_user;
  end if;
  return public.mock_sit(p_user, p_paper);
end;
$$;

/* ------------------------------------------------------------------ the results */

-- One student's result in one paper, once the results hour has passed. {"error": "not_yet" | "none"} before that or when it was not sat.
create or replace function public.mock_result(p_user text, p_paper uuid)
returns jsonb
language plpgsql
as $$
declare
  k public.mock_papers;
  e public.mock_events;
  s public.mock_sits;
  total integer;
  enough boolean;
  has_rank boolean;
begin
  select * into k from public.mock_papers where id = p_paper;
  select * into e from public.mock_events where id = k.event_id;
  select * into s from public.mock_sits where paper_id = p_paper and user_id = p_user;
  if s.paper_id is null then
    return jsonb_build_object('error', 'none');
  end if;
  if now() < e.results_at or (s.received_at is null and now() < s.deadline) then
    return jsonb_build_object('error', 'not_yet', 'resultsAt', e.results_at);
  end if;
  perform public.mock_mark(p_paper);
  select * into k from public.mock_papers where id = p_paper;
  select * into s from public.mock_sits where paper_id = p_paper and user_id = p_user;
  total := (k.stats ->> 'total')::integer;
  enough := total >= e.rank_min;
  has_rank := s.ranked and enough;
  return jsonb_build_object(
    'paper', k.id, 'event', e.id, 'subjectId', k.subject_id, 'subject', k.subject, 'subjectFr', k.subject_fr, 'day', to_char(e.day, 'YYYY-MM-DD'), 'path', e.path,
    'score', s.score, 'max', (select count(*) from public.mock_questions q where q.paper_id = p_paper), 'late', s.late, 'inTime', s.ranked, 'enough', enough, 'rankMin', e.rank_min, 'students', total,
    'rank', case when has_rank then 1 + (select count(*) from public.mock_sits x where x.paper_id = p_paper and x.ranked and x.score > s.score) end,
    'betterThan', case when has_rank then (100 * (select count(*) from public.mock_sits x where x.paper_id = p_paper and x.ranked and x.score < s.score) / total)::integer end,
    'topics', (select jsonb_agg(jsonb_build_object('topic', t.topic, 'right', t.r, 'total', t.n) order by t.r::numeric / t.n desc, t.topic)
                 from (select q.topic, count(*)::integer as n, count(*) filter (where a.choice = q.correct)::integer as r
                         from public.mock_questions q left join public.mock_answers a on a.paper_id = q.paper_id and a.idx = q.idx and a.user_id = p_user
                        where q.paper_id = p_paper group by q.topic) t),
    'wrong', coalesce((select jsonb_agg(jsonb_build_object('idx', q.idx, 'prompt', q.prompt, 'options', q.options, 'choice', a.choice, 'correct', q.correct, 'topic', q.topic, 'explanation', q.explanation) order by q.idx)
                 from public.mock_questions q left join public.mock_answers a on a.paper_id = q.paper_id and a.idx = q.idx and a.user_id = p_user
                where q.paper_id = p_paper and a.choice is distinct from q.correct), '[]'::jsonb),
    -- How everyone did: only with enough students that nobody can be picked out.
    'everyone', case when enough then (k.stats - 'total') || jsonb_build_object('top',
      (select jsonb_agg(jsonb_build_object('score', y.score, 'mine', y.user_id = p_user,
                                           'name', case when y.show_name then public.invite_name(y.user_id) end,
                                           'avatar', case when y.show_name then public.forum_avatar(y.user_id) end) order by y.score desc, y.received_at, y.user_id)
         from (select x.user_id, x.score, x.received_at, coalesce(st.show_name, false) as show_name
                 from public.mock_sits x left join public.mock_seats st on st.event_id = e.id and st.user_id = x.user_id
                where x.paper_id = p_paper and x.ranked order by x.score desc, x.received_at, x.user_id limit 10) y)) end
  );
end;
$$;

-- The envelope's XP, once per paper and account: true for the opening that came first. Asking again with the same token (a reply
-- that got lost on the way) says the same.
create or replace function public.mock_claim(p_user text, p_paper uuid, p_token text)
returns boolean
language plpgsql
as $$
declare
  first text;
begin
  if p_token is null or length(p_token) not between 8 and 64 then
    return false;
  end if;
  update public.mock_sits set claim = coalesce(claim, p_token) where paper_id = p_paper and user_id = p_user and score is not null returning claim into first;
  return coalesce(first = p_token, false);
end;
$$;

/* ------------------------------------------------------------------ account deletion */

create or replace function public.mock_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.mock_sits where user_id = p_user;
  get diagnostics n = row_count;
  delete from public.mock_seats where user_id = p_user;
  delete from public.mock_waiting where user_id = p_user;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.mock_events, public.mock_papers, public.mock_questions, public.mock_seats, public.mock_sits, public.mock_answers, public.mock_waiting from anon, authenticated;
    revoke all on function public.mock_load(jsonb) from public, anon, authenticated;
    revoke all on function public.mock_until(public.mock_papers) from public, anon, authenticated;
    revoke all on function public.mock_mark(uuid) from public, anon, authenticated;
    revoke all on function public.mock_sit(text, uuid) from public, anon, authenticated;
    revoke all on function public.mock_home(text, text) from public, anon, authenticated;
    revoke all on function public.mock_book(text, text, uuid[], boolean) from public, anon, authenticated;
    revoke all on function public.mock_cancel(text, text) from public, anon, authenticated;
    revoke all on function public.mock_show_name(text, text, boolean) from public, anon, authenticated;
    revoke all on function public.mock_pack(text, uuid) from public, anon, authenticated;
    revoke all on function public.mock_wait(text, uuid) from public, anon, authenticated;
    revoke all on function public.mock_open(text, uuid, boolean) from public, anon, authenticated;
    revoke all on function public.mock_save(text, uuid, jsonb, timestamptz) from public, anon, authenticated;
    revoke all on function public.mock_result(text, uuid) from public, anon, authenticated;
    revoke all on function public.mock_claim(text, uuid, text) from public, anon, authenticated;
    revoke all on function public.mock_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0033_study_room_desks.sql */

-- Study Room redesign (canvas "BoshPlus Study Room redesign"): each student sits at a desk with their own avatar, and a cheer
-- can be sent to one desk instead of to everybody.
--
-- * The avatar is the picture the student chose in the app (an id such as "scholar", from a fixed set of drawings, never a
--   photo). It is read from their synced profile when the room is read, so nothing new is stored.
-- * `seat` is a random id for one student's stay in one room. It lets a phone say "this desk" without ever learning whose
--   account it is; leaving and joining again gives a new one.
--
-- Run this after 0007_study_rooms.sql. Safe to run more than once, and an app or server from before it keeps working.

alter table public.study_room_members add column if not exists seat uuid not null default gen_random_uuid();
-- Who the last cheer was for (a seat in the same room), or null when it was for everybody.
alter table public.study_room_members add column if not exists cheer_seat uuid;

-- The room as one student sees it: as in 0007, and now each member's avatar and seat, and who their cheer was for.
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
           'avatar', case when (pf.data ->> 'avatar') ~ '^[a-z0-9-]{1,40}$' then pf.data ->> 'avatar' end,
           'seat', m.seat,
           'totalXp', case when (pr.data ->> 'totalXp') ~ '^[0-9]{1,12}$' then (pr.data ->> 'totalXp')::bigint else 0 end,
           'here', m.last_seen > now() - interval '60 seconds',
           'you', m.user_id = p_user,
           'owner', m.user_id = r.owner_id,
           'cheer', case when m.cheer_at > now() - interval '15 seconds' then m.cheer else null end,
           'cheerAt', case when m.cheer_at > now() - interval '15 seconds' then m.cheer_at else null end,
           'cheerSeat', case when m.cheer_at > now() - interval '15 seconds' then m.cheer_seat else null end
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

-- A preset cheer, for everybody or for one desk. The old three-argument version goes: with both, a call without a seat could
-- mean either of them. A server from before this migration still works, because the seat may be left out.
drop function if exists public.room_cheer(text, uuid, text);
create or replace function public.room_cheer(p_user text, p_room uuid, p_kind text, p_seat uuid default null)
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
  -- The friend has just left (or it is not a desk of this room, or their own): nothing is sent, and the answer shows who is here.
  if p_seat is not null and not exists (select 1 from public.study_room_members where room_id = p_room and seat = p_seat and user_id <> p_user) then
    return public.room_snapshot(p_room, p_user);
  end if;
  update public.study_room_members
     set cheer = p_kind, cheer_at = now(), cheer_seat = p_seat, last_seen = now()
   where room_id = p_room and user_id = p_user
     and (cheer_at is null or cheer_at < now() - interval '3 seconds');
  return public.room_snapshot(p_room, p_user);
end;
$$;

-- Lets the setup check see that this migration was run, without changing anything.
create or replace function public.study_room_desks_ready()
returns boolean
language sql
stable
as $$
  select true;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.room_snapshot(uuid, text) from public, anon, authenticated;
    revoke all on function public.room_cheer(text, uuid, text, uuid) from public, anon, authenticated;
    revoke all on function public.study_room_desks_ready() from public, anon, authenticated;
  end if;
end;
$$;

/* ================================================================== 0034_quiz_most_improved.sql */

-- Quiz Battles: the "Most improved" award.
--
-- One new award at the end of a game, for the student who climbed the most places:
--   most_improved  in a game of three or more, the biggest climb from the lowest place held after any question to the final
--                  place, of two places or more. One student only: on a draw, the one who ended higher. Not for a student who
--                  left before the end.
-- It pays 10 coins, like every other award. Only `qr_finish` changes (the rest of it is as 0016 made it), so this file can be
-- run again at any time. Run it after the server that knows the award is live; an older server simply does not show it.

create or replace function public.qr_finish(p_room uuid) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  n_players integer;
  ach record;
  member record;
  limit_ms integer;
begin
  select * into r from public.quiz_rooms where id = p_room;
  limit_ms := r.time_per_question * 1000;
  update public.quiz_rooms
     set status = 'finished', phase_ends_at = null, updated_at = now(), expires_at = greatest(expires_at, now() + interval '2 hours')
   where id = p_room;

  insert into public.quiz_room_results (session_id, user_id, pid, rank, score, correct, wrong, unanswered, accuracy, avg_ms, longest_streak, team, left_early)
  select r.session_id, p.user_id, p.id, coalesce(p.rank, 1), p.score, p.correct_count, p.wrong_count, p.unanswered_count,
         case when asked.n > 0 then round(100.0 * p.correct_count / asked.n)::integer else 0 end,
         case when asked.n > 0 then (p.total_response_ms / asked.n)::integer else 0 end,
         p.longest_streak, case when r.mode = 'teams' then p.team end, p.status <> 'active'
    from public.quiz_room_players p
    join lateral (select count(*)::integer as n from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = p.user_id) asked on true
   where p.room_id = p_room and p.role in ('host', 'player') and asked.n > 0
  on conflict do nothing;

  select count(*)::integer into n_players from public.quiz_room_results where session_id = r.session_id;

  -- Awards.
  with base as (
    select res.user_id, res.correct, res.accuracy, res.longest_streak,
           (select coalesce(avg(an.response_ms), 0) from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id and an.correct) as avg_correct_ms,
           (select count(*) from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id) as asked
      from public.quiz_room_results res where res.session_id = r.session_id
  ),
  speedy as (select * from base where correct >= greatest(3, ceil(asked / 2.0)) and avg_correct_ms < limit_ms / 2.0),
  -- The lowest place each student was in after any question, against where they ended.
  climbed as (
    select res.user_id
      from public.quiz_room_results res
      join lateral (select max(an.rank_after) as lowest from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id) w on true
     where res.session_id = r.session_id and n_players >= 3 and not res.left_early and w.lowest - res.rank >= 2
     order by w.lowest - res.rank desc, res.rank, res.score desc, res.pid
     limit 1
  ),
  awarded as (
    select b.user_id, array_remove(array[
             case when exists (select 1 from speedy s where s.user_id = b.user_id) and (select min(avg_correct_ms) from speedy) = (select avg_correct_ms from speedy s where s.user_id = b.user_id) then 'speed_demon' end,
             case when b.accuracy >= 80 and b.accuracy = (select max(accuracy) from base) then 'brain_master' end,
             case when b.longest_streak >= 5 and b.longest_streak = (select max(longest_streak) from base) then 'unstoppable' end,
             case when b.asked >= 5 and b.correct = b.asked then 'sharp_shooter' end,
             case when b.user_id = (select user_id from climbed) then 'most_improved' end
           ], null) as list
      from base b
  )
  update public.quiz_room_results res set awards = awarded.list from awarded where res.session_id = r.session_id and res.user_id = awarded.user_id;

  -- The winning team (none on a draw).
  if r.mode = 'teams' then
    update public.quiz_room_sessions set winner_team = (
      select case when sum(score) filter (where team = 'red') > coalesce(sum(score) filter (where team = 'blue'), 0) then 'red'
                  when sum(score) filter (where team = 'blue') > coalesce(sum(score) filter (where team = 'red'), 0) then 'blue' end
        from public.quiz_room_results where session_id = r.session_id)
     where id = r.session_id;
  end if;
  update public.quiz_room_sessions set status = 'finished', finished_at = now() where id = r.session_id;

  -- Rewards for the game.
  insert into public.quiz_room_rewards (user_id, session_id, kind, xp, coins, answered, correct, level)
  select res.user_id, r.session_id, 'game',
         10 + 2 * res.correct + case when n_players >= 2 then case res.rank when 1 then 15 when 2 then 10 when 3 then 5 else 0 end else 0 end,
         5 + case when n_players >= 2 then case res.rank when 1 then 25 when 2 then 15 when 3 then 10 else 0 end else 0 end + 10 * coalesce(array_length(res.awards, 1), 0),
         res.correct + res.wrong + res.unanswered, res.correct, r.level
    from public.quiz_room_results res where res.session_id = r.session_id
  on conflict do nothing;

  -- Achievements, each paid once ever.
  for member in select res.*, pl.country from public.quiz_room_results res left join public.quiz_room_players pl on pl.id = res.pid where res.session_id = r.session_id loop
    for ach in
      select k from (values
        ('champion', member.rank = 1 and n_players >= 2),
        ('hot_streak', member.longest_streak >= 10),
        ('global_learner', member.country is not null and exists (
           select 1 from public.quiz_room_results o join public.quiz_room_players op on op.id = o.pid
            where o.session_id = r.session_id and o.user_id <> member.user_id and op.country is not null and op.country <> member.country)),
        ('social_scholar', (select count(*) from public.quiz_room_results mine
                             where mine.user_id = member.user_id
                               and (select count(*) from public.quiz_room_results o where o.session_id = mine.session_id) >= 2) >= 5),
        ('quiz_warrior', (select count(*) from public.quiz_room_results mine where mine.user_id = member.user_id) >= 10)
      ) as t(k, earned)
      where earned
    loop
      insert into public.quiz_room_achievements (user_id, kind, session_id) values (member.user_id, ach.k, r.session_id) on conflict do nothing;
      if found then
        insert into public.quiz_room_rewards (user_id, session_id, kind, xp, coins, level) values (member.user_id, r.session_id, 'achievement:' || ach.k, 25, 50, r.level)
        on conflict do nothing;
      end if;
    end loop;
  end loop;

  perform public.qr_emit(p_room, 'room_finished', jsonb_build_object('sessionId', r.session_id));
end;
$$;

-- Lets the setup check see that this migration was run, without changing anything.
create or replace function public.quiz_most_improved_ready()
returns boolean
language sql
stable
as $$
  select true;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.qr_finish(uuid) from public, anon, authenticated;
    revoke all on function public.quiz_most_improved_ready() from public, anon, authenticated;
  end if;
end;
$$;
