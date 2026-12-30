-- BoshPlus "Mock Exam Day": everyone on a course sits the same papers at the same hours, then sees a score and a private rank.
--
-- Run this once in the Supabase SQL editor, after 0031_invites.sql. It can be run again safely.
--
-- Nothing shows in the app until the owner loads a day. A day is loaded from a file of teacher-checked papers with
--     node scripts/backend/load-mock-day.mjs my-day.json          (see docs/mock-exam-day.md)
-- which calls mock_load below. To call a day off:   update public.mock_events set status = 'cancelled' where id = '...';
--
-- The rules, all decided here and never on the phone:
--   * The questions are sent early, locked; the key leaves the database at the start hour, never before.
--   * The right answers never leave the database before the results hour, for anybody.
--   * The doors close 15 minutes after the start. The end is the same clock time for everyone.
--   * Answers that reach us within `arrive` minutes of the end (90) count for the rank. Later ones still get a score.
--   * A missed paper can be sat later with its own timer: a score, no rank.
--   * With fewer than `rank_min` students ranked in a paper there is a score but no rank.
--   * A rank is only ever told to the student it belongs to. The top ten shows a first name only if that student said yes.

do $$
begin
  if to_regclass('public.user_data') is null or to_regprocedure('public.forum_avatar(text)') is null or to_regprocedure('public.invite_name(text)') is null then
    raise exception 'Run the earlier migrations first (this one needs 0001, 0030 and 0031).';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

