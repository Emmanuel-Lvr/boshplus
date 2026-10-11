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
