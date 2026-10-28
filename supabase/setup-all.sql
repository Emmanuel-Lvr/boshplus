-- BoshPlus: the whole database setup in one file (migrations 0001 to 0015, in order).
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
