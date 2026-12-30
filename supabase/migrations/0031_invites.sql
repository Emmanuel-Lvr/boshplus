-- BoshPlus "Invite a friend": both students get 3 days of Premium once the friend finishes a first lesson.
--
-- Run this once in the Supabase SQL editor, after 0030_community_redesign.sql. It can be run again safely.
--
-- The rules, all decided here and never on the phone:
--   * Every student has one code, like ADA-7K2M (stored without the dash).
--   * A code works for new accounts only: nothing finished yet, one code per account, and one per phone.
--   * The days are added when the friend's first finished lesson reaches the account (a trigger on their synced progress), to
--     both students, at the end of any Premium they already have.
--   * An inviter is rewarded for at most 5 friends in a month (Cameroon time); later friends still get their own 3 days.
--     The fifth friend of a month gives the gold picture frame, for good.
--   * The week after, both see which days they each studied. 5 days together gives each of them XP, once.
--   * Friends can only send three ready-made cheers, one a day. There is no free text anywhere.
--
-- Useful for the owner:   select public.invite_state('user_2abc...');

do $$
begin
  if to_regclass('public.user_data') is null or to_regclass('public.entitlements') is null or to_regclass('public.notifications') is null
     or to_regprocedure('public.forum_avatar(text)') is null then
    raise exception 'Run the earlier migrations first (this one needs 0001, 0004, 0009 and 0030).';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

