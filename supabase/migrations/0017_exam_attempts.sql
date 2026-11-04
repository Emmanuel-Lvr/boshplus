-- BoshPlus Exam Centre: exam papers, attempts and answers, marked here rather than on the phone.
--
-- Run this once in the Supabase SQL editor, after the earlier migrations. It can be run again safely. It adds new tables
-- only and changes nothing that exists.
--
-- WHAT IS STORED
--   exam_papers      one paper as it was when first sat: never changed afterwards. Sitting a paper whose questions have
--                    changed needs a new paper (`ex_start` refuses a known paper whose content differs).
--   exam_questions   that paper's questions, with the right answer and the explanation.
--   exam_attempts    one sitting of one paper by one student, in Learning mode (an answer is checked as it is given) or
--                    Exam mode (timed, nothing is shown until the end).
--   exam_answers     the latest answer and flag for each question of an attempt.
--
-- HOW IT STAYS RELIABLE ON A BAD CONNECTION
--   The phone keeps every answer itself first and sends them in batches. Each answer carries a sequence number that only
--   goes up, so a late or repeated batch never overwrites a newer answer. Starting is idempotent (the phone names the
--   attempt with its own id), and so is handing in: a second submit returns the result already stored.
--
-- HOW TIME IS KEPT
--   An Exam-mode attempt has a deadline set from the database clock when it starts. Answers that arrive later than the
--   deadline plus a short grace (for a phone that was offline at the end) are not saved, and an attempt whose deadline
--   and grace have passed is handed in with what was saved, the next time anything asks about it.
--
-- Only our own server (src/app/api/exams+api.ts, with the Supabase secret key) calls these functions. It checks the
-- caller's Clerk token and passes their own id as p_user. The anonymous and signed-in roles are locked out at the bottom.
--
-- The marking rules are mirrored in src/exams/rules.ts (the provisional result shown offline): change both together.

/* ------------------------------------------------------------------ tables */

