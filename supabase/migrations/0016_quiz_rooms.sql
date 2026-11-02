-- BoshPlus Study Rooms, quiz battles: students answer the same questions at the same time and see a live leaderboard.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql (it reads names and pictures from public.user_data).
-- It can be run again safely. It sits beside the focus-timer rooms of 0007 and does not change them.
--
-- HOW IT STAYS FAIR WITHOUT A GAME SERVER
--   There is no long-running process. Every call (a phone polling the room, an answer, a host action) first runs
--   `qr_advance`, which locks the room's row and moves the game on from the times stored in it:
--
--       waiting -> countdown (3, 2, 1, GO) -> question -> locked -> results -> next -> question ... -> finished
--
--   A question is scored when it moves from locked to results (the reveal), so nothing on screen changes while answers
--   are locked.
--
--   (spec names: WAITING, COUNTDOWN, QUESTION_ACTIVE, ANSWER_LOCKED, QUESTION_RESULTS, NEXT_QUESTION, FINISHED; a room can
--   also be `closed`: ended by its host, abandoned, or left without a host). Each phase ends at a time worked out from the
--   previous phase's end, never from when somebody happened to poll, so a slow phone or a gap in polling changes nothing:
--   the next call catches the room up exactly. The phone's clock is never used: answers are timed with the database's
--   `now()` against the question's stored start, and every answer the app receives carries the server's clock.
--
--   The row lock also makes the races safe: two students taking the last place, two answers from one phone, an answer
--   arriving as the question closes. Answers are unique per (session, question, student) in the table itself.
--
-- WHAT A STUDENT CAN SEE
--   `qr_snapshot` is the only thing that leaves the database for a student. It never carries an account id (players are
--   named by a per-room `pid`), never anybody's answer before the reveal, and never the correct answer before the reveal.
--   A country flag is only there when that student chose to share it. No email, phone or location is stored here at all.
--
-- Only our own server (src/app/api/study-rooms+api.ts, with the Supabase secret key) calls these functions. It checks the
-- caller's Clerk token and passes their own id as p_user. The anonymous and signed-in roles are locked out at the bottom.
--
-- The scoring rules are mirrored in src/rooms/quiz/rules.ts (for the app's explanations and tests): change both together.

do $$
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first (this one reads names from public.user_data). The migrations go in order.';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

create table if not exists public.quiz_rooms (
  id                  uuid primary key default gen_random_uuid(),
  -- BOSH- and four characters with no look-alikes (no 0/O, 1/I/L). Cleared once a finished or closed room's code expires,
  -- so codes can be reused.
  code                text unique check (code is null or code ~ '^BOSH-[A-Z0-9]{4}$'),
  name                text not null check (char_length(name) between 1 and 40),
  visibility          text not null check (visibility in ('public', 'private')),
  -- classic: everyone for themself. teams: red against blue (team score = the sum of its players' scores).
  mode                text not null default 'classic' check (mode in ('classic', 'teams')),
  host_id             text not null check (length(host_id) between 1 and 128),
  level               text not null check (level in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  subject             text not null check (subject ~ '^[a-z0-9-]{1,80}$'),
  topic               text check (topic is null or char_length(topic) between 1 and 120),
  difficulty          text not null check (difficulty in ('easy', 'medium', 'hard', 'mixed')),
  language            text not null check (language in ('en', 'fr')),
  question_count      integer not null check (question_count between 1 and 30),
  time_per_question   integer not null check (time_per_question between 5 and 120),
  max_players         integer not null check (max_players between 2 and 50),
  source              text not null check (source in ('official', 'custom', 'ai')),
  -- sha256 of "<room id>:<password>", or null. Private rooms only.
  password_hash       text check (password_hash is null or password_hash ~ '^[0-9a-f]{64}$'),
  approval            boolean not null default false,
  locked              boolean not null default false,
  chat                boolean not null default true,
  -- Made by Quick Match: starts by itself once two students are in (see qr_join and qr_ready).
  quick               boolean not null default false,
  status              text not null default 'waiting'
                      check (status in ('waiting', 'countdown', 'question', 'locked', 'results', 'next', 'finished', 'closed')),
  phase_ends_at       timestamptz,
  current_index       integer not null default 0,
  session_id          uuid,
  session_number      integer not null default 0,
  started_at          timestamptz,
  question_started_at timestamptz,
  question_ends_at    timestamptz,
  auto_start_at       timestamptz,
  scheduled_at        timestamptz,
  closed_reason       text check (closed_reason is null or closed_reason in ('host_ended', 'host_left', 'abandoned', 'idle', 'empty')),
  -- 'fallback': the AI could not write questions, so official ones are used. 'relaxed': not enough questions on the exact
  -- topic or difficulty, so some come from nearby.
  questions_note      text check (questions_note is null or questions_note in ('fallback', 'relaxed')),
  expires_at          timestamptz not null default now() + interval '24 hours',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  active_at           timestamptz not null default now()
);

-- One game played in a room. A rematch is a new session in the same room. History reads sessions, which outlive their room.
create table if not exists public.quiz_room_sessions (
  id             uuid primary key default gen_random_uuid(),
  room_id        uuid references public.quiz_rooms (id) on delete set null,
  number         integer not null check (number >= 1),
  -- The room's settings when this game was played (name, level, subject, topic, difficulty, language, mode, time).
  settings       jsonb not null,
  question_count integer not null check (question_count between 1 and 30),
  status         text not null default 'waiting' check (status in ('waiting', 'playing', 'finished', 'closed')),
  winner_team    text check (winner_team is null or winner_team in ('red', 'blue')),
  started_at     timestamptz,
  finished_at    timestamptz,
  created_at     timestamptz not null default now()
);
create unique index if not exists quiz_room_sessions_number on public.quiz_room_sessions (room_id, number) where room_id is not null;

create table if not exists public.quiz_room_players (
  -- The player's handle in this room (shown as `pid`): what the app uses to name a player, never their account id.
  id                 uuid primary key default gen_random_uuid(),
  room_id            uuid not null references public.quiz_rooms (id) on delete cascade,
  user_id            text not null check (length(user_id) between 1 and 128),
  role               text not null check (role in ('host', 'player', 'spectator')),
  team               text check (team is null or team in ('red', 'blue')),
  -- pending: waiting for the host to let them in. left / removed: kept for the leaderboard and history.
  status             text not null default 'active' check (status in ('active', 'pending', 'left', 'removed')),
  ready              boolean not null default false,
  -- Running totals for the room's current session (reset when a session starts).
  score              integer not null default 0,
  correct_count      integer not null default 0,
  wrong_count        integer not null default 0,
  unanswered_count   integer not null default 0,
  current_streak     integer not null default 0,
  longest_streak     integer not null default 0,
  total_response_ms  bigint not null default 0,
  rank               integer,
  prev_rank          integer,
  -- ISO 3166 alpha-2, only when the student chose to show their flag.
  country            text check (country is null or country ~ '^[A-Z]{2}$'),
  reaction           text,
  reaction_at        timestamptz,
  joined_at          timestamptz not null default now(),
  last_seen          timestamptz not null default now(),
  left_at            timestamptz,
  unique (room_id, user_id)
);
create index if not exists quiz_room_players_user on public.quiz_room_players (user_id) where status in ('active', 'pending');

create table if not exists public.quiz_room_questions (
  session_id  uuid not null references public.quiz_room_sessions (id) on delete cascade,
  idx         integer not null check (idx between 0 and 29),
  -- Where the question came from (a lesson question id, 'ai:...', 'custom:...'), for "same questions" rematches.
  ref         text not null default '' check (char_length(ref) <= 200),
  -- Multiple choice today. 'image' and 'diagram' questions carry their picture in `media` ({ "url": ..., "alt": ... }).
  kind        text not null default 'mcq' check (kind in ('mcq', 'image', 'diagram')),
  prompt      text not null check (char_length(prompt) between 1 and 1000),
  options     jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct     integer not null check (correct between 0 and 5),
  explanation text not null default '' check (char_length(explanation) <= 1500),
  media       jsonb,
  started_at  timestamptz,
  ends_at     timestamptz,
  locked_at   timestamptz,
  primary key (session_id, idx)
);

create table if not exists public.quiz_room_answers (
  session_id   uuid not null,
  idx          integer not null,
  user_id      text not null check (length(user_id) between 1 and 128),
  -- Null: not answered in time.
  choice       integer check (choice is null or choice between 0 and 5),
  correct      boolean,
  points       integer not null default 0,
  speed_bonus  integer not null default 0,
  streak_bonus integer not null default 0,
  streak       integer not null default 0,
  -- Measured by the database from the question's start; the whole time allowed when not answered.
  response_ms  integer not null default 0 check (response_ms >= 0),
  rank_after   integer,
  answered_at  timestamptz,
  -- One answer per student per question, enforced here and not only in code.
  primary key (session_id, idx, user_id),
  foreign key (session_id, idx) references public.quiz_room_questions (session_id, idx) on delete cascade
);

-- The final leaderboard of a finished session: what history shows.
create table if not exists public.quiz_room_results (
  session_id     uuid not null references public.quiz_room_sessions (id) on delete cascade,
  user_id        text not null check (length(user_id) between 1 and 128),
  pid            uuid,
  rank           integer not null,
  score          integer not null,
  correct        integer not null,
  wrong          integer not null,
  unanswered     integer not null,
  accuracy       integer not null check (accuracy between 0 and 100),
  avg_ms         integer not null,
  longest_streak integer not null,
  team           text,
  awards         text[] not null default '{}',
  left_early     boolean not null default false,
  primary key (session_id, user_id)
);
create index if not exists quiz_room_results_user on public.quiz_room_results (user_id);

create table if not exists public.quiz_room_achievements (
  user_id    text not null check (length(user_id) between 1 and 128),
  kind       text not null check (kind in ('champion', 'hot_streak', 'global_learner', 'social_scholar', 'quiz_warrior')),
  session_id uuid,
  earned_at  timestamptz not null default now(),
  primary key (user_id, kind)
);

-- What a student earned, once: the unique key is what makes a retry or a refresh unable to pay twice. The app claims a
-- reward (adds the XP on the phone) and then acknowledges it.
create table if not exists public.quiz_room_rewards (
  id         uuid primary key default gen_random_uuid(),
  user_id    text not null check (length(user_id) between 1 and 128),
  session_id uuid not null,
  kind       text not null check (kind ~ '^(game|achievement:[a-z_]+)$'),
  xp         integer not null check (xp between 0 and 1000),
  coins      integer not null check (coins between 0 and 1000),
  answered   integer not null default 0,
  correct    integer not null default 0,
  level      text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  unique (user_id, session_id, kind)
);

create table if not exists public.quiz_room_invitations (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.quiz_rooms (id) on delete cascade,
  session_id uuid,
  from_user  text not null,
  to_user    text not null,
  created_at timestamptz not null default now(),
  unique (room_id, session_id, to_user)
);

create table if not exists public.quiz_room_reports (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid references public.quiz_rooms (id) on delete set null,
  reporter   text not null,
  reported   text not null,
  reason     text not null check (reason in ('abuse', 'cheating', 'spam', 'name', 'other')),
  created_at timestamptz not null default now(),
  unique (room_id, reporter, reported)
);

create table if not exists public.quiz_room_blocks (
  blocker    text not null,
  blocked    text not null,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

-- Lobby chat (before and after a game only). The text is checked on our server before it gets here.
create table if not exists public.quiz_room_chat (
  id         bigserial primary key,
  room_id    uuid not null references public.quiz_rooms (id) on delete cascade,
  user_id    text not null,
  body       text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists quiz_room_chat_room on public.quiz_room_chat (room_id, id);

-- The room's events, read by phones with a cursor (and ready for a realtime subscription later).
create table if not exists public.quiz_room_events (
  id         bigserial primary key,
  room_id    uuid not null references public.quiz_rooms (id) on delete cascade,
  type       text not null check (type in (
               'room_created', 'player_joined', 'player_left', 'player_removed', 'player_ready', 'player_reconnected',
               'approval_requested', 'player_approved', 'host_changed', 'room_locked', 'room_unlocked', 'settings_changed',
               'code_changed', 'team_changed', 'countdown_started', 'question_started', 'answer_submitted', 'question_ended',
               'results_revealed', 'leaderboard_updated', 'next_question', 'room_finished', 'room_closed', 'rematch_started',
               'reaction', 'chat_message')),
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists quiz_room_events_room on public.quiz_room_events (room_id, id);

-- Notification hooks: things worth telling a student who is not looking at the room. A dispatcher takes them with
-- qr_hooks_take and delivers them (inbox, push). `dedupe` stops one event being told twice.
create table if not exists public.quiz_room_hooks (
  id           bigserial primary key,
  user_id      text not null,
  kind         text not null check (kind in ('room_invited', 'room_starting', 'match_found', 'player_joined', 'session_scheduled')),
  room_id      uuid,
  payload      jsonb not null default '{}'::jsonb,
  dedupe       text unique,
  created_at   timestamptz not null default now(),
  delivered_at timestamptz
);

alter table public.quiz_rooms enable row level security;
alter table public.quiz_room_sessions enable row level security;
alter table public.quiz_room_players enable row level security;
alter table public.quiz_room_questions enable row level security;
alter table public.quiz_room_answers enable row level security;
alter table public.quiz_room_results enable row level security;
alter table public.quiz_room_achievements enable row level security;
alter table public.quiz_room_rewards enable row level security;
alter table public.quiz_room_invitations enable row level security;
alter table public.quiz_room_reports enable row level security;
alter table public.quiz_room_blocks enable row level security;
alter table public.quiz_room_chat enable row level security;
alter table public.quiz_room_events enable row level security;
alter table public.quiz_room_hooks enable row level security;

/* ------------------------------------------------------------------ rules (mirrored in src/rooms/quiz/rules.ts) */

create or replace function public.qr_rule(p_name text) returns integer language sql immutable as $$
  select case p_name
    when 'countdown_ms'   then 4000   -- 3, 2, 1, GO
    when 'grace_ms'       then 500    -- an answer sent just before the end still counts after a slow network
    when 'lock_ms'        then 1500   -- "answers locked" before the reveal
    when 'results_ms'     then 7000   -- the reveal, then the leaderboard
    when 'next_ms'        then 1500   -- "question 4 of 10"
    when 'here_sec'       then 20     -- a phone that has not polled for this long is "away"
    when 'abandon_sec'    then 90     -- a game nobody has looked at for this long is closed
    when 'idle_min'       then 30     -- a waiting room nobody has looked at for this long is closed
    when 'points'         then 100
    when 'speed_max'      then 50
    when 'streak3'        then 25
    when 'streak5'        then 50
    when 'auto_start_sec' then 20     -- a Quick Match room starts this long after the second student arrives
    when 'spectators'     then 30
  end
$$;

create or replace function public.qr_ms(p_ms integer) returns interval language sql immutable as $$
  select p_ms * interval '1 millisecond'
$$;

create or replace function public.qr_here() returns timestamptz language sql stable as $$
  select now() - make_interval(secs => public.qr_rule('here_sec'))
$$;

/* ------------------------------------------------------------------ helpers */

create or replace function public.qr_new_code() returns text language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..4 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1);
    end loop;
    -- Never digits only: a code should not look like a PIN.
    if c ~ '[A-Z]' then
      return 'BOSH-' || c;
    end if;
  end loop;
end;
$$;

create or replace function public.qr_password_hash(p_room uuid, p_password text) returns text language sql immutable as $$
  select case when p_password is null or p_password = '' then null
              else encode(sha256(convert_to(p_room::text || ':' || p_password, 'UTF8')), 'hex') end
$$;

create or replace function public.qr_emit(p_room uuid, p_type text, p_payload jsonb default '{}'::jsonb) returns void language sql as $$
  insert into public.quiz_room_events (room_id, type, payload) values (p_room, p_type, coalesce(p_payload, '{}'::jsonb));
$$;

create or replace function public.qr_hook(p_user text, p_kind text, p_room uuid, p_payload jsonb, p_dedupe text) returns void language sql as $$
  insert into public.quiz_room_hooks (user_id, kind, room_id, payload, dedupe) values (p_user, p_kind, p_room, coalesce(p_payload, '{}'::jsonb), p_dedupe)
  on conflict (dedupe) do nothing;
$$;

-- A student's first name as they typed it at sign-up (the server cleans it again before it reaches anybody).
create or replace function public.qr_name(p_user text) returns text language sql stable as $$
  select coalesce(nullif(split_part(btrim(coalesce((select data ->> 'name' from public.user_data where user_id = p_user and key = 'profile'), '')), ' ', 1), ''), 'Student')
$$;

create or replace function public.qr_pid(p_room uuid, p_user text) returns uuid language sql stable as $$
  select id from public.quiz_room_players where room_id = p_room and user_id = p_user
$$;

-- Players (not spectators) who are in the room now.
create or replace function public.qr_player_count(p_room uuid) returns integer language sql stable as $$
  select count(*)::integer from public.quiz_room_players where room_id = p_room and status = 'active' and role in ('host', 'player')
$$;

create or replace function public.qr_blocked(a text, b text) returns boolean language sql stable as $$
  select exists (select 1 from public.quiz_room_blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
$$;

-- The team with fewer players in it (red on a tie), for a player joining a team game.
create or replace function public.qr_open_team(p_room uuid) returns text language sql stable as $$
  select case when (select count(*) from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator' and team = 'blue')
                 < (select count(*) from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator' and team = 'red')
              then 'blue' else 'red' end
$$;

create or replace function public.qr_close(p_room uuid, p_reason text) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
begin
  select * into r from public.quiz_rooms where id = p_room;
  if not found or r.status = 'closed' then return; end if;
  update public.quiz_rooms
     set status = 'closed', closed_reason = p_reason, phase_ends_at = null, auto_start_at = null, updated_at = now(),
         expires_at = least(expires_at, now() + interval '2 hours')
   where id = p_room;
  -- A game that did not finish pays nothing and is not in anybody's history.
  update public.quiz_room_sessions set status = 'closed' where id = r.session_id and status in ('waiting', 'playing');
  perform public.qr_emit(p_room, 'room_closed', jsonb_build_object('reason', p_reason));
end;
$$;

-- THE HOST RULE (when the host leaves the room or deletes their account):
--   1. the room passes to the player who is here (polled in the last 20 seconds) and has been in the room longest;
--   2. failing that, to the player who has been in the room longest even while away (they may be reconnecting);
--   3. spectators and students waiting for approval never become host: with no player left the room closes ('host_left').
-- Promoting someone else is the host's own choice (qr_host 'promote'); the host cannot remove themself.
create or replace function public.qr_hand_over(p_room uuid) returns void language plpgsql as $$
declare
  heir public.quiz_room_players;
begin
  select * into heir from public.quiz_room_players
   where room_id = p_room and status = 'active' and role = 'player'
   order by (last_seen > public.qr_here()) desc, joined_at, id
   limit 1;
  if not found then
    perform public.qr_close(p_room, 'host_left');
    return;
  end if;
  update public.quiz_room_players set role = 'host' where id = heir.id;
  update public.quiz_rooms set host_id = heir.user_id, updated_at = now() where id = p_room;
  perform public.qr_emit(p_room, 'host_changed', jsonb_build_object('pid', heir.id, 'name', public.qr_name(heir.user_id)));
end;
$$;

-- Takes a student out of a room (they left, or the host removed them). Their totals stay for the leaderboard.
create or replace function public.qr_drop(p_room uuid, p_user text, p_status text) returns void language plpgsql as $$
declare
  p public.quiz_room_players;
  r public.quiz_rooms;
begin
  select * into p from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if not found or p.status in ('left', 'removed') then return; end if;
  select * into r from public.quiz_rooms where id = p_room;
  update public.quiz_room_players
     set status = p_status, ready = false, left_at = now(), role = case when role = 'host' then 'player' else role end
   where id = p.id;
  perform public.qr_emit(p_room, case when p_status = 'removed' then 'player_removed' else 'player_left' end,
                         jsonb_build_object('pid', p.id, 'name', public.qr_name(p_user)));
  if r.status = 'closed' then return; end if;
  if p.role = 'host' and p.status = 'active' then
    perform public.qr_hand_over(p_room);
  elsif public.qr_player_count(p_room) = 0 then
    perform public.qr_close(p_room, 'empty');
  end if;
end;
$$;

-- Leaves every other room the student is still in (a student plays in one room at a time).
create or replace function public.qr_leave_others(p_user text, p_keep uuid) returns void language plpgsql as $$
declare
  old record;
begin
  for old in
    select p.room_id from public.quiz_room_players p join public.quiz_rooms r on r.id = p.room_id
     where p.user_id = p_user and p.status in ('active', 'pending') and r.status <> 'closed' and (p_keep is null or p.room_id <> p_keep)
  loop
    perform public.qr_drop(old.room_id, p_user, 'left');
  end loop;
end;
$$;

-- Closes rooms nobody uses, frees expired codes, and forgets old events and chat.
create or replace function public.qr_tidy() returns void language plpgsql as $$
declare
  stale record;
begin
  for stale in
    select id, status from public.quiz_rooms
     where (status = 'waiting' and active_at < now() - make_interval(mins => public.qr_rule('idle_min')))
        or (status in ('countdown', 'question', 'locked', 'results', 'next') and active_at < now() - make_interval(secs => public.qr_rule('abandon_sec')))
        or (status = 'finished' and active_at < now() - interval '2 hours')
     limit 50
  loop
    perform public.qr_close(stale.id, case when stale.status = 'waiting' then 'idle' when stale.status = 'finished' then 'empty' else 'abandoned' end);
  end loop;
  update public.quiz_rooms set code = null where code is not null and status in ('finished', 'closed') and expires_at < now();
  delete from public.quiz_room_events where created_at < now() - interval '1 day';
  delete from public.quiz_room_chat where created_at < now() - interval '1 day';
  delete from public.quiz_room_hooks where delivered_at < now() - interval '7 days';
end;
$$;

/* ------------------------------------------------------------------ the game */

-- Puts the given questions in a session (replacing any it had). `p_questions` was built by our server from its own
-- question banks, the AI writer or the host's own questions, already checked.
create or replace function public.qr_put_questions(p_session uuid, p_questions jsonb) returns integer language plpgsql as $$
declare
  q jsonb;
  i integer := 0;
begin
  delete from public.quiz_room_questions where session_id = p_session;
  for q in select value from jsonb_array_elements(coalesce(p_questions, '[]'::jsonb)) loop
    exit when i >= 30;
    insert into public.quiz_room_questions (session_id, idx, ref, kind, prompt, options, correct, explanation, media)
    values (p_session, i, left(coalesce(q ->> 'ref', ''), 200), coalesce(q ->> 'kind', 'mcq'), q ->> 'prompt', q -> 'options',
            (q ->> 'correct')::integer, left(coalesce(q ->> 'explanation', ''), 1500), case when jsonb_typeof(q -> 'media') = 'object' then q -> 'media' end);
    i := i + 1;
  end loop;
  update public.quiz_room_sessions set question_count = greatest(i, 1) where id = p_session;
  return i;
end;
$$;

create or replace function public.qr_session_settings(r public.quiz_rooms) returns jsonb language sql stable as $$
  select jsonb_build_object('name', r.name, 'level', r.level, 'subject', r.subject, 'topic', r.topic, 'difficulty', r.difficulty,
                            'language', r.language, 'mode', r.mode, 'timePerQuestion', r.time_per_question, 'source', r.source,
                            'visibility', r.visibility)
$$;

create or replace function public.qr_begin_countdown(p_room uuid, p_at timestamptz) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  away record;
begin
  select * into r from public.quiz_rooms where id = p_room;
  update public.quiz_room_players
     set score = 0, correct_count = 0, wrong_count = 0, unanswered_count = 0, current_streak = 0, longest_streak = 0,
         total_response_ms = 0, rank = null, prev_rank = null
   where room_id = p_room;
  update public.quiz_room_sessions set status = 'playing', started_at = p_at where id = r.session_id;
  update public.quiz_rooms
     set status = 'countdown', phase_ends_at = p_at + public.qr_ms(public.qr_rule('countdown_ms')), started_at = p_at,
         current_index = 0, auto_start_at = null, scheduled_at = null, updated_at = now()
   where id = p_room;
  perform public.qr_emit(p_room, 'countdown_started', jsonb_build_object('endsAt', p_at + public.qr_ms(public.qr_rule('countdown_ms'))));
  -- Tell players who have looked away (their phone stopped polling) that it is starting.
  for away in select user_id from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator' and last_seen < public.qr_here() loop
    perform public.qr_hook(away.user_id, 'room_starting', p_room, jsonb_build_object('name', r.name), 'starting:' || r.session_id || ':' || away.user_id);
  end loop;
end;
$$;

create or replace function public.qr_start_question(p_room uuid, p_idx integer, p_at timestamptz) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  ends timestamptz;
begin
  select * into r from public.quiz_rooms where id = p_room;
  ends := p_at + make_interval(secs => r.time_per_question);
  update public.quiz_room_questions set started_at = p_at, ends_at = ends where session_id = r.session_id and idx = p_idx;
  update public.quiz_rooms
     set status = 'question', current_index = p_idx, question_started_at = p_at, question_ends_at = ends,
         phase_ends_at = ends + public.qr_ms(public.qr_rule('grace_ms')), updated_at = now()
   where id = p_room;
  perform public.qr_emit(p_room, 'question_started', jsonb_build_object('index', p_idx, 'endsAt', ends));
end;
$$;

-- Scores the current question: everyone still in the room who did not answer gets an empty answer, then every answer is
-- marked and the leaderboard is ranked. Runs once per question, under the room's lock.
--   correct: 100, plus up to 50 for speed (in proportion to the time left when the database received the answer),
--            plus 25 while on a streak of 3 or 4 correct in a row, 50 from 5 in a row on;
--   wrong or not answered: 0, and the streak starts again.
-- Ranking: score, then correct answers, then the lower total response time (an unanswered question counts as all its
-- time, so not answering is never faster). Students level on all three share the rank.
create or replace function public.qr_score(p_room uuid) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  q public.quiz_room_questions;
  a record;
  p public.quiz_room_players;
  limit_ms integer;
  s integer;
  speed integer;
  sb integer;
begin
  select * into r from public.quiz_rooms where id = p_room;
  select * into q from public.quiz_room_questions where session_id = r.session_id and idx = r.current_index;
  if not found or q.locked_at is not null then return; end if;
  limit_ms := r.time_per_question * 1000;

  insert into public.quiz_room_answers (session_id, idx, user_id, choice, response_ms)
  select r.session_id, r.current_index, pl.user_id, null, limit_ms
    from public.quiz_room_players pl
   where pl.room_id = p_room and pl.status = 'active' and pl.role in ('host', 'player')
  on conflict do nothing;

  for a in select * from public.quiz_room_answers where session_id = r.session_id and idx = r.current_index order by user_id loop
    select * into p from public.quiz_room_players where room_id = p_room and user_id = a.user_id;
    if not found then continue; end if;
    if a.choice is not null and a.choice = q.correct then
      s := p.current_streak + 1;
      speed := greatest(0, least(public.qr_rule('speed_max'), round(public.qr_rule('speed_max') * (1 - a.response_ms::numeric / limit_ms))))::integer;
      sb := case when s >= 5 then public.qr_rule('streak5') when s >= 3 then public.qr_rule('streak3') else 0 end;
      update public.quiz_room_answers
         set correct = true, points = public.qr_rule('points') + speed + sb, speed_bonus = speed, streak_bonus = sb, streak = s
       where session_id = a.session_id and idx = a.idx and user_id = a.user_id;
      update public.quiz_room_players
         set score = score + public.qr_rule('points') + speed + sb, correct_count = correct_count + 1, current_streak = s,
             longest_streak = greatest(longest_streak, s), total_response_ms = total_response_ms + a.response_ms
       where id = p.id;
    else
      update public.quiz_room_answers set correct = false, points = 0, speed_bonus = 0, streak_bonus = 0, streak = 0
       where session_id = a.session_id and idx = a.idx and user_id = a.user_id;
      update public.quiz_room_players
         set wrong_count = wrong_count + (a.choice is not null)::integer, unanswered_count = unanswered_count + (a.choice is null)::integer,
             current_streak = 0, total_response_ms = total_response_ms + a.response_ms
       where id = p.id;
    end if;
  end loop;

  update public.quiz_room_players pl
     set prev_rank = pl.rank, rank = ranked.rk
    from (
      select x.id, rank() over (order by x.score desc, x.correct_count desc, x.total_response_ms asc)::integer as rk
        from public.quiz_room_players x
       where x.room_id = p_room and x.role in ('host', 'player')
         and exists (select 1 from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = x.user_id)
    ) ranked
   where pl.id = ranked.id;

  update public.quiz_room_answers an set rank_after = pl.rank
    from public.quiz_room_players pl
   where an.session_id = r.session_id and an.idx = r.current_index and pl.room_id = p_room and pl.user_id = an.user_id;

  update public.quiz_room_questions set locked_at = now() where session_id = r.session_id and idx = r.current_index;
end;
$$;

-- The end of a game: the final leaderboard, awards, rewards and achievements. Every insert is keyed so that running it
-- again (it cannot, under the lock, but a retry of a whole call can) pays nothing twice.
--   Awards, only when truly earned (several students can share one):
--     speed_demon    the fastest average time on correct answers, with at least half the questions right (3 at least),
--                    and faster on average than half the time allowed;
--     brain_master   the best accuracy, at 80 % or more;
--     unstoppable    the longest streak, at 5 or more;
--     sharp_shooter  every question right, in a game of 5 questions or more.
--   Rewards: XP 10 + 2 per correct answer (+15 / +10 / +5 for the top three when two or more played);
--            coins 5 (+25 / +15 / +10 for the top three when two or more played) + 10 per award.
--   Achievements (once ever): champion (win a game with others), hot_streak (10 in a row), global_learner (play with a
--   student who shows a different flag from yours), social_scholar (5 games with others), quiz_warrior (10 games).
--   Each achievement pays 25 XP and 50 coins, once.
create or replace function public.qr_finish(p_room uuid) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  n_players integer;
  ach record;
  member record;
  limit_ms integer;
begin
  select * into r from public.quiz_rooms where id = p_room;
  limit_ms := r.time_per_question * 1000;
  update public.quiz_rooms
     set status = 'finished', phase_ends_at = null, updated_at = now(), expires_at = greatest(expires_at, now() + interval '2 hours')
   where id = p_room;

  insert into public.quiz_room_results (session_id, user_id, pid, rank, score, correct, wrong, unanswered, accuracy, avg_ms, longest_streak, team, left_early)
  select r.session_id, p.user_id, p.id, coalesce(p.rank, 1), p.score, p.correct_count, p.wrong_count, p.unanswered_count,
         case when asked.n > 0 then round(100.0 * p.correct_count / asked.n)::integer else 0 end,
         case when asked.n > 0 then (p.total_response_ms / asked.n)::integer else 0 end,
         p.longest_streak, case when r.mode = 'teams' then p.team end, p.status <> 'active'
    from public.quiz_room_players p
    join lateral (select count(*)::integer as n from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = p.user_id) asked on true
   where p.room_id = p_room and p.role in ('host', 'player') and asked.n > 0
  on conflict do nothing;

  select count(*)::integer into n_players from public.quiz_room_results where session_id = r.session_id;

  -- Awards.
  with base as (
    select res.user_id, res.correct, res.accuracy, res.longest_streak,
           (select coalesce(avg(an.response_ms), 0) from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id and an.correct) as avg_correct_ms,
           (select count(*) from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id) as asked
      from public.quiz_room_results res where res.session_id = r.session_id
  ),
  speedy as (select * from base where correct >= greatest(3, ceil(asked / 2.0)) and avg_correct_ms < limit_ms / 2.0),
  awarded as (
    select b.user_id, array_remove(array[
             case when exists (select 1 from speedy s where s.user_id = b.user_id) and (select min(avg_correct_ms) from speedy) = (select avg_correct_ms from speedy s where s.user_id = b.user_id) then 'speed_demon' end,
             case when b.accuracy >= 80 and b.accuracy = (select max(accuracy) from base) then 'brain_master' end,
             case when b.longest_streak >= 5 and b.longest_streak = (select max(longest_streak) from base) then 'unstoppable' end,
             case when b.asked >= 5 and b.correct = b.asked then 'sharp_shooter' end
           ], null) as list
      from base b
  )
  update public.quiz_room_results res set awards = awarded.list from awarded where res.session_id = r.session_id and res.user_id = awarded.user_id;

  -- The winning team (none on a draw).
  if r.mode = 'teams' then
    update public.quiz_room_sessions set winner_team = (
      select case when sum(score) filter (where team = 'red') > coalesce(sum(score) filter (where team = 'blue'), 0) then 'red'
                  when sum(score) filter (where team = 'blue') > coalesce(sum(score) filter (where team = 'red'), 0) then 'blue' end
        from public.quiz_room_results where session_id = r.session_id)
     where id = r.session_id;
  end if;
  update public.quiz_room_sessions set status = 'finished', finished_at = now() where id = r.session_id;

  -- Rewards for the game.
  insert into public.quiz_room_rewards (user_id, session_id, kind, xp, coins, answered, correct, level)
  select res.user_id, r.session_id, 'game',
         10 + 2 * res.correct + case when n_players >= 2 then case res.rank when 1 then 15 when 2 then 10 when 3 then 5 else 0 end else 0 end,
         5 + case when n_players >= 2 then case res.rank when 1 then 25 when 2 then 15 when 3 then 10 else 0 end else 0 end + 10 * coalesce(array_length(res.awards, 1), 0),
         res.correct + res.wrong + res.unanswered, res.correct, r.level
    from public.quiz_room_results res where res.session_id = r.session_id
  on conflict do nothing;

  -- Achievements, each paid once ever.
  for member in select res.*, pl.country from public.quiz_room_results res left join public.quiz_room_players pl on pl.id = res.pid where res.session_id = r.session_id loop
    for ach in
      select k from (values
        ('champion', member.rank = 1 and n_players >= 2),
        ('hot_streak', member.longest_streak >= 10),
        ('global_learner', member.country is not null and exists (
           select 1 from public.quiz_room_results o join public.quiz_room_players op on op.id = o.pid
            where o.session_id = r.session_id and o.user_id <> member.user_id and op.country is not null and op.country <> member.country)),
        ('social_scholar', (select count(*) from public.quiz_room_results mine
                             where mine.user_id = member.user_id
                               and (select count(*) from public.quiz_room_results o where o.session_id = mine.session_id) >= 2) >= 5),
        ('quiz_warrior', (select count(*) from public.quiz_room_results mine where mine.user_id = member.user_id) >= 10)
      ) as t(k, earned)
      where earned
    loop
      insert into public.quiz_room_achievements (user_id, kind, session_id) values (member.user_id, ach.k, r.session_id) on conflict do nothing;
      if found then
        insert into public.quiz_room_rewards (user_id, session_id, kind, xp, coins, level) values (member.user_id, r.session_id, 'achievement:' || ach.k, 25, 50, r.level)
        on conflict do nothing;
      end if;
    end loop;
  end loop;

  perform public.qr_emit(p_room, 'room_finished', jsonb_build_object('sessionId', r.session_id));
end;
$$;

-- Moves the game on to where it should be now. Locks the room's row for the rest of the call.
create or replace function public.qr_advance(p_room uuid) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  guard integer := 0;
begin
  select * into r from public.quiz_rooms where id = p_room for update;
  if not found then return; end if;
  loop
    guard := guard + 1;
    exit when guard > 200 or r.status in ('finished', 'closed');

    if r.status = 'waiting' then
      if r.active_at < now() - make_interval(mins => public.qr_rule('idle_min')) then
        perform public.qr_close(p_room, 'idle');
      elsif r.auto_start_at is not null and r.auto_start_at <= now() then
        if public.qr_player_count(p_room) >= 2 then
          -- From now, not from when it was due: a room nobody polled must not skip its first questions.
          perform public.qr_begin_countdown(p_room, now());
        else
          update public.quiz_rooms set auto_start_at = null where id = p_room;
        end if;
      elsif r.scheduled_at is not null and r.scheduled_at <= now() and public.qr_player_count(p_room) >= 1 then
        perform public.qr_begin_countdown(p_room, now());
      else
        exit;
      end if;
    else
      -- A game nobody is looking at any more is closed rather than played out to empty seats.
      if not exists (select 1 from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator'
                       and last_seen > now() - make_interval(secs => public.qr_rule('abandon_sec'))) then
        perform public.qr_close(p_room, 'abandoned');
      elsif r.phase_ends_at is null or r.phase_ends_at > now() then
        exit;
      elsif r.status = 'countdown' then
        perform public.qr_start_question(p_room, 0, r.phase_ends_at);
      elsif r.status = 'question' then
        update public.quiz_rooms set status = 'locked', phase_ends_at = r.phase_ends_at + public.qr_ms(public.qr_rule('lock_ms')), updated_at = now() where id = p_room;
        perform public.qr_emit(p_room, 'question_ended', jsonb_build_object('index', r.current_index));
      elsif r.status = 'locked' then
        -- Scored at the reveal, not at the lock: a score that moved while answers are locked would tell a student
        -- whether they were right before everyone sees the answer.
        perform public.qr_score(p_room);
        update public.quiz_rooms set status = 'results', phase_ends_at = r.phase_ends_at + public.qr_ms(public.qr_rule('results_ms')), updated_at = now() where id = p_room;
        perform public.qr_emit(p_room, 'results_revealed', jsonb_build_object('index', r.current_index));
        perform public.qr_emit(p_room, 'leaderboard_updated', jsonb_build_object('index', r.current_index));
      elsif r.status = 'results' then
        if r.current_index + 1 >= (select question_count from public.quiz_room_sessions where id = r.session_id) then
          perform public.qr_finish(p_room);
        else
          update public.quiz_rooms set status = 'next', phase_ends_at = r.phase_ends_at + public.qr_ms(public.qr_rule('next_ms')), updated_at = now() where id = p_room;
          perform public.qr_emit(p_room, 'next_question', jsonb_build_object('index', r.current_index + 1));
        end if;
      elsif r.status = 'next' then
        perform public.qr_start_question(p_room, r.current_index + 1, r.phase_ends_at);
      end if;
    end if;
    select * into r from public.quiz_rooms where id = p_room;
  end loop;
end;
$$;

/* ------------------------------------------------------------------ what a student sees */

create or replace function public.qr_snapshot(p_room uuid, p_user text, p_since bigint) returns jsonb language plpgsql stable as $$
declare
  r public.quiz_rooms;
  me public.quiz_room_players;
  member boolean;
  is_host boolean;
  q public.quiz_room_questions;
  sess public.quiz_room_sessions;
  players jsonb;
  pending jsonb := '[]'::jsonb;
  question jsonb := null;
  reveal jsonb := null;
  final jsonb := null;
  teams jsonb := null;
  chat jsonb := '[]'::jsonb;
  reactions jsonb;
  events jsonb := '[]'::jsonb;
  cursor bigint;
  playing boolean;
begin
  select * into r from public.quiz_rooms where id = p_room;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  member := found;
  is_host := member and me.role = 'host' and me.status = 'active';
  select * into sess from public.quiz_room_sessions where id = r.session_id;
  playing := r.status in ('countdown', 'question', 'locked', 'results', 'next');

  select coalesce(jsonb_agg(jsonb_build_object(
           'pid', p.id,
           'name', coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student'),
           'avatar', pf.data ->> 'avatar',
           'country', p.country,
           'role', p.role,
           'team', p.team,
           'ready', p.ready,
           'here', p.last_seen > public.qr_here(),
           'you', p.user_id = p_user,
           'left', p.status <> 'active',
           'score', p.score,
           'rank', p.rank,
           'prevRank', p.prev_rank,
           'correct', p.correct_count,
           'streak', p.current_streak,
           'answered', r.status in ('question', 'locked') and exists (
              select 1 from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = r.current_index and an.user_id = p.user_id and an.answered_at is not null)
         ) order by p.joined_at, p.id), '[]'::jsonb)
    into players
    from public.quiz_room_players p
    left join public.user_data pf on pf.user_id = p.user_id and pf.key = 'profile'
   where p.room_id = p_room
     and (p.status = 'active' or (p.status = 'left' and p.rank is not null and r.status <> 'waiting'));

  if is_host then
    select coalesce(jsonb_agg(jsonb_build_object(
             'pid', p.id,
             'name', coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student'),
             'avatar', pf.data ->> 'avatar',
             'country', p.country
           ) order by p.joined_at), '[]'::jsonb)
      into pending
      from public.quiz_room_players p
      left join public.user_data pf on pf.user_id = p.user_id and pf.key = 'profile'
     where p.room_id = p_room and p.status = 'pending';
  end if;

  if r.status in ('countdown', 'next') then
    question := jsonb_build_object('index', case when r.status = 'next' then r.current_index + 1 else 0 end, 'total', sess.question_count);
  elsif r.status in ('question', 'locked', 'results') then
    select * into q from public.quiz_room_questions where session_id = r.session_id and idx = r.current_index;
    question := jsonb_build_object(
      'index', q.idx, 'total', sess.question_count, 'kind', q.kind, 'prompt', q.prompt, 'options', q.options, 'media', q.media,
      'startedAt', q.started_at, 'endsAt', q.ends_at,
      'answered', (select count(*) from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = q.idx and an.answered_at is not null),
      'eligible', (select count(*) from public.quiz_room_players pl where pl.room_id = p_room and pl.status = 'active' and pl.role <> 'spectator'),
      'yourChoice', (select an.choice from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = q.idx and an.user_id = p_user)
    );
    -- The correct answer and how everyone answered: only once the question is revealed.
    if r.status = 'results' then
      reveal := jsonb_build_object(
        'index', q.idx, 'correct', q.correct, 'explanation', q.explanation,
        'distribution', (select jsonb_agg((select count(*) from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = q.idx and an.choice = i) order by i)
                           from generate_series(0, jsonb_array_length(q.options) - 1) as i),
        'you', (select jsonb_build_object('choice', an.choice, 'correct', an.correct, 'points', an.points, 'speedBonus', an.speed_bonus,
                                          'streakBonus', an.streak_bonus, 'streak', an.streak, 'responseMs', an.response_ms, 'rank', an.rank_after)
                  from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = q.idx and an.user_id = p_user)
      );
    end if;
  end if;

  if r.mode = 'teams' then
    select jsonb_build_object(
             'red', jsonb_build_object('score', coalesce(sum(p.score) filter (where p.team = 'red'), 0), 'players', count(*) filter (where p.team = 'red')),
             'blue', jsonb_build_object('score', coalesce(sum(p.score) filter (where p.team = 'blue'), 0), 'players', count(*) filter (where p.team = 'blue')))
      into teams
      from public.quiz_room_players p
     where p.room_id = p_room and p.role <> 'spectator' and (p.status = 'active' or (p.status = 'left' and p.rank is not null));
  end if;

  if r.status = 'finished' then
    final := jsonb_build_object(
      'sessionId', r.session_id,
      'winnerTeam', sess.winner_team,
      'standings', (select coalesce(jsonb_agg(jsonb_build_object(
                       'pid', res.pid,
                       'name', coalesce(nullif(split_part(btrim(coalesce(pf.data ->> 'name', '')), ' ', 1), ''), 'Student'),
                       'avatar', pf.data ->> 'avatar', 'country', pl.country, 'you', res.user_id = p_user,
                       'rank', res.rank, 'score', res.score, 'correct', res.correct, 'wrong', res.wrong, 'unanswered', res.unanswered,
                       'accuracy', res.accuracy, 'avgMs', res.avg_ms, 'longestStreak', res.longest_streak, 'team', res.team,
                       'awards', to_jsonb(res.awards), 'left', res.left_early
                     ) order by res.rank, res.score desc, res.pid), '[]'::jsonb)
                      from public.quiz_room_results res
                      left join public.quiz_room_players pl on pl.id = res.pid
                      left join public.user_data pf on pf.user_id = res.user_id and pf.key = 'profile'
                     where res.session_id = r.session_id),
      'rewards', (select coalesce(jsonb_agg(jsonb_build_object('kind', rw.kind, 'xp', rw.xp, 'coins', rw.coins) order by rw.kind), '[]'::jsonb)
                    from public.quiz_room_rewards rw where rw.user_id = p_user and rw.session_id = r.session_id)
    );
  end if;

  -- Chat is for the lobby only (and after the game): it is never shown during the quiz.
  if member and r.chat and r.status in ('waiting', 'finished') then
    select coalesce(jsonb_agg(m.j order by m.id), '[]'::jsonb) into chat from (
      select c.id, jsonb_build_object(
               'id', c.id, 'pid', public.qr_pid(p_room, c.user_id), 'name', public.qr_name(c.user_id), 'body', c.body,
               'at', c.created_at, 'you', c.user_id = p_user) as j
        from public.quiz_room_chat c
       where c.room_id = p_room and not public.qr_blocked(p_user, c.user_id)
       order by c.id desc limit 30) m;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('pid', p.id, 'kind', p.reaction, 'at', p.reaction_at) order by p.reaction_at), '[]'::jsonb)
    into reactions
    from public.quiz_room_players p
   where p.room_id = p_room and p.reaction_at > now() - interval '8 seconds' and not public.qr_blocked(p_user, p.user_id);

  select coalesce(max(id), 0) into cursor from public.quiz_room_events where room_id = p_room;
  -- The first read only learns where the log is: events are news, not history.
  if p_since is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'type', e.type, 'at', e.created_at, 'data', e.payload) order by e.id), '[]'::jsonb)
      into events
      from (select * from public.quiz_room_events where room_id = p_room and id > p_since order by id limit 50) e;
  end if;

  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'cursor', cursor,
    'room', jsonb_build_object(
      'id', r.id, 'code', r.code, 'name', r.name, 'visibility', r.visibility, 'mode', r.mode, 'level', r.level, 'subject', r.subject,
      'topic', r.topic, 'difficulty', r.difficulty, 'language', r.language, 'questionCount', coalesce(sess.question_count, r.question_count),
      'timePerQuestion', r.time_per_question, 'maxPlayers', r.max_players, 'source', r.source, 'hasPassword', r.password_hash is not null,
      'approval', r.approval, 'locked', r.locked, 'chat', r.chat, 'quick', r.quick, 'status', r.status, 'phaseEndsAt', r.phase_ends_at,
      'index', r.current_index, 'sessionId', r.session_id, 'sessionNumber', r.session_number, 'startedAt', r.started_at,
      'autoStartAt', r.auto_start_at, 'scheduledAt', r.scheduled_at, 'closedReason', r.closed_reason, 'questionsNote', r.questions_note,
      'expiresAt', r.expires_at
    ),
    'you', case when member then jsonb_build_object('pid', me.id, 'role', me.role, 'status', me.status, 'ready', me.ready, 'team', me.team, 'host', is_host) end,
    'players', players,
    'pending', pending,
    'question', question,
    'reveal', reveal,
    'teams', teams,
    'final', final,
    'chat', chat,
    'reactions', reactions,
    'events', events
  );
end;
$$;

-- Every call from a student goes through here: tidy, catch the room up, and check they are in it.
create or replace function public.qr_member(p_room uuid, p_user text) returns text language plpgsql as $$
declare
  p public.quiz_room_players;
begin
  perform public.qr_advance(p_room);
  if not exists (select 1 from public.quiz_rooms where id = p_room) then return 'not_found'; end if;
  select * into p from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if not found or p.status = 'left' then return 'not_member'; end if;
  if p.status = 'removed' then return 'removed'; end if;
  return null;
end;
$$;

create or replace function public.qr_refuse(p_error text) returns jsonb language sql immutable as $$
  select jsonb_build_object('ok', false, 'error', p_error)
$$;

/* ------------------------------------------------------------------ what the server calls */

-- A new room. `p_settings` and `p_questions` were checked by our server (src/server/study-rooms.ts). For Quick Match
-- (`quick: true`) the room is only made when no open room fits after all (checked again under a lock, so two students
-- matching at the same moment end up together rather than in two empty rooms).
create or replace function public.qr_create(p_user text, p_settings jsonb, p_questions jsonb, p_country text) returns jsonb language plpgsql as $$
declare
  s jsonb := coalesce(p_settings, '{}'::jsonb);
  new_id uuid := gen_random_uuid();
  sess_id uuid := gen_random_uuid();
  tries integer := 0;
  n integer;
  r public.quiz_rooms;
  found_room uuid;
begin
  perform public.qr_tidy();
  if coalesce((s ->> 'quick')::boolean, false) then
    perform pg_advisory_xact_lock(hashtext('quiz-room-quick-match'));
    found_room := public.qr_find_match(p_user, s);
    if found_room is not null then
      return public.qr_join(p_user, null, found_room, null, false, p_country);
    end if;
  end if;
  if coalesce(jsonb_array_length(p_questions), 0) = 0 then
    return public.qr_refuse('no_questions');
  end if;
  perform public.qr_leave_others(p_user, null);

  loop
    begin
      insert into public.quiz_rooms (id, code, name, visibility, mode, host_id, level, subject, topic, difficulty, language,
                                     question_count, time_per_question, max_players, source, password_hash, approval, chat, quick,
                                     scheduled_at, questions_note, session_id, session_number)
      values (new_id, public.qr_new_code(), s ->> 'name', s ->> 'visibility', coalesce(s ->> 'mode', 'classic'), p_user, s ->> 'level',
              s ->> 'subject', nullif(s ->> 'topic', ''), s ->> 'difficulty', s ->> 'language', (s ->> 'questionCount')::integer,
              (s ->> 'timePerQuestion')::integer, (s ->> 'maxPlayers')::integer, s ->> 'source',
              public.qr_password_hash(new_id, s ->> 'password'), coalesce((s ->> 'approval')::boolean, false),
              coalesce((s ->> 'chat')::boolean, true), coalesce((s ->> 'quick')::boolean, false),
              (s ->> 'scheduledAt')::timestamptz, nullif(s ->> 'questionsNote', ''), sess_id, 1);
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 20 then return public.qr_refuse('busy'); end if;
    end;
  end loop;

  select * into r from public.quiz_rooms where id = new_id;
  insert into public.quiz_room_sessions (id, room_id, number, settings, question_count) values (sess_id, new_id, 1, public.qr_session_settings(r), 1);
  n := public.qr_put_questions(sess_id, p_questions);
  update public.quiz_rooms set question_count = n where id = new_id;
  insert into public.quiz_room_players (room_id, user_id, role, team, country)
  values (new_id, p_user, 'host', case when r.mode = 'teams' then 'red' end, p_country);
  perform public.qr_emit(new_id, 'room_created', jsonb_build_object('name', r.name));
  if r.scheduled_at is not null then
    perform public.qr_hook(p_user, 'session_scheduled', new_id, jsonb_build_object('name', r.name, 'at', r.scheduled_at), 'scheduled:' || new_id);
  end if;
  return public.qr_snapshot(new_id, p_user, null);
end;
$$;

-- The best open public room for Quick Match, or null. In order:
--   1. the same level, subject, language and difficulty, and the topic asked for (or any topic when none was asked);
--   2. the same level, subject, language and difficulty, any topic;
--   3. near matches: the same level, subject and language, any difficulty; then the same level and language.
-- Within a tier: a room that has not started yet, then the fullest, then the oldest. A game already running is only
-- joined while fewer than half its questions have been asked. Rooms with someone the student blocked (or who blocked
-- them) as host are never offered.
create or replace function public.qr_find_match(p_user text, p_prefs jsonb) returns uuid language sql stable as $$
  with open_rooms as (
    select r.*, (select count(*) from public.quiz_room_players p where p.room_id = r.id and p.status in ('active', 'pending') and p.role <> 'spectator') as taken
      from public.quiz_rooms r
     where r.visibility = 'public' and not r.locked and r.password_hash is null and not r.approval
       and r.status in ('waiting', 'countdown', 'question', 'locked', 'results', 'next')
       and (r.status = 'waiting' or r.current_index < r.question_count / 2)
       and r.active_at > now() - interval '2 minutes'
       and r.level = p_prefs ->> 'level' and r.language = p_prefs ->> 'language'
       and not public.qr_blocked(p_user, r.host_id)
       and not exists (select 1 from public.quiz_room_players me where me.room_id = r.id and me.user_id = p_user and me.status = 'removed')
  ),
  tiered as (
    select o.*, case
             when o.subject = p_prefs ->> 'subject' and o.difficulty = p_prefs ->> 'difficulty'
                  and (coalesce(p_prefs ->> 'topic', '') = '' or o.topic = p_prefs ->> 'topic') then 1
             when o.subject = p_prefs ->> 'subject' and o.difficulty = p_prefs ->> 'difficulty' then 2
             when o.subject = p_prefs ->> 'subject' then 3
             else 4 end as tier
      from open_rooms o
     where o.taken < o.max_players
  )
  select id from tiered order by tier, (status = 'waiting') desc, taken desc, created_at limit 1
$$;

create or replace function public.qr_quick_match(p_user text, p_prefs jsonb) returns jsonb language plpgsql as $$
declare
  found_room uuid;
  tier integer;
begin
  perform public.qr_tidy();
  found_room := public.qr_find_match(p_user, p_prefs);
  if found_room is null then return jsonb_build_object('ok', true, 'room', null); end if;
  select case
           when r.subject = p_prefs ->> 'subject' and r.difficulty = p_prefs ->> 'difficulty' and (coalesce(p_prefs ->> 'topic', '') = '' or r.topic = p_prefs ->> 'topic') then 1
           when r.subject = p_prefs ->> 'subject' and r.difficulty = p_prefs ->> 'difficulty' then 2
           when r.subject = p_prefs ->> 'subject' then 3 else 4 end
    into tier from public.quiz_rooms r where r.id = found_room;
  return jsonb_build_object('ok', true, 'room', found_room, 'tier', tier);
end;
$$;

-- What the join screen needs to know about a code before joining: nothing secret.
create or replace function public.qr_peek(p_user text, p_code text) returns jsonb language plpgsql as $$
declare
  r public.quiz_rooms;
  taken integer;
begin
  perform public.qr_tidy();
  select * into r from public.quiz_rooms where code = upper(btrim(coalesce(p_code, '')));
  if not found then return public.qr_refuse('not_found'); end if;
  perform public.qr_advance(r.id);
  select * into r from public.quiz_rooms where id = r.id;
  select count(*) into taken from public.quiz_room_players where room_id = r.id and status in ('active', 'pending') and role <> 'spectator';
  return jsonb_build_object('ok', true, 'room', jsonb_build_object(
    'id', r.id, 'name', r.name, 'level', r.level, 'subject', r.subject, 'topic', r.topic, 'difficulty', r.difficulty, 'language', r.language,
    'mode', r.mode, 'status', r.status, 'players', taken, 'maxPlayers', r.max_players, 'hostName', public.qr_name(r.host_id),
    'hasPassword', r.password_hash is not null, 'approval', r.approval, 'locked', r.locked,
    'expired', r.status in ('finished', 'closed') and r.expires_at < now() or (r.status = 'closed'),
    'member', exists (select 1 from public.quiz_room_players p where p.room_id = r.id and p.user_id = p_user and p.status in ('active', 'pending'))
  ));
end;
$$;

-- Joining by code (or by id from Explore and Quick Match). Refusals: not_found, expired (the room has ended), removed
-- (the host removed this student), blocked, locked, password (one is needed), wrong_password, full.
-- A student joins a game in progress as a player while fewer than half its questions have been asked (their missed
-- questions count as not answered), later as a spectator.
create or replace function public.qr_join(p_user text, p_code text, p_room uuid, p_password text, p_spectate boolean, p_country text) returns jsonb language plpgsql as $$
declare
  r public.quiz_rooms;
  me public.quiz_room_players;
  spectate boolean;
  taken integer;
  new_status text;
begin
  perform public.qr_tidy();
  if p_room is null then
    select id into p_room from public.quiz_rooms where code = upper(btrim(coalesce(p_code, '')));
    if p_room is null then return public.qr_refuse('not_found'); end if;
  end if;
  perform public.qr_advance(p_room);
  select * into r from public.quiz_rooms where id = p_room;
  if not found then return public.qr_refuse('not_found'); end if;
  if r.status = 'closed' or (r.status = 'finished' and r.expires_at < now()) then return public.qr_refuse('expired'); end if;

  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if found and me.status in ('active', 'pending') then
    update public.quiz_room_players set last_seen = now() where id = me.id;
    return public.qr_snapshot(p_room, p_user, null);
  end if;
  if found and me.status = 'removed' then return public.qr_refuse('removed'); end if;
  if public.qr_blocked(p_user, r.host_id) then return public.qr_refuse('blocked'); end if;
  if r.locked then return public.qr_refuse('locked'); end if;
  if r.password_hash is not null then
    if coalesce(p_password, '') = '' then return public.qr_refuse('password'); end if;
    if public.qr_password_hash(r.id, p_password) <> r.password_hash then return public.qr_refuse('wrong_password'); end if;
  end if;

  spectate := coalesce(p_spectate, false)
              or (r.status in ('countdown', 'question', 'locked', 'results', 'next') and r.current_index >= r.question_count / 2.0)
              or r.status = 'finished';
  if spectate then
    if (select count(*) from public.quiz_room_players where room_id = p_room and status = 'active' and role = 'spectator') >= public.qr_rule('spectators') then
      return public.qr_refuse('full');
    end if;
  else
    -- Under the room's lock, so two students cannot both take the last place.
    select count(*) into taken from public.quiz_room_players where room_id = p_room and status in ('active', 'pending') and role <> 'spectator';
    if taken >= r.max_players then return public.qr_refuse('full'); end if;
  end if;

  perform public.qr_leave_others(p_user, p_room);
  new_status := case when r.approval and not spectate then 'pending' else 'active' end;
  insert into public.quiz_room_players (room_id, user_id, role, team, status, country)
  values (p_room, p_user, case when spectate then 'spectator' else 'player' end,
          case when r.mode = 'teams' and not spectate then public.qr_open_team(p_room) end, new_status, p_country)
  on conflict (room_id, user_id) do update
     set role = excluded.role, team = coalesce(public.quiz_room_players.team, excluded.team), status = excluded.status,
         country = excluded.country, ready = false, left_at = null, last_seen = now();
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;

  if new_status = 'pending' then
    perform public.qr_emit(p_room, 'approval_requested', jsonb_build_object('pid', me.id, 'name', public.qr_name(p_user)));
  else
    perform public.qr_emit(p_room, 'player_joined', jsonb_build_object('pid', me.id, 'name', public.qr_name(p_user), 'role', me.role));
    perform public.qr_hook(r.host_id, 'player_joined', p_room, jsonb_build_object('name', public.qr_name(p_user), 'room', r.name), 'joined:' || p_room || ':' || p_user);
    if r.quick then
      perform public.qr_hook(p_user, 'match_found', p_room, jsonb_build_object('room', r.name), 'match:' || p_room || ':' || p_user);
    end if;
  end if;
  -- A Quick Match room starts by itself a little after the second student arrives.
  if r.quick and r.status = 'waiting' and r.auto_start_at is null and public.qr_player_count(p_room) >= 2 then
    update public.quiz_rooms set auto_start_at = now() + make_interval(secs => public.qr_rule('auto_start_sec')) where id = p_room;
  end if;
  update public.quiz_rooms set active_at = now() where id = p_room;
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Reading the room. Also how a phone says it is here; a phone that had gone quiet is announced as reconnected.
create or replace function public.qr_state(p_user text, p_room uuid, p_since bigint) returns jsonb language plpgsql as $$
declare
  p public.quiz_room_players;
  refusal text;
begin
  select * into p from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if found and p.status in ('active', 'pending') then
    update public.quiz_room_players set last_seen = now() where id = p.id;
    if p.status = 'active' and p.last_seen < public.qr_here() then
      perform public.qr_emit(p_room, 'player_reconnected', jsonb_build_object('pid', p.id, 'name', public.qr_name(p_user)));
    end if;
  end if;
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  update public.quiz_rooms set active_at = now() where id = p_room and status <> 'closed';
  return public.qr_snapshot(p_room, p_user, p_since);
end;
$$;

-- One answer per question, never changed. Refusals: not_open (no question is open, or it is another one),
-- spectator, pending. A second answer returns the first one with `already: true`.
create or replace function public.qr_answer(p_user text, p_room uuid, p_index integer, p_choice integer) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  me public.quiz_room_players;
  q public.quiz_room_questions;
  response integer;
  inserted boolean;
  answered integer;
  eligible integer;
begin
  update public.quiz_room_players set last_seen = now() where room_id = p_room and user_id = p_user and status = 'active';
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if me.status = 'pending' then return public.qr_refuse('pending'); end if;
  if me.role = 'spectator' then return public.qr_refuse('spectator'); end if;

  if exists (select 1 from public.quiz_room_answers where session_id = r.session_id and idx = p_index and user_id = p_user and answered_at is not null) then
    return public.qr_snapshot(p_room, p_user, null) || jsonb_build_object('already', true);
  end if;
  -- `qr_member` already closed the question if its time (plus the grace for the network) has run out.
  if r.status <> 'question' or r.current_index <> p_index then
    return public.qr_refuse('not_open');
  end if;
  select * into q from public.quiz_room_questions where session_id = r.session_id and idx = p_index;
  if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(q.options) then return public.qr_refuse('bad_request'); end if;

  response := least(r.time_per_question * 1000, greatest(0, floor(extract(epoch from (now() - q.started_at)) * 1000)))::integer;
  insert into public.quiz_room_answers (session_id, idx, user_id, choice, response_ms, answered_at)
  values (r.session_id, p_index, p_user, p_choice, response, now())
  on conflict do nothing;
  inserted := found;
  if not inserted then
    return public.qr_snapshot(p_room, p_user, null) || jsonb_build_object('already', true);
  end if;

  select count(*) into answered from public.quiz_room_answers where session_id = r.session_id and idx = p_index and answered_at is not null;
  perform public.qr_emit(p_room, 'answer_submitted', jsonb_build_object('index', p_index, 'pid', me.id, 'answered', answered));
  -- Everyone who is here has answered: close the question now instead of waiting for the clock.
  select count(*) into eligible from public.quiz_room_players
   where room_id = p_room and status = 'active' and role <> 'spectator' and last_seen > public.qr_here()
     and not exists (select 1 from public.quiz_room_answers an where an.session_id = r.session_id and an.idx = p_index and an.user_id = quiz_room_players.user_id and an.answered_at is not null);
  if eligible = 0 then
    update public.quiz_rooms set phase_ends_at = now() where id = p_room;
    perform public.qr_advance(p_room);
  end if;
  return public.qr_snapshot(p_room, p_user, null) || jsonb_build_object('already', false);
end;
$$;

create or replace function public.qr_ready(p_user text, p_room uuid, p_ready boolean) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  me public.quiz_room_players;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if r.status <> 'waiting' or me.status <> 'active' or me.role = 'spectator' then return public.qr_refuse('not_open'); end if;
  update public.quiz_room_players set ready = coalesce(p_ready, false), last_seen = now() where id = me.id;
  perform public.qr_emit(p_room, 'player_ready', jsonb_build_object('pid', me.id, 'ready', coalesce(p_ready, false)));
  -- Quick Match: everyone ready (two at least) starts the game straight away.
  if r.quick and public.qr_player_count(p_room) >= 2
     and not exists (select 1 from public.quiz_room_players where room_id = p_room and status = 'active' and role <> 'spectator' and not ready) then
    perform public.qr_begin_countdown(p_room, now());
  end if;
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Host only. Starts the countdown; a host may start alone (a practice run) or before everyone is ready.
create or replace function public.qr_start(p_user text, p_room uuid) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  if r.host_id <> p_user then return public.qr_refuse('forbidden'); end if;
  if r.status <> 'waiting' then return public.qr_refuse('not_open'); end if;
  if not exists (select 1 from public.quiz_room_questions where session_id = r.session_id) then return public.qr_refuse('no_questions'); end if;
  perform public.qr_begin_countdown(p_room, now());
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Host only: lock / unlock, remove, promote, approve / deny, end, new_code, chat on|off, approval on|off, team.
create or replace function public.qr_host(p_user text, p_room uuid, p_action text, p_target uuid, p_value text) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  t public.quiz_room_players;
  tries integer := 0;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  if r.host_id <> p_user then return public.qr_refuse('forbidden'); end if;
  if r.status = 'closed' then return public.qr_refuse('not_open'); end if;
  if p_target is not null then
    select * into t from public.quiz_room_players where id = p_target and room_id = p_room;
    if not found then return public.qr_refuse('not_found'); end if;
    if t.user_id = p_user then return public.qr_refuse('bad_request'); end if;
  end if;

  case p_action
    when 'lock', 'unlock' then
      update public.quiz_rooms set locked = (p_action = 'lock'), updated_at = now() where id = p_room;
      perform public.qr_emit(p_room, case when p_action = 'lock' then 'room_locked' else 'room_unlocked' end, '{}'::jsonb);
    when 'remove' then
      if t.id is null then return public.qr_refuse('bad_request'); end if;
      perform public.qr_drop(p_room, t.user_id, 'removed');
    when 'promote' then
      if t.id is null or t.status <> 'active' or t.role <> 'player' then return public.qr_refuse('bad_request'); end if;
      update public.quiz_room_players set role = 'player' where room_id = p_room and user_id = p_user;
      update public.quiz_room_players set role = 'host' where id = t.id;
      update public.quiz_rooms set host_id = t.user_id, updated_at = now() where id = p_room;
      perform public.qr_emit(p_room, 'host_changed', jsonb_build_object('pid', t.id, 'name', public.qr_name(t.user_id)));
    when 'approve' then
      if t.id is null or t.status <> 'pending' then return public.qr_refuse('bad_request'); end if;
      update public.quiz_room_players set status = 'active', joined_at = now() where id = t.id;
      perform public.qr_emit(p_room, 'player_approved', jsonb_build_object('pid', t.id, 'name', public.qr_name(t.user_id)));
    when 'deny' then
      if t.id is null or t.status <> 'pending' then return public.qr_refuse('bad_request'); end if;
      update public.quiz_room_players set status = 'removed', left_at = now() where id = t.id;
    when 'end' then
      perform public.qr_close(p_room, 'host_ended');
    when 'new_code' then
      if r.status <> 'waiting' then return public.qr_refuse('not_open'); end if;
      loop
        begin
          update public.quiz_rooms set code = public.qr_new_code(), expires_at = now() + interval '24 hours', updated_at = now() where id = p_room;
          exit;
        exception when unique_violation then
          tries := tries + 1;
          if tries > 20 then return public.qr_refuse('busy'); end if;
        end;
      end loop;
      perform public.qr_emit(p_room, 'code_changed', '{}'::jsonb);
    when 'chat' then
      update public.quiz_rooms set chat = (p_value = 'on'), updated_at = now() where id = p_room;
      perform public.qr_emit(p_room, 'settings_changed', jsonb_build_object('chat', p_value = 'on'));
    when 'approval' then
      update public.quiz_rooms set approval = (p_value = 'on' and r.visibility = 'private'), updated_at = now() where id = p_room;
      perform public.qr_emit(p_room, 'settings_changed', jsonb_build_object('approval', p_value = 'on'));
    when 'team' then
      if t.id is null or r.mode <> 'teams' or p_value not in ('red', 'blue') or r.status <> 'waiting' then return public.qr_refuse('bad_request'); end if;
      update public.quiz_room_players set team = p_value where id = t.id;
      perform public.qr_emit(p_room, 'team_changed', jsonb_build_object('pid', t.id, 'team', p_value));
    else
      return public.qr_refuse('bad_request');
  end case;
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Host only, while waiting: new settings (and the questions our server picked for them). Everyone's "ready" is cleared.
-- `password`: absent keeps it, '' removes it, anything else sets it.
create or replace function public.qr_settings(p_user text, p_room uuid, p_settings jsonb, p_questions jsonb) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  s jsonb := coalesce(p_settings, '{}'::jsonb);
  n integer;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  if r.host_id <> p_user then return public.qr_refuse('forbidden'); end if;
  if r.status <> 'waiting' then return public.qr_refuse('not_open'); end if;
  if (select count(*) from public.quiz_room_players where room_id = p_room and status in ('active', 'pending') and role <> 'spectator') > (s ->> 'maxPlayers')::integer then
    return public.qr_refuse('full');
  end if;
  update public.quiz_rooms
     set name = s ->> 'name', visibility = s ->> 'visibility', mode = coalesce(s ->> 'mode', mode), level = s ->> 'level',
         subject = s ->> 'subject', topic = nullif(s ->> 'topic', ''), difficulty = s ->> 'difficulty', language = s ->> 'language',
         time_per_question = (s ->> 'timePerQuestion')::integer, max_players = (s ->> 'maxPlayers')::integer, source = s ->> 'source',
         approval = coalesce((s ->> 'approval')::boolean, approval) and s ->> 'visibility' = 'private',
         chat = coalesce((s ->> 'chat')::boolean, chat),
         password_hash = case when s ->> 'visibility' = 'public' then null
                              when s ? 'password' then public.qr_password_hash(id, s ->> 'password') else password_hash end,
         questions_note = nullif(s ->> 'questionsNote', ''), updated_at = now()
   where id = p_room;
  if p_questions is not null and jsonb_array_length(p_questions) > 0 then
    n := public.qr_put_questions(r.session_id, p_questions);
    update public.quiz_rooms set question_count = n where id = p_room;
  end if;
  select * into r from public.quiz_rooms where id = p_room;
  update public.quiz_room_sessions set settings = public.qr_session_settings(r) where id = r.session_id;
  if r.mode = 'teams' then
    update public.quiz_room_players p set team = coalesce(p.team, 'red') where p.room_id = p_room and p.role <> 'spectator';
  else
    update public.quiz_room_players set team = null where room_id = p_room;
  end if;
  update public.quiz_room_players set ready = false where room_id = p_room;
  perform public.qr_emit(p_room, 'settings_changed', '{}'::jsonb);
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- Host only, after a game: a new game in the same room with the same group (new questions, the same ones, harder, or
-- another topic: our server works out which and sends them). Players who left are invited back.
create or replace function public.qr_rematch(p_user text, p_room uuid, p_settings jsonb, p_questions jsonb) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  sess_id uuid := gen_random_uuid();
  prev uuid;
  s jsonb := coalesce(p_settings, '{}'::jsonb);
  n integer;
  gone record;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  if r.host_id <> p_user then return public.qr_refuse('forbidden'); end if;
  if r.status <> 'finished' then return public.qr_refuse('not_open'); end if;
  if coalesce(jsonb_array_length(p_questions), 0) = 0 then return public.qr_refuse('no_questions'); end if;
  prev := r.session_id;
  update public.quiz_rooms
     set status = 'waiting', phase_ends_at = null, current_index = 0, session_id = sess_id, session_number = session_number + 1,
         topic = coalesce(nullif(s ->> 'topic', ''), case when s ? 'topic' then null else topic end),
         difficulty = coalesce(s ->> 'difficulty', difficulty), source = coalesce(s ->> 'source', source),
         questions_note = nullif(s ->> 'questionsNote', ''), expires_at = now() + interval '24 hours', updated_at = now(), active_at = now()
   where id = p_room;
  select * into r from public.quiz_rooms where id = p_room;
  insert into public.quiz_room_sessions (id, room_id, number, settings, question_count) values (sess_id, p_room, r.session_number, public.qr_session_settings(r), 1);
  n := public.qr_put_questions(sess_id, p_questions);
  update public.quiz_rooms set question_count = n where id = p_room;
  update public.quiz_room_players set ready = false where room_id = p_room;
  for gone in select res.user_id from public.quiz_room_results res
               where res.session_id = prev and not exists (select 1 from public.quiz_room_players p where p.room_id = p_room and p.user_id = res.user_id and p.status = 'active') loop
    insert into public.quiz_room_invitations (room_id, session_id, from_user, to_user) values (p_room, sess_id, p_user, gone.user_id) on conflict do nothing;
    perform public.qr_hook(gone.user_id, 'room_invited', p_room, jsonb_build_object('room', r.name, 'from', public.qr_name(p_user), 'code', r.code), 'invite:' || sess_id || ':' || gone.user_id);
  end loop;
  perform public.qr_emit(p_room, 'rematch_started', jsonb_build_object('sessionNumber', r.session_number));
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

create or replace function public.qr_switch_team(p_user text, p_room uuid, p_team text) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  me public.quiz_room_players;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if r.mode <> 'teams' or r.status <> 'waiting' or me.role = 'spectator' or p_team not in ('red', 'blue') then return public.qr_refuse('bad_request'); end if;
  update public.quiz_room_players set team = p_team, ready = false where id = me.id;
  perform public.qr_emit(p_room, 'team_changed', jsonb_build_object('pid', me.id, 'team', p_team));
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

create or replace function public.qr_leave(p_user text, p_room uuid) returns jsonb language plpgsql as $$
begin
  perform public.qr_advance(p_room);
  perform public.qr_drop(p_room, p_user, 'left');
  return jsonb_build_object('ok', true);
end;
$$;

-- A preset reaction. Spectators have two (clap, wow); players have all of them. At most one every 1.5 seconds.
create or replace function public.qr_react(p_user text, p_room uuid, p_kind text) returns jsonb language plpgsql as $$
declare
  refusal text;
  me public.quiz_room_players;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if me.status <> 'active' then return public.qr_refuse('pending'); end if;
  if p_kind is null or p_kind not in ('clap', 'fire', 'wow', 'laugh', 'heart', 'think')
     or (me.role = 'spectator' and p_kind not in ('clap', 'wow')) then
    return public.qr_refuse('bad_request');
  end if;
  if me.reaction_at is null or me.reaction_at < now() - interval '1.5 seconds' then
    update public.quiz_room_players set reaction = p_kind, reaction_at = now(), last_seen = now() where id = me.id;
    perform public.qr_emit(p_room, 'reaction', jsonb_build_object('pid', me.id, 'kind', p_kind));
  end if;
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

-- A lobby message (already checked by our server). Never during a game; at most one every 3 seconds and 8 a minute.
create or replace function public.qr_chat(p_user text, p_room uuid, p_body text) returns jsonb language plpgsql as $$
declare
  refusal text;
  r public.quiz_rooms;
  me public.quiz_room_players;
  new_id bigint;
begin
  refusal := public.qr_member(p_room, p_user);
  if refusal is not null then return public.qr_refuse(refusal); end if;
  select * into r from public.quiz_rooms where id = p_room;
  select * into me from public.quiz_room_players where room_id = p_room and user_id = p_user;
  if me.status <> 'active' then return public.qr_refuse('pending'); end if;
  if not r.chat or r.status not in ('waiting', 'finished') then return public.qr_refuse('chat_off'); end if;
  if p_body is null or char_length(btrim(p_body)) = 0 or char_length(p_body) > 200 then return public.qr_refuse('bad_request'); end if;
  if exists (select 1 from public.quiz_room_chat where room_id = p_room and user_id = p_user and created_at > now() - interval '3 seconds')
     or (select count(*) from public.quiz_room_chat where room_id = p_room and user_id = p_user and created_at > now() - interval '1 minute') >= 8 then
    return public.qr_refuse('slow_down');
  end if;
  insert into public.quiz_room_chat (room_id, user_id, body) values (p_room, p_user, btrim(p_body)) returning id into new_id;
  perform public.qr_emit(p_room, 'chat_message', jsonb_build_object('id', new_id, 'pid', me.id));
  return public.qr_snapshot(p_room, p_user, null);
end;
$$;

create or replace function public.qr_report(p_user text, p_room uuid, p_target uuid, p_reason text, p_block boolean) returns jsonb language plpgsql as $$
declare
  t public.quiz_room_players;
begin
  select * into t from public.quiz_room_players where id = p_target and room_id = p_room;
  if not found or t.user_id = p_user then return public.qr_refuse('not_found'); end if;
  if not exists (select 1 from public.quiz_room_players where room_id = p_room and user_id = p_user) then return public.qr_refuse('not_member'); end if;
  if p_reason is not null then
    insert into public.quiz_room_reports (room_id, reporter, reported, reason) values (p_room, p_user, t.user_id, p_reason) on conflict do nothing;
  end if;
  if coalesce(p_block, false) then
    insert into public.quiz_room_blocks (blocker, blocked) values (p_user, t.user_id) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Explore: open public rooms. Filters (all optional): q, level, subject, topic, difficulty, language, status
-- ('waiting' | 'playing'), free (only rooms with a place). Sort: popular (most people in it), newest, soon (starting
-- soonest), players (most players). Hosts the student blocked, or who blocked them, are left out.
create or replace function public.qr_explore(p_user text, p_filters jsonb) returns jsonb language plpgsql as $$
declare
  f jsonb := coalesce(p_filters, '{}'::jsonb);
  result jsonb;
begin
  perform public.qr_tidy();
  with rooms as (
    select r.*,
           (select count(*) from public.quiz_room_players p where p.room_id = r.id and p.status = 'active' and p.role <> 'spectator') as players,
           (select count(*) from public.quiz_room_players p where p.room_id = r.id and p.status = 'active') as people,
           (select coalesce(jsonb_agg(distinct p.country), '[]'::jsonb) from public.quiz_room_players p where p.room_id = r.id and p.status = 'active' and p.country is not null) as flags
      from public.quiz_rooms r
     where r.visibility = 'public' and r.status not in ('finished', 'closed') and r.active_at > now() - interval '10 minutes'
       and not public.qr_blocked(p_user, r.host_id)
       and (coalesce(f ->> 'level', '') = '' or r.level = f ->> 'level')
       and (coalesce(f ->> 'subject', '') = '' or r.subject = f ->> 'subject')
       and (coalesce(f ->> 'topic', '') = '' or r.topic = f ->> 'topic')
       and (coalesce(f ->> 'difficulty', '') = '' or r.difficulty = f ->> 'difficulty')
       and (coalesce(f ->> 'language', '') = '' or r.language = f ->> 'language')
       and (coalesce(f ->> 'status', '') = '' or (f ->> 'status' = 'waiting' and r.status = 'waiting') or (f ->> 'status' = 'playing' and r.status <> 'waiting'))
       and (coalesce(f ->> 'q', '') = '' or r.name ilike '%' || (f ->> 'q') || '%' or r.topic ilike '%' || (f ->> 'q') || '%' or r.subject ilike '%' || (f ->> 'q') || '%')
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'name', x.name, 'level', x.level, 'subject', x.subject, 'topic', x.topic, 'difficulty', x.difficulty,
           'language', x.language, 'mode', x.mode, 'players', x.players, 'maxPlayers', x.max_players, 'flags', x.flags,
           'hostName', public.qr_name(x.host_id), 'hostAvatar', (select data ->> 'avatar' from public.user_data where user_id = x.host_id and key = 'profile'),
           'status', x.status, 'startsAt', coalesce(x.auto_start_at, x.scheduled_at), 'questionCount', x.question_count,
           'timePerQuestion', x.time_per_question, 'createdAt', x.created_at, 'quick', x.quick
         ) order by x.ord), '[]'::jsonb)
    into result
    from (
      select rooms.*, row_number() over (order by
               case when f ->> 'sort' = 'newest' then extract(epoch from rooms.created_at) end desc nulls last,
               case when f ->> 'sort' = 'soon' then extract(epoch from coalesce(rooms.auto_start_at, rooms.scheduled_at, rooms.created_at + interval '1 day')) end asc nulls last,
               case when f ->> 'sort' = 'players' then rooms.players end desc nulls last,
               rooms.people desc, rooms.created_at desc) as ord
        from rooms
       where not coalesce((f ->> 'free')::boolean, false) or rooms.players < rooms.max_players
       order by ord
       limit 50
    ) x;
  return jsonb_build_object('ok', true, 'now', now(), 'rooms', result);
