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