create table if not exists public.exam_papers (
  id             uuid primary key default gen_random_uuid(),
  -- Whose paper this is: the student it was written for (an AI paper). Shared papers (typed past papers) come later.
  owner_id       text not null check (length(owner_id) between 1 and 128),
  -- The phone's own name for the paper (for an AI paper, the id it was saved under).
  ref            text not null check (ref ~ '^[A-Za-z0-9._:-]{1,120}$'),
  source         text not null check (source in ('ai', 'typed', 'official')),
  academic_path  text not null check (academic_path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  subject_id     text check (subject_id is null or subject_id ~ '^[a-z0-9-]{1,80}$'),
  subject        text not null check (char_length(subject) between 1 and 120),
  label          text not null check (char_length(label) between 1 and 120),
  duration_min   integer not null check (duration_min between 1 and 600),
  question_count integer not null check (question_count between 1 and 100),
  -- md5 of the questions as stored: the same ref with different content is refused.
  content_hash   text not null,
  created_at     timestamptz not null default now(),
  unique (owner_id, ref)
);

create table if not exists public.exam_questions (
  paper_id     uuid not null references public.exam_papers(id) on delete cascade,
  idx          integer not null check (idx between 0 and 99),
  ref          text not null check (char_length(ref) between 1 and 120),
  prompt       text not null check (char_length(prompt) between 1 and 4000),
  options      jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct      integer not null check (correct between 0 and 5),
  explanation  text not null default '' check (char_length(explanation) <= 6000),
  topic        text check (topic is null or char_length(topic) between 1 and 120),
  marks        integer not null default 1 check (marks between 1 and 20),
  primary key (paper_id, idx)
);

create table if not exists public.exam_attempts (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null check (length(user_id) between 1 and 128),
  paper_id      uuid not null references public.exam_papers(id) on delete cascade,
  -- The phone's id for this attempt: starting twice with the same one returns the same attempt.
  client_id     text not null check (client_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  mode          text not null check (mode in ('learning', 'exam')),
  status        text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  started_at    timestamptz not null default now(),
  -- Exam mode only.
  deadline_at   timestamptz,
  submitted_at  timestamptz,
  -- 'student' (handed in) or 'time' (the deadline passed).
  submitted_by  text check (submitted_by is null or submitted_by in ('student', 'time')),
  score         integer,
  max_score     integer,
  result        jsonb,
  unique (user_id, client_id)
);
create index if not exists exam_attempts_user_idx on public.exam_attempts (user_id, submitted_at desc);

create table if not exists public.exam_answers (
  attempt_id  uuid not null references public.exam_attempts(id) on delete cascade,
  idx         integer not null check (idx between 0 and 99),
  choice      integer check (choice is null or choice between 0 and 5),
  flagged     boolean not null default false,
  seq         bigint not null check (seq >= 0),
  updated_at  timestamptz not null default now(),
  primary key (attempt_id, idx)
);

alter table public.exam_papers enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;

/* ------------------------------------------------------------------ helpers */

-- Answers that come in after the deadline still count for this long (a phone that lost its connection at the end).
create or replace function public.ex_grace() returns interval language sql immutable as $$ select interval '2 minutes' $$;

create or replace function public.ex_err(p_code text) returns jsonb language sql immutable as $$ select jsonb_build_object('error', p_code) $$;

-- Saves a batch of answers [{idx, choice, flagged, seq}], keeping only those newer than what is stored. Returns how many.
create or replace function public.ex_put_answers(p_attempt uuid, p_count integer, p_answers jsonb) returns integer language plpgsql as $$
declare
  a jsonb;
  n integer := 0;
  v_idx integer;
  v_choice integer;
  v_seq bigint;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    return 0;
  end if;
  for a in select * from jsonb_array_elements(p_answers) limit 200 loop
    if jsonb_typeof(a->'idx') <> 'number' or jsonb_typeof(a->'seq') <> 'number' then
      continue;
    end if;
    v_idx := (a->>'idx')::integer;
    v_seq := (a->>'seq')::bigint;
    v_choice := case when jsonb_typeof(a->'choice') = 'number' then (a->>'choice')::integer else null end;
    if v_idx < 0 or v_idx >= p_count or v_seq < 0 or (v_choice is not null and (v_choice < 0 or v_choice > 5)) then
      continue;
    end if;
    insert into public.exam_answers (attempt_id, idx, choice, flagged, seq)
    values (p_attempt, v_idx, v_choice, coalesce((a->>'flagged')::boolean, false), v_seq)
    on conflict (attempt_id, idx) do update
      set choice = excluded.choice, flagged = excluded.flagged, seq = excluded.seq, updated_at = now()
      where public.exam_answers.seq < excluded.seq;
    if found then
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- Marks an attempt from its saved answers and stores the result. The attempt row must be locked by the caller.
create or replace function public.ex_mark(p_attempt uuid, p_by text) returns void language plpgsql as $$
declare
  v_paper uuid;
  v_result jsonb;
  v_score integer;
  v_max integer;
begin
  select paper_id into v_paper from public.exam_attempts where id = p_attempt;
  with per as (
    select q.idx, q.correct, q.marks, q.topic, a.choice,
           (a.choice is not null and a.choice = q.correct) as is_right
      from public.exam_questions q
      left join public.exam_answers a on a.attempt_id = p_attempt and a.idx = q.idx
     where q.paper_id = v_paper
  )
  select coalesce(sum(case when is_right then marks else 0 end), 0)::integer,
         coalesce(sum(marks), 0)::integer,
         jsonb_build_object(
           'right', count(*) filter (where is_right),
           'wrong', count(*) filter (where choice is not null and not is_right),
           'blank', count(*) filter (where choice is null),
           'answers', coalesce(jsonb_agg(jsonb_build_object('idx', idx, 'choice', choice, 'correct', correct, 'right', is_right) order by idx), '[]'::jsonb),
           'topics', coalesce((
             select jsonb_agg(jsonb_build_object('topic', t.topic, 'right', t.r, 'total', t.n) order by t.topic)
               from (select topic, count(*) filter (where is_right) as r, count(*) as n from per where topic is not null group by topic) t
           ), '[]'::jsonb)
         )
    into v_score, v_max, v_result
    from per;

  update public.exam_attempts
     set status = 'submitted', submitted_at = now(), submitted_by = p_by, score = v_score, max_score = v_max,
         result = v_result || jsonb_build_object('score', v_score, 'max', v_max)
   where id = p_attempt;
end;
$$;

-- Hands in an Exam-mode attempt whose deadline and grace have passed. The attempt row must be locked by the caller.
create or replace function public.ex_expire(p_attempt uuid) returns void language plpgsql as $$
begin
  if exists (select 1 from public.exam_attempts where id = p_attempt and status = 'in_progress' and deadline_at is not null and deadline_at + public.ex_grace() < now()) then
    perform public.ex_mark(p_attempt, 'time');
  end if;
end;
$$;

-- What the phone gets back about an attempt. The right answers only once it is handed in.
create or replace function public.ex_snapshot(p_attempt uuid) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', a.id, 'clientId', a.client_id, 'paperRef', p.ref, 'mode', a.mode, 'status', a.status,
    'startedAt', a.started_at, 'deadlineAt', a.deadline_at, 'submittedAt', a.submitted_at, 'submittedBy', a.submitted_by,
    'serverNow', now(), 'count', p.question_count,
    'answers', coalesce((select jsonb_agg(jsonb_build_object('idx', x.idx, 'choice', x.choice, 'flagged', x.flagged, 'seq', x.seq) order by x.idx)
                           from public.exam_answers x where x.attempt_id = a.id), '[]'::jsonb),
    'result', case when a.status = 'submitted' then a.result else null end
  )
  from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
  where a.id = p_attempt;
$$;

/* ------------------------------------------------------------------ calls */

-- Starts (or, with the same client id, returns) an attempt at a paper. The paper is stored the first time it is sat, and
-- must be the same every time after that. p_paper: {ref, source, path, subjectId, subject, label, durationMin}.
-- p_questions: [{ref, prompt, options, correct, explanation, topic?, marks?}]. p_minutes: Exam mode's time (null for
-- Learning mode).
create or replace function public.ex_start(p_user text, p_paper jsonb, p_questions jsonb, p_mode text, p_client text, p_minutes integer)
returns jsonb language plpgsql as $$
declare
  v_paper uuid;
  v_hash text;
  v_existing text;
  v_count integer;
  v_attempt uuid;
  q jsonb;
  i integer := 0;