end;
$$;

-- What the Study Rooms home shows at the top, counted from the rooms themselves: students in a room whose phone checked in
-- during the last minute, open public and private rooms with someone in them, and how many countries students chose to show.
create or replace function public.qr_live_stats() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'ok', true,
    'students', (select count(distinct p.user_id) from public.quiz_room_players p join public.quiz_rooms r on r.id = p.room_id
                  where p.status = 'active' and r.status not in ('finished', 'closed') and p.last_seen > now() - interval '60 seconds'),
    'rooms', (select count(*) from public.quiz_rooms r where r.status not in ('finished', 'closed') and r.active_at > now() - interval '2 minutes'),
    'countries', (select count(distinct p.country) from public.quiz_room_players p join public.quiz_rooms r on r.id = p.room_id
                   where p.status = 'active' and p.country is not null and r.status not in ('finished', 'closed') and p.last_seen > now() - interval '60 seconds')
  )
$$;

-- The room the student is in now (waiting or playing), so the app can take them back to it.
create or replace function public.qr_mine(p_user text) returns jsonb language sql stable as $$
  select coalesce((select jsonb_build_object('id', r.id, 'status', r.status, 'name', r.name)
                     from public.quiz_room_players p join public.quiz_rooms r on r.id = p.room_id
                    where p.user_id = p_user and p.status in ('active', 'pending') and r.status not in ('finished', 'closed')
                    order by p.joined_at desc limit 1), 'null'::jsonb)
