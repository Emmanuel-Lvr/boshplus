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
