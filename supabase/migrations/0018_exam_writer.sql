-- BoshPlus Exam Centre: Professor Ollie writes exam papers on the server.
--
-- Run this once in the Supabase SQL editor, after 0017_exam_attempts.sql. It can be run again safely.
--
-- HOW A PAPER IS WRITTEN
--   The student asks for a paper (subject, full mock or chosen topics, number of questions, time). Our server makes a
--   blueprint from the syllabus: the paper is split into batches of a few questions, each batch on one syllabus topic.
--   Then the phone asks the server to write the next batch, again and again, until all are written:
--
--       ex_job_create  ->  (ex_job_claim -> the AI writes and double-checks the batch -> ex_job_put_batch) x N  ->  ex_job_finish
--
--   Every step is safe to repeat. A batch is claimed for a while before it is written, so two calls never pay for the
--   same batch twice, and a claim that was never finished (the phone went away) runs out and is taken again. A batch
--   stored once is never replaced. The phone can leave and come back: the job waits where it stopped.
--
--   When every batch is in, ex_job_finish puts the questions together (topics mixed, not one after another) into an
--   exam_papers row (0017) that never changes afterwards, with the topic of every question, and the job is ready.
--   Too few good questions (the checks threw too many out) and the job fails instead of making a thin paper.
--
-- WHAT IS RECORDED ABOUT THE AI
--   The model and provider, the prompt version, how many questions each check threw out and how many were written again
--   to replace them. No personal data is sent to the AI: only the subject, the topic and the syllabus text.
--
-- Only our own server (src/app/api/exams+api.ts, with the Supabase secret key) calls these functions.

do $$
begin
  if to_regclass('public.exam_papers') is null then
    raise exception 'Run 0017_exam_attempts.sql first. The migrations go in order.';
  end if;
end;
$$;

/* ------------------------------------------------------------------ tables */

alter table public.exam_papers add column if not exists free boolean not null default true;
alter table public.exam_papers add column if not exists kind text check (kind is null or kind in ('mock', 'topics'));
alter table public.exam_papers add column if not exists language text check (language is null or language in ('en', 'fr'));