$$;

-- History: the student's finished games, newest first.
create or replace function public.qr_history(p_user text, p_limit integer) returns jsonb language sql stable as $$
  select jsonb_build_object('ok', true, 'games', coalesce(jsonb_agg(g.j order by g.finished_at desc), '[]'::jsonb))
    from (
      select s.finished_at, jsonb_build_object(
               'sessionId', s.id, 'name', s.settings ->> 'name', 'finishedAt', s.finished_at, 'level', s.settings ->> 'level',
               'subject', s.settings ->> 'subject', 'topic', s.settings ->> 'topic', 'mode', s.settings ->> 'mode',
               'players', (select count(*) from public.quiz_room_results o where o.session_id = s.id),
               'rank', res.rank, 'score', res.score, 'correct', res.correct, 'questions', s.question_count, 'awards', to_jsonb(res.awards),
               'team', res.team, 'winnerTeam', s.winner_team) as j
        from public.quiz_room_results res join public.quiz_room_sessions s on s.id = res.session_id
       where res.user_id = p_user and s.status = 'finished'
       order by s.finished_at desc
       limit least(greatest(coalesce(p_limit, 30), 1), 100)
    ) g
$$;

-- One past game in detail: every question with the student's answer, the correct answer and why, points and time, and
-- their rank after each question. Only for a student who played in it.
create or replace function public.qr_game(p_user text, p_session uuid) returns jsonb language plpgsql stable as $$
declare
  s public.quiz_room_sessions;
  mine public.quiz_room_results;
