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