create table if not exists public.exam_jobs (
  id              uuid primary key default gen_random_uuid(),
  user_id         text not null check (length(user_id) between 1 and 128),
  client_id       text not null check (client_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  status          text not null default 'writing' check (status in ('writing', 'ready', 'failed', 'cancelled')),
  academic_path   text not null check (academic_path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  subject_id      text not null check (subject_id ~ '^[a-z0-9-]{1,80}$'),
  subject         text not null check (char_length(subject) between 1 and 120),
  kind            text not null check (kind in ('mock', 'topics')),
  language        text not null check (language in ('en', 'fr')),
  question_count  integer not null check (question_count between 5 and 60),
  duration_min    integer not null check (duration_min between 1 and 600),
  -- [{topic, hint, count}] one entry per batch, in order.
  blueprint       jsonb not null check (jsonb_typeof(blueprint) = 'array' and jsonb_array_length(blueprint) between 1 and 12),
  free            boolean not null default false,
  -- Batches being written now, and until when each claim holds: {"0": "2026-11-04T09:02:00Z", ...}.
  claims          jsonb not null default '{}'::jsonb,
  dropped         integer not null default 0,
  replaced        integer not null default 0,
  -- {provider, model, prompt}: what wrote the questions.
  model           jsonb,
  error           text check (error is null or error in ('too_few', 'cancelled', 'failed')),
  paper_id        uuid references public.exam_papers(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, client_id)
);
create index if not exists exam_jobs_user_idx on public.exam_jobs (user_id, created_at desc);

create table if not exists public.exam_job_questions (
  job_id       uuid not null references public.exam_jobs(id) on delete cascade,
  batch        integer not null check (batch between 0 and 11),
  n            integer not null check (n between 0 and 19),
  prompt       text not null check (char_length(prompt) between 1 and 4000),
  options      jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  correct      integer not null check (correct between 0 and 5),
  explanation  text not null default '' check (char_length(explanation) <= 6000),
  hint         text check (hint is null or char_length(hint) <= 400),
  topic        text not null check (char_length(topic) between 1 and 120),
  verified     boolean not null default true,
  primary key (job_id, batch, n)
);

alter table public.exam_jobs enable row level security;
alter table public.exam_job_questions enable row level security;

-- exam_questions gains the hint shown in Learning mode.
alter table public.exam_questions add column if not exists hint text check (hint is null or char_length(hint) <= 400);

/* ------------------------------------------------------------------ helpers */

-- A claim on a batch lasts this long: longer than writing and checking one batch takes.
create or replace function public.ex_claim_ttl() returns interval language sql immutable as $$ select interval '2 minutes' $$;

-- A paper needs at least this share of the questions asked for, or the job fails.
create or replace function public.ex_min_share() returns numeric language sql immutable as $$ select 0.7::numeric $$;

create or replace function public.ex_job_snapshot(p_job uuid) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', j.id, 'clientId', j.client_id, 'status', j.status, 'path', j.academic_path, 'subjectId', j.subject_id, 'subject', j.subject,
    'kind', j.kind, 'language', j.language, 'questionCount', j.question_count, 'durationMin', j.duration_min, 'free', j.free,
    'topics', coalesce((select jsonb_agg(b->>'topic' order by ord) from jsonb_array_elements(j.blueprint) with ordinality as x(b, ord)), '[]'::jsonb),
    'batches', jsonb_array_length(j.blueprint),
    'done', (select count(distinct q.batch) from public.exam_job_questions q where q.job_id = j.id),
    'written', (select count(*) from public.exam_job_questions q where q.job_id = j.id),
    'dropped', j.dropped, 'replaced', j.replaced, 'error', j.error,
    'paperRef', case when j.paper_id is not null then (select p.ref from public.exam_papers p where p.id = j.paper_id) else null end,
    'createdAt', j.created_at
  )
  from public.exam_jobs j where j.id = p_job;
$$;

/* ------------------------------------------------------------------ calls */

-- Starts writing a paper (or, with the same client id, returns the job already started). p_job: {path, subjectId,
-- subject, kind, language, questionCount, durationMin, blueprint, free, model}. p_daily: how many papers one student may
-- ask for in 24 hours.
create or replace function public.ex_job_create(p_user text, p_job jsonb, p_client text, p_daily integer) returns jsonb language plpgsql as $$
declare
  v_id uuid;
begin
  if p_client is null or p_client !~ '^[A-Za-z0-9_-]{8,64}$' then
    return public.ex_err('bad_request');
  end if;
  select id into v_id from public.exam_jobs where user_id = p_user and client_id = p_client;
  if v_id is not null then
    return public.ex_job_snapshot(v_id);
  end if;
  if (select count(*) from public.exam_jobs where user_id = p_user and created_at > now() - interval '24 hours' and status <> 'cancelled') >= greatest(1, coalesce(p_daily, 6)) then
    return public.ex_err('quota');
  end if;
  begin
    insert into public.exam_jobs (user_id, client_id, academic_path, subject_id, subject, kind, language, question_count, duration_min, blueprint, free, model)
    values (p_user, p_client, p_job->>'path', p_job->>'subjectId', left(coalesce(p_job->>'subject', ''), 120), p_job->>'kind', coalesce(p_job->>'language', 'en'),
            (p_job->>'questionCount')::integer, (p_job->>'durationMin')::integer, p_job->'blueprint', coalesce((p_job->>'free')::boolean, false), p_job->'model')
    returning id into v_id;
  exception
    when check_violation or not_null_violation or invalid_text_representation then
      return public.ex_err('bad_request');
    when unique_violation then
      select id into v_id from public.exam_jobs where user_id = p_user and client_id = p_client;
  end;
  return public.ex_job_snapshot(v_id);
end;
$$;

-- The next batch to write, claimed for this caller: {batch, topic, hint, count} or {batch: null} when every batch is in or
-- being written by another call.
create or replace function public.ex_job_claim(p_user text, p_job uuid) returns jsonb language plpgsql as $$
declare
  j public.exam_jobs;
  v_next integer;
  b jsonb;
begin
  select * into j from public.exam_jobs where id = p_job and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  if j.status <> 'writing' then
    return public.ex_job_snapshot(p_job) || jsonb_build_object('batch', null);
  end if;
  select min(g) into v_next
    from generate_series(0, jsonb_array_length(j.blueprint) - 1) g
   where not exists (select 1 from public.exam_job_questions q where q.job_id = p_job and q.batch = g)
     and coalesce((j.claims->>g::text)::timestamptz, '-infinity'::timestamptz) <= now();
  if v_next is null then
    return public.ex_job_snapshot(p_job) || jsonb_build_object('batch', null);
  end if;
  update public.exam_jobs set claims = claims || jsonb_build_object(v_next::text, now() + public.ex_claim_ttl()), updated_at = now() where id = p_job;
  b := j.blueprint->v_next;
  return public.ex_job_snapshot(p_job) || jsonb_build_object('batch', v_next, 'topic', b->>'topic', 'hint', b->>'hint', 'count', (b->>'count')::integer);
end;
$$;

-- Stores a written batch [{prompt, options, correct, explanation, hint?, verified}] (once: a batch already stored is left
-- as it is). p_dropped: questions the checks threw out; p_replaced: questions written again to make up for them.
create or replace function public.ex_job_put_batch(p_user text, p_job uuid, p_batch integer, p_questions jsonb, p_dropped integer, p_replaced integer, p_model jsonb)
returns jsonb language plpgsql as $$
declare
  j public.exam_jobs;
  q jsonb;
  i integer := 0;
begin
  select * into j from public.exam_jobs where id = p_job and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  if j.status <> 'writing' or p_batch < 0 or p_batch >= jsonb_array_length(j.blueprint) then
    return public.ex_job_snapshot(p_job);
  end if;
  if exists (select 1 from public.exam_job_questions where job_id = p_job and batch = p_batch) then
    return public.ex_job_snapshot(p_job);
  end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) = 0 then
    -- Nothing usable came back: release the claim so the batch is tried again.
    update public.exam_jobs set claims = claims - p_batch::text, updated_at = now() where id = p_job;
    return public.ex_job_snapshot(p_job);
  end if;
  for q in select * from jsonb_array_elements(p_questions) limit 20 loop
    begin
      insert into public.exam_job_questions (job_id, batch, n, prompt, options, correct, explanation, hint, topic, verified)
      values (p_job, p_batch, i, left(q->>'prompt', 4000), q->'options', (q->>'correct')::integer, left(coalesce(q->>'explanation', ''), 6000),
              nullif(left(coalesce(q->>'hint', ''), 400), ''), left(j.blueprint->p_batch->>'topic', 120), coalesce((q->>'verified')::boolean, true));
      i := i + 1;
    exception when check_violation or not_null_violation or invalid_text_representation then
      -- A malformed question is skipped, not stored.
      null;
    end;
  end loop;
  update public.exam_jobs
     set claims = claims - p_batch::text, dropped = dropped + greatest(0, coalesce(p_dropped, 0)),
         replaced = replaced + greatest(0, coalesce(p_replaced, 0)), model = coalesce(p_model, model), updated_at = now()
   where id = p_job;
  return public.ex_job_snapshot(p_job);