begin
  select * into s from public.quiz_room_sessions where id = p_session and status = 'finished';
  if not found then return public.qr_refuse('not_found'); end if;
  select * into mine from public.quiz_room_results where session_id = p_session and user_id = p_user;
  if not found then return public.qr_refuse('not_found'); end if;
  return jsonb_build_object(
    'ok', true,
    'game', jsonb_build_object(
      'sessionId', s.id, 'settings', s.settings, 'finishedAt', s.finished_at, 'winnerTeam', s.winner_team, 'questionCount', s.question_count,
      'you', jsonb_build_object('rank', mine.rank, 'score', mine.score, 'correct', mine.correct, 'wrong', mine.wrong, 'unanswered', mine.unanswered,
                                'accuracy', mine.accuracy, 'avgMs', mine.avg_ms, 'longestStreak', mine.longest_streak, 'awards', to_jsonb(mine.awards), 'team', mine.team),
      'questions', (select coalesce(jsonb_agg(jsonb_build_object(
                       'index', q.idx, 'prompt', q.prompt, 'options', q.options, 'correct', q.correct, 'explanation', q.explanation, 'kind', q.kind, 'media', q.media,
                       'choice', an.choice, 'isCorrect', an.correct, 'points', coalesce(an.points, 0), 'speedBonus', coalesce(an.speed_bonus, 0),
                       'streakBonus', coalesce(an.streak_bonus, 0), 'responseMs', an.response_ms, 'rank', an.rank_after, 'asked', an.user_id is not null
                     ) order by q.idx), '[]'::jsonb)
                      from public.quiz_room_questions q
                      left join public.quiz_room_answers an on an.session_id = q.session_id and an.idx = q.idx and an.user_id = p_user
                     where q.session_id = p_session),
      'standings', (select coalesce(jsonb_agg(jsonb_build_object(
                       'pid', res.pid, 'name', public.qr_name(res.user_id), 'you', res.user_id = p_user, 'rank', res.rank, 'score', res.score,
                       'correct', res.correct, 'accuracy', res.accuracy, 'team', res.team, 'awards', to_jsonb(res.awards)
                     ) order by res.rank, res.score desc), '[]'::jsonb)
                      from public.quiz_room_results res where res.session_id = p_session)
    )
  );