create table if not exists public.invite_codes (
  user_id    text        primary key check (length(user_id) between 4 and 128),
  -- Three letters of the first name and four random characters, without the ones that look alike (0 O 1 I L).
  code       text        not null unique check (code ~ '^[A-Z]{3}[2-9A-HJKMNP-Z]{4}$'),
  -- Set when five friends in one month earned the gold frame.
  gold_at    timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.invites (
  id            uuid        primary key default gen_random_uuid(),
  -- Null once that student deleted their account: the other one keeps what they earned.
  inviter       text        check (inviter is null or length(inviter) between 4 and 128),
  friend        text        unique check (friend is null or length(friend) between 4 and 128),
  status        text        not null default 'waiting' check (status in ('waiting', 'done')),
  -- Whether the inviter got their days (not when they already had five rewards that month).
  inviter_paid  boolean     not null default false,
  joined_at     timestamptz not null default now(),
  done_at       timestamptz,
  -- When each of them took the XP of the shared week.
  inviter_xp_at timestamptz,
  friend_xp_at  timestamptz,
  check (inviter is null or friend is null or inviter <> friend)
);
create index if not exists invites_inviter on public.invites (inviter, joined_at desc);

-- Phones that already used a code (the app's random install id, nothing about the student), so one phone cannot collect rewards.
create table if not exists public.invite_devices (
  device  text        primary key check (length(device) between 8 and 80),
  used_at timestamptz not null default now()
);

create table if not exists public.invite_cheers (
  invite_id  uuid        not null references public.invites (id) on delete cascade,
  from_user  text        not null,
  day        date        not null,
  -- 1 "You can do it", 2 "Join me now", 3 "Nice work".
  kind       smallint    not null check (kind between 1 and 3),
  created_at timestamptz not null default now(),
  primary key (invite_id, from_user, day)
);

alter table public.invite_codes enable row level security;
alter table public.invites enable row level security;
alter table public.invite_devices enable row level security;
alter table public.invite_cheers enable row level security;

-- Premium can now also come from an invitation.
do $$
declare
  c record;
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.entitlements'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''invite''%') then
    return;
  end if;
  for c in select conname from pg_constraint where conrelid = 'public.entitlements'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''payment''%' loop
    execute format('alter table public.entitlements drop constraint %I', c.conname);
  end loop;
  alter table public.entitlements add constraint entitlements_source_check check (source in ('manual', 'payment', 'invite'));
end;
$$;

-- And the inbox can hold one more kind:   invite   subject = joined | done | cheer   body = the cheer's number, or ''
do $$
declare
  c record;
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''invite''%') then
    return;
  end if;
  for c in select conname from pg_constraint where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''announcement''%' loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
  alter table public.notifications add constraint notifications_kind_check
    check (kind in ('reply', 'answer', 'like', 'announcement', 'badge', 'goal', 'league', 'invite'));
end;
$$;

/* ------------------------------------------------------------------ small helpers */

-- The date in Cameroon (WAT, one hour ahead of UTC all year).
create or replace function public.invite_day(p_at timestamptz)
returns date
language sql
immutable
as $$
  select ((p_at at time zone 'UTC') + interval '1 hour')::date;
$$;

-- The student's first name as they typed it in the app, or null.
create or replace function public.invite_name(p_user text)
returns text
language sql
stable
as $$
  select nullif(left(split_part(btrim(coalesce(d.data ->> 'name', '')), ' ', 1), 40), '')
    from public.user_data d
   where d.user_id = p_user and d.key = 'profile';
$$;

-- Whether the student did anything on that day, from what the app syncs.
create or replace function public.invite_studied(p_user text, p_day date)
returns boolean
language sql
stable
as $$
  select coalesce((
    select case when jsonb_typeof(x.v -> 'xp') = 'number' then (x.v ->> 'xp')::numeric > 0 else false end
        or case when jsonb_typeof(x.v -> 'lessons') = 'number' then (x.v ->> 'lessons')::numeric > 0 else false end
      from (select d.data -> 'daily' -> to_char(p_day, 'YYYY-MM-DD') as v
              from public.user_data d where d.user_id = p_user and d.key = 'progress') x
     where jsonb_typeof(x.v) = 'object'), false);
$$;

-- An account is new while no lesson is finished on it and it has no study older than a week.
create or replace function public.invite_is_new(p_user text)
returns boolean
language sql
stable
as $$
  select not exists (
    select 1 from public.user_data d
     where d.user_id = p_user and d.key = 'progress'
       and ((jsonb_typeof(d.data -> 'lessonsDone') = 'array' and jsonb_array_length(d.data -> 'lessonsDone') > 0)
         or (jsonb_typeof(d.data -> 'daily') = 'object'
             and exists (select 1 from jsonb_object_keys(d.data -> 'daily') k where k < to_char(public.invite_day(now()) - 7, 'YYYY-MM-DD')))));
$$;

-- The student's code, made the first time it is asked for.
create or replace function public.invite_code(p_user text)
returns text
language plpgsql
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  head text;
  try text;
  found_code text;
begin
  select code into found_code from public.invite_codes where user_id = p_user;
  if found then
    return found_code;
  end if;
  head := upper(translate(coalesce(public.invite_name(p_user), ''), 'àâäáãåçèéêëìíîïñòóôöõùúûüÿÀÂÄÁÃÅÇÈÉÊËÌÍÎÏÑÒÓÔÖÕÙÚÛÜŸ', 'aaaaaaceeeeiiiinooooouuuuyAAAAAACEEEEIIIINOOOOOUUUUY'));
  head := left(regexp_replace(head, '[^A-Z]', '', 'g'), 3);
  -- No name yet, a very short one, or three letters that read badly on their own in English or French.
  if length(head) < 3 or head in ('ASS', 'SEX', 'KKK', 'CON', 'CUL', 'PUT', 'FUC', 'FUK', 'TIT', 'NAZ', 'STU') then
    head := 'BSH';
  end if;
  loop
    try := head;
    for i in 1..4 loop
      try := try || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    end loop;
    begin
      insert into public.invite_codes (user_id, code) values (p_user, try) on conflict (user_id) do nothing;
      select code into found_code from public.invite_codes where user_id = p_user;
      return found_code;
    exception when unique_violation then
      -- Somebody has that code already: draw again.
      null;
    end;
  end loop;
end;
$$;

-- How many friends this student has been rewarded for in the month of p_at.
create or replace function public.invite_month_count(p_user text, p_at timestamptz default now())
returns integer
language sql
stable
as $$
  select count(*)::integer from public.invites
   where inviter = p_user and inviter_paid and date_trunc('month', public.invite_day(done_at)) = date_trunc('month', public.invite_day(p_at));
$$;

/* ------------------------------------------------------------------ joining */

-- Whose code is this? {name, avatar} or null. Shown before the friend takes the gift.
create or replace function public.invite_lookup(p_code text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('name', public.invite_name(c.user_id), 'avatar', public.forum_avatar(c.user_id))
    from public.invite_codes c
   where c.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- A new student takes a friend's gift. {"ok": true} or {"error": "unknown" | "own" | "not_new"}.
create or replace function public.invite_redeem(p_user text, p_code text, p_device text)
returns jsonb
language plpgsql
as $$
declare
  owner text;
  mine public.invites;
begin
  if p_user is null or length(p_user) < 4 or p_device is null or length(p_device) not between 8 and 80 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('invite:' || p_user, 0));
  select user_id into owner from public.invite_codes where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if owner is null then
    return jsonb_build_object('error', 'unknown');
  end if;
  if owner = p_user then
    return jsonb_build_object('error', 'own');
  end if;
  select * into mine from public.invites where friend = p_user;
  if found then
    -- Asked twice (a lost reply): the same answer.
    return case when mine.inviter = owner then jsonb_build_object('ok', true) else jsonb_build_object('error', 'not_new') end;
  end if;
  if not public.invite_is_new(p_user) then
    return jsonb_build_object('error', 'not_new');
  end if;
  insert into public.invite_devices (device) values (p_device) on conflict (device) do nothing;
  if not found then
    return jsonb_build_object('error', 'not_new');
  end if;
  insert into public.invites (inviter, friend) values (owner, p_user) returning * into mine;
  perform public.notif_push(owner, 'invite', public.invite_name(p_user), 'joined', '', null, null, 'invite:joined:' || mine.id);
  return jsonb_build_object('ok', true);
end;
$$;

/* ------------------------------------------------------------------ the reward */

-- Three more days, without hiding that a student's Premium was paid for.
create or replace function public.invite_grant(p_user text)
returns void
language plpgsql
as $$
declare
  src text;
begin
  select source into src from public.entitlements where user_id = p_user and (expires_at is null or expires_at > now());
  perform public.entitlement_grant(p_user, 3, coalesce(src, 'invite'), null);
end;
$$;

-- The friend finished a first lesson: both get their days. Safe to call again; it only ever pays once.
create or replace function public.invite_complete(p_friend text)
returns boolean
language plpgsql
as $$
declare
  i public.invites;
  before_now integer;
begin
  select * into i from public.invites where friend = p_friend and status = 'waiting' for update;
  if not found then
    return false;
  end if;
  perform public.invite_grant(p_friend);
  if i.inviter is not null then
    -- One at a time per inviter, so two friends finishing together cannot both be the fifth.
    perform pg_advisory_xact_lock(hashtextextended('invite-pay:' || i.inviter, 0));
    before_now := public.invite_month_count(i.inviter);
    if before_now < 5 then
      perform public.invite_grant(i.inviter);
      i.inviter_paid := true;
      if before_now = 4 then
        update public.invite_codes set gold_at = coalesce(gold_at, now()) where user_id = i.inviter;
      end if;
    end if;
    perform public.notif_push(i.inviter, 'invite', public.invite_name(p_friend), 'done', case when i.inviter_paid then '3' else '' end, null, null, 'invite:done:' || i.id);
  end if;
  update public.invites set status = 'done', done_at = now(), inviter_paid = i.inviter_paid where id = i.id;
  return true;
end;
$$;

-- Progress reaching the account is what proves the lesson. Whatever goes wrong here must never stop a student's work from being saved.
create or replace function public.invite_on_progress()
returns trigger
language plpgsql
as $$
begin
  if jsonb_typeof(new.data -> 'lessonsDone') = 'array' and jsonb_array_length(new.data -> 'lessonsDone') > 0
     and exists (select 1 from public.invites where friend = new.user_id and status = 'waiting') then
    begin
      perform public.invite_complete(new.user_id);
    exception when others then
      raise warning 'invite_complete failed: %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists invite_progress on public.user_data;
create trigger invite_progress after insert or update on public.user_data
  for each row when (new.key = 'progress') execute function public.invite_on_progress();

/* ------------------------------------------------------------------ the week together */

-- The seven days after the gift opened, for one of the two: which days each studied, and what has been sent and taken.
create or replace function public.invite_week(i public.invites, p_user text)
returns jsonb
language sql
stable
as $$
  with who as (select case when i.inviter = p_user then i.friend else i.inviter end as other, public.invite_day(i.done_at) as first),
       days as (select who.first + n as day, public.invite_studied(p_user, who.first + n) as you, public.invite_studied(who.other, who.first + n) as friend
                  from who, generate_series(0, 6) n)
  select jsonb_build_object(
    'id', i.id,
    'name', public.invite_name(who.other),
    'avatar', public.forum_avatar(who.other),
    'start', to_char(who.first, 'YYYY-MM-DD'),
    'days', (select jsonb_agg(jsonb_build_object('day', to_char(day, 'YYYY-MM-DD'), 'you', you, 'friend', friend) order by day) from days),
    'shared', (select count(*) from days where you and friend),
    'claimed', case when i.inviter = p_user then i.inviter_xp_at is not null else i.friend_xp_at is not null end,
    'cheered', exists (select 1 from public.invite_cheers c where c.invite_id = i.id and c.from_user = p_user and c.day = public.invite_day(now())),
    'cheer', (select c.kind from public.invite_cheers c where c.invite_id = i.id and c.from_user = who.other and c.day >= public.invite_day(now()) - 1 order by c.created_at desc limit 1)
  ) from who;
$$;

-- Everything the invite screens show for this student.
create or replace function public.invite_state(p_user text)
returns jsonb
language plpgsql
as $$
declare
  my_code text := public.invite_code(p_user);
  today date := public.invite_day(now());
  gift public.invites;
begin
  select * into gift from public.invites where friend = p_user;
  return jsonb_build_object(
    'code', my_code,
    'month', public.invite_month_count(p_user),
    'limit', 5,
    'resets', to_char(date_trunc('month', today) + interval '1 month', 'YYYY-MM-DD'),
    'gold', exists (select 1 from public.invite_codes where user_id = p_user and gold_at is not null),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'name', public.invite_name(x.friend), 'avatar', public.forum_avatar(x.friend), 'status', x.status, 'paid', x.inviter_paid,
               'joinedAt', x.joined_at, 'doneAt', x.done_at,
               'cheered', exists (select 1 from public.invite_cheers c where c.invite_id = x.id and c.from_user = p_user and c.day = today))
             order by x.joined_at)
        from (select * from public.invites where inviter = p_user and friend is not null order by joined_at desc limit 30) x), '[]'::jsonb),
    'gift', case when gift.id is null then null else jsonb_build_object(
      'id', gift.id, 'name', public.invite_name(gift.inviter), 'avatar', public.forum_avatar(gift.inviter), 'status', gift.status, 'joinedAt', gift.joined_at, 'doneAt', gift.done_at) end,
    'canEnter', gift.id is null and public.invite_is_new(p_user),
    'weeks', coalesce((
      select jsonb_agg(public.invite_week(w, p_user) order by w.done_at desc)
        from (select * from public.invites
               where status = 'done' and p_user in (inviter, friend) and inviter is not null and friend is not null and public.invite_day(done_at) > today - 14
               order by done_at desc limit 6) w), '[]'::jsonb)
  );
