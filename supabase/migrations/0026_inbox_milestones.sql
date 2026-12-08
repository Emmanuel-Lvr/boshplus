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