end;
$$;

-- Rewards not yet added to the student's XP on a phone, with their coins and achievements so far.
create or replace function public.qr_rewards(p_user text) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'ok', true,
    'unclaimed', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'xp', xp, 'coins', coins, 'answered', answered,
                                                               'correct', correct, 'level', level, 'sessionId', session_id) order by created_at), '[]'::jsonb)
                    from public.quiz_room_rewards where user_id = p_user and claimed_at is null),
    'coins', (select coalesce(sum(coins), 0) from public.quiz_room_rewards where user_id = p_user),
    'games', (select count(*) from public.quiz_room_results where user_id = p_user),
    'wins', (select count(*) from public.quiz_room_results res where res.user_id = p_user and res.rank = 1
               and (select count(*) from public.quiz_room_results o where o.session_id = res.session_id) >= 2),
    'achievements', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'earnedAt', earned_at) order by earned_at), '[]'::jsonb)
                       from public.quiz_room_achievements where user_id = p_user)
  )
$$;

-- The phone added these rewards: they are never handed out again.
-- `p_ids` is a JSON array of reward ids (JSON rather than uuid[] so every caller, PostgREST or not, can send it).
drop function if exists public.qr_rewards_ack(text, uuid[]);
create or replace function public.qr_rewards_ack(p_user text, p_ids jsonb) returns jsonb language plpgsql as $$
declare
  n integer;