end;
$$;

-- One ready-made cheer a day. {"ok": true} or {"error": ...}.
create or replace function public.invite_cheer(p_user text, p_invite uuid, p_kind integer)
returns jsonb
language plpgsql
as $$
declare
  i public.invites;
  other text;
  today date := public.invite_day(now());
begin
  if p_kind is null or p_kind not between 1 and 3 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  select * into i from public.invites where id = p_invite and p_user in (inviter, friend);
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  other := case when i.inviter = p_user then i.friend else i.inviter end;
  if other is null then
    return jsonb_build_object('error', 'not_found');
  end if;
  insert into public.invite_cheers (invite_id, from_user, day, kind) values (i.id, p_user, today, p_kind) on conflict do nothing;
  if found then
    perform public.notif_push(other, 'invite', public.invite_name(p_user), 'cheer', p_kind::text, null, null, 'invite:cheer:' || i.id || ':' || md5(p_user) || ':' || today);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- The XP for five days together. The number of XP the first time, 0 after that (or when it is not earned).
create or replace function public.invite_claim_week(p_user text, p_invite uuid)
returns integer
language plpgsql
as $$
declare
  i public.invites;
begin
  select * into i from public.invites where id = p_invite and status = 'done' and p_user in (inviter, friend) for update;
  if not found or i.inviter is null or i.friend is null or ((public.invite_week(i, p_user)) ->> 'shared')::integer < 5 then
    return 0;
  end if;
  if i.inviter = p_user then
    update public.invites set inviter_xp_at = now() where id = i.id and inviter_xp_at is null;
  else
    update public.invites set friend_xp_at = now() where id = i.id and friend_xp_at is null;
  end if;
  return case when found then 50 else 0 end;