begin
  if p_mode not in ('learning', 'exam') or p_client is null or p_client !~ '^[A-Za-z0-9_-]{8,64}$' then
    return public.ex_err('bad_request');
  end if;
  if p_mode = 'exam' and (p_minutes is null or p_minutes < 1 or p_minutes > 600) then
    return public.ex_err('bad_request');
  end if;

  -- The same attempt again (a retry after a lost reply).
  select id into v_attempt from public.exam_attempts where user_id = p_user and client_id = p_client;
  if v_attempt is not null then
    perform 1 from public.exam_attempts where id = v_attempt for update;
    perform public.ex_expire(v_attempt);
    return public.ex_snapshot(v_attempt);
  end if;

  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then
    return public.ex_err('bad_request');
  end if;
  v_count := jsonb_array_length(p_questions);
  if v_count < 1 or v_count > 100 then
    return public.ex_err('bad_request');
  end if;
  for q in select * from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q->'options') <> 'array' or jsonb_array_length(q->'options') not between 2 and 6
       or jsonb_typeof(q->'correct') <> 'number' or (q->>'correct')::integer < 0 or (q->>'correct')::integer >= jsonb_array_length(q->'options')
       or coalesce(q->>'prompt', '') = '' or coalesce(q->>'ref', '') = '' then
      return public.ex_err('bad_request');
    end if;
  end loop;
  v_hash := md5(p_questions::text);

  select id, content_hash into v_paper, v_existing from public.exam_papers where owner_id = p_user and ref = p_paper->>'ref';
  if v_paper is not null and v_existing <> v_hash then
    return public.ex_err('paper_changed');
  end if;
  if v_paper is null then
    begin
      insert into public.exam_papers (owner_id, ref, source, academic_path, subject_id, subject, label, duration_min, question_count, content_hash)
      values (p_user, p_paper->>'ref', coalesce(p_paper->>'source', 'ai'), p_paper->>'path', nullif(p_paper->>'subjectId', ''),
              left(coalesce(nullif(p_paper->>'subject', ''), 'Paper'), 120), left(coalesce(nullif(p_paper->>'label', ''), 'Paper'), 120),
              greatest(1, least(600, coalesce((p_paper->>'durationMin')::integer, v_count * 2))), v_count, v_hash)
      returning id into v_paper;
    exception
      when check_violation or not_null_violation or invalid_text_representation then
        return public.ex_err('bad_request');
      when unique_violation then
        -- Two starts of the same new paper at once: the other one stored it.
        select id, content_hash into v_paper, v_existing from public.exam_papers where owner_id = p_user and ref = p_paper->>'ref';
        if v_existing <> v_hash then
          return public.ex_err('paper_changed');
        end if;
    end;
    if not exists (select 1 from public.exam_questions where paper_id = v_paper) then
      for q in select * from jsonb_array_elements(p_questions) loop
        insert into public.exam_questions (paper_id, idx, ref, prompt, options, correct, explanation, topic, marks)
        values (v_paper, i, left(q->>'ref', 120), left(q->>'prompt', 4000), q->'options', (q->>'correct')::integer,
                left(coalesce(q->>'explanation', ''), 6000), nullif(left(coalesce(q->>'topic', ''), 120), ''),
                greatest(1, least(20, coalesce((q->>'marks')::integer, 1))));
        i := i + 1;
      end loop;
    end if;
  end if;

  begin
    insert into public.exam_attempts (user_id, paper_id, client_id, mode, deadline_at)
    values (p_user, v_paper, p_client, p_mode, case when p_mode = 'exam' then now() + make_interval(mins => p_minutes) else null end)
    returning id into v_attempt;
  exception when unique_violation then
    select id into v_attempt from public.exam_attempts where user_id = p_user and client_id = p_client;
  end;
  return public.ex_snapshot(v_attempt);