end;
$$;

-- When every batch is in: makes the paper (topics mixed: one question from each batch in turn) and marks the job ready,
-- or failed when too few questions survived. Safe to call again.
create or replace function public.ex_job_finish(p_user text, p_job uuid) returns jsonb language plpgsql as $$
declare
  j public.exam_jobs;
  v_batches integer;
  v_done integer;
  v_written integer;
  v_paper uuid;
  v_ref text;
  v_questions jsonb;
  v_label text;
  v_number integer;
begin
  select * into j from public.exam_jobs where id = p_job and user_id = p_user for update;
  if not found then
    return public.ex_err('not_found');
  end if;
  if j.status <> 'writing' then
    return public.ex_job_snapshot(p_job);
  end if;
  v_batches := jsonb_array_length(j.blueprint);
  select count(distinct batch), count(*) into v_done, v_written from public.exam_job_questions where job_id = p_job;
  if v_done < v_batches then
    return public.ex_job_snapshot(p_job);
  end if;
  if v_written < ceil(j.question_count * public.ex_min_share()) then
    update public.exam_jobs set status = 'failed', error = 'too_few', updated_at = now() where id = p_job;
    return public.ex_job_snapshot(p_job);
  end if;

  select jsonb_agg(jsonb_build_object('ref', 'q' || x.batch || '-' || x.n, 'prompt', x.prompt, 'options', x.options, 'correct', x.correct,
                                      'explanation', x.explanation, 'hint', x.hint, 'topic', x.topic) order by x.n, x.batch)
    into v_questions
    from (select * from public.exam_job_questions where job_id = p_job order by n, batch limit j.question_count) x;

  v_ref := 'job-' || replace(p_job::text, '-', '');
  select count(*) + 1 into v_number from public.exam_papers where owner_id = p_user and subject_id = j.subject_id and kind = j.kind;
  v_label := case when j.kind = 'mock' then case when j.language = 'fr' then 'Examen blanc ' else 'Mock exam ' end
                  else case when j.language = 'fr' then 'Sujet par thème ' else 'Topic paper ' end end || v_number;

  insert into public.exam_papers (owner_id, ref, source, academic_path, subject_id, subject, label, duration_min, question_count, content_hash, free, kind, language)
  values (p_user, v_ref, 'ai', j.academic_path, j.subject_id, j.subject, v_label, j.duration_min, jsonb_array_length(v_questions), md5(v_questions::text), j.free, j.kind, j.language)
  on conflict (owner_id, ref) do nothing
  returning id into v_paper;
  if v_paper is null then
    select id into v_paper from public.exam_papers where owner_id = p_user and ref = v_ref;
  else
    insert into public.exam_questions (paper_id, idx, ref, prompt, options, correct, explanation, topic, hint)
    select v_paper, (o.ord - 1)::integer, o.q->>'ref', o.q->>'prompt', o.q->'options', (o.q->>'correct')::integer, o.q->>'explanation', o.q->>'topic', o.q->>'hint'
      from jsonb_array_elements(v_questions) with ordinality as o(q, ord);
  end if;

  update public.exam_jobs set status = 'ready', paper_id = v_paper, claims = '{}'::jsonb, updated_at = now() where id = p_job;
  return public.ex_job_snapshot(p_job);