end;
$$;

/* ------------------------------------------------------------------ account deletion */

-- The student disappears from every invitation; the other one keeps the days they were given.
create or replace function public.invite_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
  m integer;
begin
  delete from public.invite_cheers where from_user = p_user;
  delete from public.invites where friend = p_user and status = 'waiting';
  get diagnostics n = row_count;
  update public.invites set friend = case when friend = p_user then null else friend end, inviter = case when inviter = p_user then null else inviter end
   where p_user in (friend, inviter);
  get diagnostics m = row_count;
  delete from public.invites where friend is null and inviter is null;
  delete from public.invite_codes where user_id = p_user;
  return n + m;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.invite_codes, public.invites, public.invite_devices, public.invite_cheers from anon, authenticated;
    revoke all on function public.invite_day(timestamptz) from public, anon, authenticated;
    revoke all on function public.invite_name(text) from public, anon, authenticated;
    revoke all on function public.invite_studied(text, date) from public, anon, authenticated;
    revoke all on function public.invite_is_new(text) from public, anon, authenticated;
    revoke all on function public.invite_code(text) from public, anon, authenticated;
    revoke all on function public.invite_month_count(text, timestamptz) from public, anon, authenticated;
    revoke all on function public.invite_lookup(text) from public, anon, authenticated;
    revoke all on function public.invite_redeem(text, text, text) from public, anon, authenticated;
    revoke all on function public.invite_grant(text) from public, anon, authenticated;
    revoke all on function public.invite_complete(text) from public, anon, authenticated;
    revoke all on function public.invite_on_progress() from public, anon, authenticated;
    revoke all on function public.invite_week(public.invites, text) from public, anon, authenticated;
    revoke all on function public.invite_state(text) from public, anon, authenticated;
    revoke all on function public.invite_cheer(text, uuid, integer) from public, anon, authenticated;
    revoke all on function public.invite_claim_week(text, uuid) from public, anon, authenticated;
    revoke all on function public.invite_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;
