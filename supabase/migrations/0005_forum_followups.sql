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