end;
$$;

create or replace function public.ex_job(p_user text, p_job uuid) returns jsonb language plpgsql stable as $$
begin
  if not exists (select 1 from public.exam_jobs where id = p_job and user_id = p_user) then
    return public.ex_err('not_found');
  end if;
  return public.ex_job_snapshot(p_job);
end;
$$;

create or replace function public.ex_job_cancel(p_user text, p_job uuid) returns jsonb language plpgsql as $$
begin
  update public.exam_jobs set status = 'cancelled', error = 'cancelled', claims = '{}'::jsonb, updated_at = now()
   where id = p_job and user_id = p_user and status = 'writing';
  if not exists (select 1 from public.exam_jobs where id = p_job and user_id = p_user) then
    return public.ex_err('not_found');
  end if;
  return public.ex_job_snapshot(p_job);
end;
$$;

-- How many papers a student without Premium has already had written for a subject (the first one is free).
create or replace function public.ex_papers_for(p_user text, p_subject text) returns integer language sql stable as $$
  select count(*)::integer from public.exam_jobs where user_id = p_user and subject_id = p_subject and status in ('writing', 'ready');
$$;

-- One of the student's own server-written papers, whole: the phone keeps it to sit it offline.
create or replace function public.ex_paper(p_user text, p_ref text) returns jsonb language sql stable as $$
  select coalesce((
    select jsonb_build_object(
      'ref', p.ref, 'path', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject, 'label', p.label, 'durationMin', p.duration_min,
      'free', p.free, 'kind', p.kind, 'language', p.language, 'createdAt', p.created_at,
      'questions', coalesce((select jsonb_agg(jsonb_build_object('ref', q.ref, 'prompt', q.prompt, 'options', q.options, 'correct', q.correct,
                                                                 'explanation', q.explanation, 'hint', q.hint, 'topic', q.topic) order by q.idx)
                               from public.exam_questions q where q.paper_id = p.id), '[]'::jsonb)
    )
    from public.exam_papers p where p.owner_id = p_user and p.ref = p_ref
  ), public.ex_err('not_found'));
$$;

-- Starting an attempt at a paper the server wrote: the questions are already stored, so the phone sends none.
create or replace function public.ex_start_stored(p_user text, p_ref text, p_mode text, p_client text, p_minutes integer) returns jsonb language plpgsql as $$
declare
  v_attempt uuid;
  v_paper uuid;
begin
  if p_mode not in ('learning', 'exam') or p_client is null or p_client !~ '^[A-Za-z0-9_-]{8,64}$' or (p_mode = 'exam' and (p_minutes is null or p_minutes < 1 or p_minutes > 600)) then
    return public.ex_err('bad_request');
  end if;
  select id into v_attempt from public.exam_attempts where user_id = p_user and client_id = p_client;
  if v_attempt is not null then
    perform 1 from public.exam_attempts where id = v_attempt for update;
    perform public.ex_expire(v_attempt);
    return public.ex_snapshot(v_attempt);
  end if;
  select id into v_paper from public.exam_papers where owner_id = p_user and ref = p_ref;
  if v_paper is null then
    return public.ex_err('not_found');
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

-- Account deletion now also removes the student's writing jobs.
create or replace function public.ex_delete_user(p_user text) returns integer language plpgsql as $$
declare
  n integer;
begin
  delete from public.exam_attempts where user_id = p_user;
  get diagnostics n = row_count;
  delete from public.exam_jobs where user_id = p_user;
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
    revoke all on table public.exam_jobs, public.exam_job_questions from anon, authenticated;
    for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname like 'ex\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end loop;
  end if;
end;
$$;