end;
$$;

-- Saves a batch of answers. Refused once the attempt is handed in, and after the deadline and its grace.
create or replace function public.ex_save(p_user text, p_attempt uuid, p_answers jsonb) returns jsonb language plpgsql as $$
declare
  v public.exam_attempts;
  v_count integer;
  n integer;
begin
  select * into v from public.exam_attempts where id = p_attempt and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  perform public.ex_expire(p_attempt);
  select * into v from public.exam_attempts where id = p_attempt;
  if v.status = 'submitted' then
    return public.ex_snapshot(p_attempt) || jsonb_build_object('saved', 0, 'closed', true);
  end if;
  select question_count into v_count from public.exam_papers where id = v.paper_id;
  n := public.ex_put_answers(p_attempt, v_count, p_answers);
  return public.ex_snapshot(p_attempt) || jsonb_build_object('saved', n);
end;
$$;

-- Hands an attempt in with a last batch of answers and marks it. Handing in again returns the stored result.
create or replace function public.ex_submit(p_user text, p_attempt uuid, p_answers jsonb) returns jsonb language plpgsql as $$
declare
  v public.exam_attempts;
  v_count integer;
begin
  select * into v from public.exam_attempts where id = p_attempt and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  perform public.ex_expire(p_attempt);
  select * into v from public.exam_attempts where id = p_attempt;
  if v.status = 'in_progress' then
    select question_count into v_count from public.exam_papers where id = v.paper_id;
    perform public.ex_put_answers(p_attempt, v_count, p_answers);
    perform public.ex_mark(p_attempt, 'student');
  end if;
  return public.ex_snapshot(p_attempt);
end;
$$;

-- One attempt as it stands (handing it in first if its time ran out).
create or replace function public.ex_attempt(p_user text, p_attempt uuid) returns jsonb language plpgsql as $$
begin
  perform 1 from public.exam_attempts where id = p_attempt and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  perform public.ex_expire(p_attempt);
  return public.ex_snapshot(p_attempt);
end;
$$;

-- The student's handed-in attempts, newest first.
create or replace function public.ex_history(p_user text, p_limit integer) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(row_to_json(h)::jsonb order by h."submittedAt" desc), '[]'::jsonb)
    from (
      select a.id, a.client_id as "clientId", p.ref as "paperRef", p.subject, p.label, p.academic_path as path, a.mode,
             a.score, a.max_score as "maxScore", a.submitted_at as "submittedAt", a.submitted_by as "submittedBy"
        from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
       where a.user_id = p_user and a.status = 'submitted'
       order by a.submitted_at desc
       limit greatest(1, least(coalesce(p_limit, 50), 200))
    ) h;
$$;

-- Account deletion: the student's papers, attempts and answers.
create or replace function public.ex_delete_user(p_user text) returns integer language plpgsql as $$
declare
  n integer;
begin
  delete from public.exam_attempts where user_id = p_user;
  get diagnostics n = row_count;
  delete from public.exam_papers where owner_id = p_user;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
declare
  fn record;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.exam_papers, public.exam_questions, public.exam_attempts, public.exam_answers from anon, authenticated;
    for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname like 'ex\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end loop;
  end if;
end;
$$;