begin
  update public.quiz_room_rewards set claimed_at = now()
   where user_id = p_user and claimed_at is null
     and id::text in (select jsonb_array_elements_text(case when jsonb_typeof(p_ids) = 'array' then p_ids else '[]'::jsonb end));
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'claimed', n);
end;
$$;

-- For the notification dispatcher: takes up to p_limit hooks not yet delivered and marks them delivered.
create or replace function public.qr_hooks_take(p_limit integer) returns jsonb language plpgsql as $$
declare
  result jsonb;
begin
  with taken as (
    update public.quiz_room_hooks h set delivered_at = now()
     where h.id in (select id from public.quiz_room_hooks where delivered_at is null order by id limit least(greatest(coalesce(p_limit, 50), 1), 500) for update skip locked)
    returning h.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'userId', user_id, 'kind', kind, 'roomId', room_id, 'payload', payload) order by id), '[]'::jsonb)
    into result from taken;
  return result;
end;
$$;

-- Account deletion: the student leaves every room, and everything about them here is removed.
create or replace function public.qr_delete_user(p_user text) returns integer language plpgsql as $$
declare
  n integer;
begin
  perform public.qr_leave_others(p_user, null);
  delete from public.quiz_room_answers where user_id = p_user;
  delete from public.quiz_room_results where user_id = p_user;
  delete from public.quiz_room_rewards where user_id = p_user;
  delete from public.quiz_room_achievements where user_id = p_user;
  delete from public.quiz_room_chat where user_id = p_user;
  delete from public.quiz_room_invitations where from_user = p_user or to_user = p_user;
  delete from public.quiz_room_blocks where blocker = p_user or blocked = p_user;
  delete from public.quiz_room_reports where reporter = p_user;
  delete from public.quiz_room_hooks where user_id = p_user;
  delete from public.quiz_room_players where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
declare
  fn record;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.quiz_rooms, public.quiz_room_sessions, public.quiz_room_players, public.quiz_room_questions,
      public.quiz_room_answers, public.quiz_room_results, public.quiz_room_achievements, public.quiz_room_rewards,
      public.quiz_room_invitations, public.quiz_room_reports, public.quiz_room_blocks, public.quiz_room_chat,
      public.quiz_room_events, public.quiz_room_hooks from anon, authenticated;
    for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname like 'qr\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end loop;
  end if;
end;
$$;