create table if not exists public.mock_events (
  id            text        primary key check (id ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  path          text        not null check (path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  day           date        not null,
  -- When everyone can open their results.
  results_at    timestamptz not null,
  rank_min      integer     not null default 20 check (rank_min between 2 and 1000),
  status        text        not null default 'draft' check (status in ('draft', 'open', 'cancelled')),
  -- Who checked the papers, for the owner's records ("two teachers, December 2026"). Never sent to the app.
  checked_by    text        check (checked_by is null or length(checked_by) <= 200),
  created_at    timestamptz not null default now()
);

create table if not exists public.mock_papers (
  id         uuid        primary key default gen_random_uuid(),
  event_id   text        not null references public.mock_events (id) on delete cascade,
  idx        smallint    not null check (idx between 0 and 9),
  subject_id text        not null check (length(subject_id) between 1 and 60),
  subject    text        not null check (length(subject) between 1 and 80),
  subject_fr text        check (subject_fr is null or length(subject_fr) between 1 and 80),
  starts_at  timestamptz not null,
  minutes    integer     not null check (minutes between 5 and 240),
  doors      integer     not null default 15 check (doors between 1 and 60),
  -- Minutes after the end in which answers may still arrive and be ranked (a phone without signal).
  arrive     integer     not null default 90 check (arrive between 0 and 600),
  -- 32 random bytes in hex: what the questions are locked with until starts_at.
  key        text        not null default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')) check (key ~ '^[0-9a-f]{64}$'),
  -- How everyone did, worked out once after the results hour (and again when late papers arrive), not on every visit.
  stats      jsonb,
  stats_at   timestamptz,
  unique (event_id, idx)
);

create table if not exists public.mock_questions (
  paper_id    uuid     not null references public.mock_papers (id) on delete cascade,
  idx         smallint not null check (idx between 0 and 119),
  prompt      text     not null check (length(prompt) between 1 and 4000),
  options     jsonb    not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 5),
  correct     smallint not null check (correct between 0 and 4),
  topic       text     not null check (length(topic) between 1 and 80),
  explanation text     not null default '' check (length(explanation) <= 4000),
  primary key (paper_id, idx)
);

create table if not exists public.mock_seats (
  event_id  text        not null references public.mock_events (id) on delete cascade,
  user_id   text        not null check (length(user_id) between 4 and 128),
  -- 1, 2, 3... in the order students booked: room 1 holds the first fifty.
  seat      integer     not null check (seat >= 1),
  papers    uuid[]      not null check (cardinality(papers) between 1 and 10),
  -- Whether this student's first name may show in the top ten.
  show_name boolean     not null default false,
  booked_at timestamptz not null default now(),
  primary key (event_id, user_id),
  unique (event_id, seat)
);

create table if not exists public.mock_sits (
  paper_id    uuid        not null references public.mock_papers (id) on delete cascade,
  user_id     text        not null check (length(user_id) between 4 and 128),
  opened_at   timestamptz not null default now(),
  -- True for a paper sat after the day: its own timer, a score, never a rank.
  late        boolean     not null default false,
  deadline    timestamptz not null,
  finished_at timestamptz,
  -- When the finished paper reached us; saved_at is the last time any answer did.
  received_at timestamptz,
  saved_at    timestamptz,
  -- Filled in after the results hour, never before.
  score       integer,
  ranked      boolean,
  -- The first opening of the envelope: its XP is given to that one and never again.
  claim       text        check (claim is null or length(claim) between 8 and 64),
  primary key (paper_id, user_id)
);
create index if not exists mock_sits_score on public.mock_sits (paper_id, score desc) where ranked;

create table if not exists public.mock_answers (
  paper_id uuid     not null,
  user_id  text     not null,
  idx      smallint not null check (idx between 0 and 119),
  choice   smallint check (choice is null or choice between 0 and 4),
  seq      integer  not null check (seq >= 0),
  primary key (paper_id, user_id, idx),
  foreign key (paper_id, user_id) references public.mock_sits (paper_id, user_id) on delete cascade
);

-- Who is in the waiting room right now (a phone says so every few seconds).
create table if not exists public.mock_waiting (
  paper_id uuid        not null references public.mock_papers (id) on delete cascade,
  user_id  text        not null,
  seen_at  timestamptz not null default now(),
  primary key (paper_id, user_id)
);

alter table public.mock_events enable row level security;
alter table public.mock_papers enable row level security;
alter table public.mock_questions enable row level security;
alter table public.mock_seats enable row level security;
alter table public.mock_sits enable row level security;
alter table public.mock_answers enable row level security;
alter table public.mock_waiting enable row level security;

/* ------------------------------------------------------------------ the owner loads a day */

-- Loads or corrects a day from one JSON document (see docs/mock-exam-day.md). Raises a plain message when something is wrong with
-- it, and changes nothing then. A day somebody has already sat cannot be changed any more.
create or replace function public.mock_load(p jsonb)
returns jsonb
language plpgsql
as $$
declare
  ev text := p ->> 'id';
  paper jsonb;
  q jsonb;
  n integer := 0;
  m integer;
  pid uuid;
  total integer := 0;
  last_end timestamptz;
begin
  if ev is null or jsonb_typeof(p -> 'papers') <> 'array' or jsonb_array_length(p -> 'papers') not between 1 and 10 then
    raise exception 'The day needs an "id" and 1 to 10 "papers".';
  end if;
  if exists (select 1 from public.mock_sits s join public.mock_papers k on k.id = s.paper_id where k.event_id = ev) then
    raise exception 'Students have already sat papers of "%": it cannot be changed any more.', ev;
  end if;

  insert into public.mock_events (id, path, day, results_at, rank_min, status, checked_by)
  values (ev, p ->> 'path', (p ->> 'day')::date, (p ->> 'resultsAt')::timestamptz,
          coalesce((p ->> 'rankMin')::integer, 20), coalesce(p ->> 'status', 'draft'), p ->> 'checkedBy')
  on conflict (id) do update set path = excluded.path, day = excluded.day, results_at = excluded.results_at,
     rank_min = excluded.rank_min, status = excluded.status, checked_by = excluded.checked_by;

  for paper in select * from jsonb_array_elements(p -> 'papers') loop
    -- The same place in the day keeps its id and key, so a corrected paper still fits the seats already booked.
    insert into public.mock_papers (event_id, idx, subject_id, subject, subject_fr, starts_at, minutes, doors, arrive)
    values (ev, n, paper ->> 'subjectId', paper ->> 'subject', paper ->> 'subjectFr', (paper ->> 'startsAt')::timestamptz, (paper ->> 'minutes')::integer, coalesce((paper ->> 'doors')::integer, 15), coalesce((paper ->> 'arrive')::integer, 90))
    on conflict (event_id, idx) do update set subject_id = excluded.subject_id, subject = excluded.subject, subject_fr = excluded.subject_fr,
       starts_at = excluded.starts_at, minutes = excluded.minutes, doors = excluded.doors, arrive = excluded.arrive
    returning id into pid;
    delete from public.mock_questions where paper_id = pid;
    if jsonb_typeof(paper -> 'questions') <> 'array' or jsonb_array_length(paper -> 'questions') not between 1 and 120 then
      raise exception '% needs 1 to 120 questions.', paper ->> 'subject';
    end if;
    m := 0;
    for q in select * from jsonb_array_elements(paper -> 'questions') loop
      if (q ->> 'correct')::integer >= jsonb_array_length(q -> 'options') then
        raise exception '%, question %: "correct" points at an answer that is not there.', paper ->> 'subject', m + 1;
      end if;
      insert into public.mock_questions (paper_id, idx, prompt, options, correct, topic, explanation)
      values (pid, m, q ->> 'prompt', q -> 'options', (q ->> 'correct')::smallint, q ->> 'topic', coalesce(q ->> 'explanation', ''));
      m := m + 1;
    end loop;
    total := total + m;
    last_end := greatest(coalesce(last_end, '-infinity'), (paper ->> 'startsAt')::timestamptz + make_interval(mins => (paper ->> 'minutes')::integer + coalesce((paper ->> 'arrive')::integer, 90)));
    n := n + 1;
  end loop;
  if last_end > (p ->> 'resultsAt')::timestamptz then
    raise exception 'The results must come after the last answers may arrive (90 minutes after the last paper ends).';
  end if;
  delete from public.mock_papers where event_id = ev and idx >= n;
  return jsonb_build_object('id', ev, 'papers', n, 'questions', total, 'status', coalesce(p ->> 'status', 'draft'));
end;
$$;

/* ------------------------------------------------------------------ marking */

-- Until when answers to a paper may arrive and still be ranked.
create or replace function public.mock_until(k public.mock_papers)
returns timestamptz
language sql
immutable
as $$
  select k.starts_at + make_interval(mins => k.minutes + k.arrive);
$$;

-- Marks every paper that has not been marked yet and works out how everyone did. Only ever called after the results hour.
create or replace function public.mock_mark(p_paper uuid)
returns void
language plpgsql
as $$
declare
  k public.mock_papers;
  max_score integer;
begin
  select * into k from public.mock_papers where id = p_paper;
  if k.stats is not null and not exists (select 1 from public.mock_sits where paper_id = p_paper and score is null and (received_at is not null or deadline < now())) then
    return;
  end if;
  -- Thousands may arrive at the same minute: one of them does the work, the others wait for it and find it done.
  perform pg_advisory_xact_lock(hashtextextended('mock-mark:' || p_paper, 0));
  update public.mock_sits s
     set score = (select count(*)::integer from public.mock_answers a join public.mock_questions q on q.paper_id = a.paper_id and q.idx = a.idx
                   where a.paper_id = s.paper_id and a.user_id = s.user_id and a.choice = q.correct),
         ranked = not s.late and coalesce(s.received_at, s.saved_at) is not null and coalesce(s.received_at, s.saved_at) <= public.mock_until(k)
   where s.paper_id = p_paper and s.score is null and (s.received_at is not null or s.deadline < now());
  -- The ranked papers are all in by now (that is checked when a day is loaded), so how everyone did never changes after this.
  select * into k from public.mock_papers where id = p_paper;
  if k.stats is not null then
    return;
  end if;
  select count(*) into max_score from public.mock_questions where paper_id = p_paper;
  update public.mock_papers p set stats_at = now(), stats = jsonb_build_object(
      'total', (select count(*) from public.mock_sits x where x.paper_id = p_paper and x.ranked),
      'spread', (select jsonb_agg(coalesce(c.n, 0) order by b.band) from generate_series(0, 4) as b(band)
                   left join (select least(4, x.score * 5 / max_score) as band, count(*) as n from public.mock_sits x where x.paper_id = p_paper and x.ranked group by 1) c on c.band = b.band),
      'average', (select round(avg(x.score))::integer from public.mock_sits x where x.paper_id = p_paper and x.ranked),
      'best', (select max(x.score) from public.mock_sits x where x.paper_id = p_paper and x.ranked),
      'hardest', (select jsonb_build_object('idx', h.idx, 'topic', h.topic, 'right', h.r)
                    from (select q.idx, q.topic, count(x.user_id)::integer as r
                            from public.mock_questions q
                            left join public.mock_answers a on a.paper_id = q.paper_id and a.idx = q.idx and a.choice = q.correct
                            left join public.mock_sits x on x.paper_id = a.paper_id and x.user_id = a.user_id and x.ranked
                           where q.paper_id = p_paper group by q.idx, q.topic order by 3, q.idx limit 1) h))
   where p.id = p_paper;
end;
$$;

/* ------------------------------------------------------------------ what the app reads */

-- One paper of one student: opened, handed in, received. Never a score: that waits for the results.
create or replace function public.mock_sit(p_user text, p_paper uuid)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('paper', s.paper_id, 'openedAt', s.opened_at, 'late', s.late, 'deadline', s.deadline, 'finishedAt', s.finished_at, 'receivedAt', s.received_at,
                            'ranked', not s.late and coalesce(s.received_at, s.saved_at) is not null and coalesce(s.received_at, s.saved_at) <= public.mock_until(k),
                            'answered', (select count(*) from public.mock_answers a where a.paper_id = s.paper_id and a.user_id = s.user_id and a.choice is not null),
                            'serverNow', now())
    from public.mock_sits s join public.mock_papers k on k.id = s.paper_id
   where s.paper_id = p_paper and s.user_id = p_user;
$$;

-- The next (or just finished) day of a course, with this student's seat and papers, or null when there is none.
create or replace function public.mock_home(p_user text, p_path text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', e.id, 'path', e.path, 'day', to_char(e.day, 'YYYY-MM-DD'), 'resultsAt', e.results_at, 'rankMin', e.rank_min, 'serverNow', now(),
    'papers', (select jsonb_agg(jsonb_build_object(
                 'id', k.id, 'subjectId', k.subject_id, 'subject', k.subject, 'subjectFr', k.subject_fr, 'startsAt', k.starts_at, 'minutes', k.minutes, 'doors', k.doors,
                 'answersUntil', public.mock_until(k),
                 'questions', (select count(*) from public.mock_questions q where q.paper_id = k.id),
                 -- How many sat it, once the results are out.
                 'sat', case when now() >= e.results_at then (select count(*) from public.mock_sits x where x.paper_id = k.id and not x.late and coalesce(x.received_at, x.saved_at) <= public.mock_until(k)) end) order by k.idx)
                 from public.mock_papers k where k.event_id = e.id),
    'seat', (select jsonb_build_object('seat', s.seat, 'papers', to_jsonb(s.papers), 'showName', s.show_name,
                                       'roomTaken', (select count(*) from public.mock_seats r where r.event_id = e.id and (r.seat - 1) / 50 = (s.seat - 1) / 50),
                                       'takenSeats', (select jsonb_agg((r.seat - 1) % 50 order by r.seat) from public.mock_seats r where r.event_id = e.id and (r.seat - 1) / 50 = (s.seat - 1) / 50))
               from public.mock_seats s where s.event_id = e.id and s.user_id = p_user),
    'sits', coalesce((select jsonb_agg(public.mock_sit(p_user, k.id) order by k.idx) from public.mock_papers k join public.mock_sits s on s.paper_id = k.id and s.user_id = p_user where k.event_id = e.id), '[]'::jsonb)
  )
    from public.mock_events e
   where e.path = p_path and e.status = 'open' and e.results_at + interval '21 days' > now()
     and exists (select 1 from public.mock_papers k where k.event_id = e.id)
   order by e.day, e.id
   limit 1;
$$;

/* ------------------------------------------------------------------ the seat */

-- Books a seat, or changes which papers it is for. {"ok": true} or {"error": ...}.
create or replace function public.mock_book(p_user text, p_event text, p_papers uuid[], p_show boolean)
returns jsonb
language plpgsql
as $$
declare
  wanted uuid[];
  mine public.mock_seats;
begin
  if p_user is null or length(p_user) < 4 or p_papers is null or cardinality(p_papers) not between 1 and 10 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  perform 1 from public.mock_events where id = p_event and status = 'open';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  -- One at a time, so seat numbers have no gap and no double.
  perform pg_advisory_xact_lock(hashtextextended('mock-seat:' || p_event, 0));
  select * into mine from public.mock_seats where event_id = p_event and user_id = p_user;
  -- Only papers of this day whose doors are still open can be added; the ones already booked stay as they were if asked for again.
  select array_agg(k.id order by k.idx) into wanted
    from public.mock_papers k
   where k.event_id = p_event and k.id = any (p_papers)
     and (now() < k.starts_at + make_interval(mins => k.doors) or k.id = any (coalesce(mine.papers, '{}')));
  if wanted is null then
    return jsonb_build_object('error', 'too_late');
  end if;
  -- A paper already opened cannot be taken off the ticket.
  select array_agg(id order by idx) into wanted
    from public.mock_papers k
   where k.event_id = p_event and (k.id = any (wanted) or exists (select 1 from public.mock_sits s where s.paper_id = k.id and s.user_id = p_user and not s.late));
  insert into public.mock_seats (event_id, user_id, seat, papers, show_name)
  values (p_event, p_user, coalesce((select max(seat) from public.mock_seats where event_id = p_event), 0) + 1, wanted, coalesce(p_show, false))
  on conflict (event_id, user_id) do update set papers = excluded.papers, show_name = excluded.show_name;
  return jsonb_build_object('ok', true);
end;
$$;

-- Gives the seat back. Not once a paper of the day has been opened.
create or replace function public.mock_cancel(p_user text, p_event text)
returns jsonb
language plpgsql
as $$
begin
  if exists (select 1 from public.mock_sits s join public.mock_papers k on k.id = s.paper_id where k.event_id = p_event and s.user_id = p_user) then
    return jsonb_build_object('error', 'too_late');
  end if;
  delete from public.mock_seats where event_id = p_event and user_id = p_user;
  return jsonb_build_object('ok', true);
end;
$$;

-- Changes only whether the first name may show in the top ten. Possible at any time, also after the results.
create or replace function public.mock_show_name(p_user text, p_event text, p_show boolean)
returns jsonb
language plpgsql
as $$
begin
  update public.mock_seats set show_name = coalesce(p_show, false) where event_id = p_event and user_id = p_user;
  return case when found then jsonb_build_object('ok', true) else jsonb_build_object('error', 'not_found') end;
end;
$$;

/* ------------------------------------------------------------------ the paper */

-- The questions of a paper WITHOUT their answers, and the key our server locks them with. For our server only: it must never pass
-- the key on from here (mock_open is what gives it to a student).
create or replace function public.mock_pack(p_user text, p_paper uuid)
returns jsonb
language plpgsql
stable
as $$
declare
  k public.mock_papers;
begin
  select p.* into k from public.mock_papers p join public.mock_events e on e.id = p.event_id where p.id = p_paper and e.status = 'open';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if not exists (select 1 from public.mock_seats s where s.event_id = k.event_id and s.user_id = p_user and k.id = any (s.papers))
     and now() < k.starts_at + make_interval(mins => k.minutes) then
    return jsonb_build_object('error', 'no_seat');
  end if;
  return jsonb_build_object('key', k.key, 'questions',
    (select jsonb_agg(jsonb_build_object('prompt', q.prompt, 'options', q.options, 'topic', q.topic) order by q.idx) from public.mock_questions q where q.paper_id = k.id));
end;
$$;

-- "I am in the waiting room." Returns how many students are.
create or replace function public.mock_wait(p_user text, p_paper uuid)
returns integer
language plpgsql
as $$
begin
  if not exists (select 1 from public.mock_papers k join public.mock_seats s on s.event_id = k.event_id and s.user_id = p_user and k.id = any (s.papers) where k.id = p_paper) then
    return 0;
  end if;
  insert into public.mock_waiting (paper_id, user_id) values (p_paper, p_user) on conflict (paper_id, user_id) do update set seen_at = now();
  return (select count(*)::integer from public.mock_waiting where paper_id = p_paper and seen_at > now() - interval '75 seconds');
end;
$$;

-- Opens the paper: gives the key and the time it ends. Opening again gives the same answer, with what was saved so far.
-- {"error": "early" | "doors_closed" | "no_seat" | "not_yet" | "not_found"}, or {"key", "sit", "answers"}.
create or replace function public.mock_open(p_user text, p_paper uuid, p_late boolean default false)
returns jsonb
language plpgsql
as $$
declare
  k public.mock_papers;
  ends timestamptz;
begin
  select p.* into k from public.mock_papers p join public.mock_events e on e.id = p.event_id where p.id = p_paper and e.status = 'open';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  ends := k.starts_at + make_interval(mins => k.minutes);
  if now() < k.starts_at then
    return jsonb_build_object('error', 'early');
  end if;
  if not exists (select 1 from public.mock_sits where paper_id = k.id and user_id = p_user) then
    if coalesce(p_late, false) then
      -- Only once everyone else has finished.
      if now() < ends then
        return jsonb_build_object('error', 'not_yet');
      end if;
      insert into public.mock_sits (paper_id, user_id, late, deadline) values (k.id, p_user, true, now() + make_interval(mins => k.minutes)) on conflict do nothing;
    else
      if now() > k.starts_at + make_interval(mins => k.doors) then
        return jsonb_build_object('error', 'doors_closed');
      end if;
      if not exists (select 1 from public.mock_seats s where s.event_id = k.event_id and s.user_id = p_user and k.id = any (s.papers)) then
        return jsonb_build_object('error', 'no_seat');
      end if;
      insert into public.mock_sits (paper_id, user_id, deadline) values (k.id, p_user, ends) on conflict do nothing;
    end if;
  end if;
  return jsonb_build_object('key', k.key, 'sit', public.mock_sit(p_user, k.id),
    'answers', coalesce((select jsonb_agg(jsonb_build_object('idx', a.idx, 'choice', a.choice, 'seq', a.seq) order by a.idx) from public.mock_answers a where a.paper_id = k.id and a.user_id = p_user), '[]'::jsonb));
end;
$$;

-- Saves answers ([{idx, choice, seq, at}], `at` in milliseconds on the server's clock) and, with p_finished, hands the paper in.
-- An answer given after the end is dropped; one that only arrives late is kept. Nothing changes after a paper was handed in.
create or replace function public.mock_save(p_user text, p_paper uuid, p_answers jsonb, p_finished timestamptz default null)
returns jsonb
language plpgsql
as $$
declare
  s public.mock_sits;
begin
  select * into s from public.mock_sits where paper_id = p_paper and user_id = p_user for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if s.received_at is not null then
    return public.mock_sit(p_user, p_paper);
  end if;
  if p_answers is not null and jsonb_typeof(p_answers) = 'array' and jsonb_array_length(p_answers) > 0 then
    insert into public.mock_answers (paper_id, user_id, idx, choice, seq)
    select p_paper, p_user, x.idx, x.choice, x.seq
      from (select distinct on ((e ->> 'idx')::smallint) (e ->> 'idx')::smallint as idx, (e ->> 'choice')::smallint as choice, (e ->> 'seq')::integer as seq, (e ->> 'at')::numeric as at
              from jsonb_array_elements(p_answers) e order by (e ->> 'idx')::smallint, (e ->> 'seq')::integer desc) x
      join public.mock_questions q on q.paper_id = p_paper and q.idx = x.idx and (x.choice is null or x.choice < jsonb_array_length(q.options))
     where x.at <= extract(epoch from s.deadline) * 1000 + 30000
    on conflict (paper_id, user_id, idx) do update set choice = excluded.choice, seq = excluded.seq where excluded.seq > public.mock_answers.seq;
    -- A paper that was already marked (nothing came for it until after the results) is marked again, without a rank.
    update public.mock_sits set saved_at = now(), score = null, ranked = null where paper_id = p_paper and user_id = p_user;
  end if;
  if p_finished is not null then
    update public.mock_sits set finished_at = greatest(opened_at, least(p_finished, deadline, now())), received_at = now(), saved_at = coalesce(saved_at, now())
     where paper_id = p_paper and user_id = p_user;
  end if;
  return public.mock_sit(p_user, p_paper);
end;
$$;

/* ------------------------------------------------------------------ the results */

-- One student's result in one paper, once the results hour has passed. {"error": "not_yet" | "none"} before that or when it was not sat.
create or replace function public.mock_result(p_user text, p_paper uuid)
returns jsonb
language plpgsql
as $$
declare
  k public.mock_papers;
  e public.mock_events;
  s public.mock_sits;
  total integer;
  enough boolean;
  has_rank boolean;
begin
  select * into k from public.mock_papers where id = p_paper;
  select * into e from public.mock_events where id = k.event_id;
  select * into s from public.mock_sits where paper_id = p_paper and user_id = p_user;
  if s.paper_id is null then
    return jsonb_build_object('error', 'none');
  end if;
  if now() < e.results_at or (s.received_at is null and now() < s.deadline) then
    return jsonb_build_object('error', 'not_yet', 'resultsAt', e.results_at);
  end if;
  perform public.mock_mark(p_paper);
  select * into k from public.mock_papers where id = p_paper;
  select * into s from public.mock_sits where paper_id = p_paper and user_id = p_user;
  total := (k.stats ->> 'total')::integer;
  enough := total >= e.rank_min;
  has_rank := s.ranked and enough;
  return jsonb_build_object(
    'paper', k.id, 'event', e.id, 'subjectId', k.subject_id, 'subject', k.subject, 'subjectFr', k.subject_fr, 'day', to_char(e.day, 'YYYY-MM-DD'), 'path', e.path,
    'score', s.score, 'max', (select count(*) from public.mock_questions q where q.paper_id = p_paper), 'late', s.late, 'inTime', s.ranked, 'enough', enough, 'rankMin', e.rank_min, 'students', total,
    'rank', case when has_rank then 1 + (select count(*) from public.mock_sits x where x.paper_id = p_paper and x.ranked and x.score > s.score) end,
    'betterThan', case when has_rank then (100 * (select count(*) from public.mock_sits x where x.paper_id = p_paper and x.ranked and x.score < s.score) / total)::integer end,
    'topics', (select jsonb_agg(jsonb_build_object('topic', t.topic, 'right', t.r, 'total', t.n) order by t.r::numeric / t.n desc, t.topic)
                 from (select q.topic, count(*)::integer as n, count(*) filter (where a.choice = q.correct)::integer as r
                         from public.mock_questions q left join public.mock_answers a on a.paper_id = q.paper_id and a.idx = q.idx and a.user_id = p_user
                        where q.paper_id = p_paper group by q.topic) t),
    'wrong', coalesce((select jsonb_agg(jsonb_build_object('idx', q.idx, 'prompt', q.prompt, 'options', q.options, 'choice', a.choice, 'correct', q.correct, 'topic', q.topic, 'explanation', q.explanation) order by q.idx)
                 from public.mock_questions q left join public.mock_answers a on a.paper_id = q.paper_id and a.idx = q.idx and a.user_id = p_user
                where q.paper_id = p_paper and a.choice is distinct from q.correct), '[]'::jsonb),
    -- How everyone did: only with enough students that nobody can be picked out.
    'everyone', case when enough then (k.stats - 'total') || jsonb_build_object('top',
      (select jsonb_agg(jsonb_build_object('score', y.score, 'mine', y.user_id = p_user,
                                           'name', case when y.show_name then public.invite_name(y.user_id) end,
                                           'avatar', case when y.show_name then public.forum_avatar(y.user_id) end) order by y.score desc, y.received_at, y.user_id)
         from (select x.user_id, x.score, x.received_at, coalesce(st.show_name, false) as show_name
                 from public.mock_sits x left join public.mock_seats st on st.event_id = e.id and st.user_id = x.user_id
                where x.paper_id = p_paper and x.ranked order by x.score desc, x.received_at, x.user_id limit 10) y)) end
  );
end;
$$;

-- The envelope's XP, once per paper and account: true for the opening that came first. Asking again with the same token (a reply
-- that got lost on the way) says the same.
create or replace function public.mock_claim(p_user text, p_paper uuid, p_token text)
returns boolean
language plpgsql
as $$
declare
  first text;
begin
  if p_token is null or length(p_token) not between 8 and 64 then
    return false;
  end if;
  update public.mock_sits set claim = coalesce(claim, p_token) where paper_id = p_paper and user_id = p_user and score is not null returning claim into first;
  return coalesce(first = p_token, false);
end;
$$;

/* ------------------------------------------------------------------ account deletion */

create or replace function public.mock_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.mock_sits where user_id = p_user;
  get diagnostics n = row_count;
  delete from public.mock_seats where user_id = p_user;
  delete from public.mock_waiting where user_id = p_user;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.mock_events, public.mock_papers, public.mock_questions, public.mock_seats, public.mock_sits, public.mock_answers, public.mock_waiting from anon, authenticated;
    revoke all on function public.mock_load(jsonb) from public, anon, authenticated;
    revoke all on function public.mock_until(public.mock_papers) from public, anon, authenticated;
    revoke all on function public.mock_mark(uuid) from public, anon, authenticated;
    revoke all on function public.mock_sit(text, uuid) from public, anon, authenticated;
    revoke all on function public.mock_home(text, text) from public, anon, authenticated;
    revoke all on function public.mock_book(text, text, uuid[], boolean) from public, anon, authenticated;
    revoke all on function public.mock_cancel(text, text) from public, anon, authenticated;
    revoke all on function public.mock_show_name(text, text, boolean) from public, anon, authenticated;
    revoke all on function public.mock_pack(text, uuid) from public, anon, authenticated;
    revoke all on function public.mock_wait(text, uuid) from public, anon, authenticated;
    revoke all on function public.mock_open(text, uuid, boolean) from public, anon, authenticated;
    revoke all on function public.mock_save(text, uuid, jsonb, timestamptz) from public, anon, authenticated;
    revoke all on function public.mock_result(text, uuid) from public, anon, authenticated;
    revoke all on function public.mock_claim(text, uuid, text) from public, anon, authenticated;
    revoke all on function public.mock_delete_user(text) from public, anon, authenticated;
  end if;
end;
$$;
