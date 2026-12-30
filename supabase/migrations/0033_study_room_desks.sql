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
