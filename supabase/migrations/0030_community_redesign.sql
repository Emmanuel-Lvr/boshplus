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
