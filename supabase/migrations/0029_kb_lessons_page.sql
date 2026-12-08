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
