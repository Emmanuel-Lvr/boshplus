-- BoshPlus past-paper processing: clearer, branded copies of the library's PDFs, made by the paper worker
-- (services/paper-worker) and served instead of the originals once they pass validation.
--
-- Run this once in the Supabase SQL editor, after 0014. It can be run again safely.
--
-- How it works:
--   * Every paper has one processing job per (source file, pipeline version). A new or changed paper gets a job by itself
--     (trigger below), and `paper_jobs_enqueue` adds jobs for anything a new pipeline version has not processed yet.
--   * The worker claims jobs (`paper_job_claim`, one worker per job thanks to a lease), downloads the ORIGINAL from the
--     private bucket, makes the enhanced PDF, validates it, uploads it under `enhanced/...` (the original is never touched),
--     then reports with `paper_job_complete`. Only a job that passed validation, for the paper's CURRENT file, switches the
--     paper to the enhanced copy: students then download it (same signed-link route, same Premium rules).
--   * Anything uncertain ends as `needs_review` (the original keeps being served); errors are retried, then `failed`.
--   * Students never touch these tables or functions: row level security is on and the client roles are locked out.
--
-- Owner, in the SQL editor:
--     select public.paper_processing_summary();          -- counts, progress by level and subject, recent errors
--     select public.paper_jobs_retry(null);              -- every failed / needs_review job back in the queue
--     select public.paper_jobs_retry('pp_...');          -- one paper

alter table public.past_papers add column if not exists enhanced_path text;
alter table public.past_papers add column if not exists enhanced_md5 text;
alter table public.past_papers add column if not exists enhanced_bytes bigint;
alter table public.past_papers add column if not exists enhanced_pages integer;
alter table public.past_papers add column if not exists enhanced_pipeline integer;
alter table public.past_papers add column if not exists enhanced_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'past_papers_enhanced_shape') then
    alter table public.past_papers add constraint past_papers_enhanced_shape check (
      (enhanced_path is null and enhanced_md5 is null and enhanced_bytes is null)
      or (enhanced_path ~ '^enhanced/[A-Za-z0-9][A-Za-z0-9_./-]+\.pdf$' and length(enhanced_path) <= 320 and enhanced_md5 ~ '^[a-f0-9]{32}$'
          and enhanced_bytes between 1 and 104857600 and enhanced_path not like '%..%'));
  end if;
end $$;

create table if not exists public.paper_jobs (
  id               bigint      generated always as identity primary key,
  paper_id         text        not null references public.past_papers (id) on delete cascade,
  -- The source file this job is for: a job for a file the paper no longer has can never switch the paper.
  source_sha256    text        not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  pipeline_version integer     not null check (pipeline_version >= 1),
  status           text        not null default 'pending' check (status in ('pending', 'processing', 'completed', 'failed', 'needs_review')),
  attempts         integer     not null default 0,
  max_attempts     integer     not null default 3,
  next_attempt_at  timestamptz not null default now(),
  locked_by        text,
  locked_until     timestamptz,
  last_error       text        check (last_error is null or length(last_error) <= 2000),
  -- What the worker found and did: digital | scanned | mixed | damaged; ocr: done | low_confidence | skipped | unavailable;
  -- latex: reconstructed | skipped (with the reason in the report).
  classification   text,
  ocr_status       text,
  latex_status     text,
  report           jsonb,
  output_path      text,
  output_sha256    text,
  output_md5       text,
  output_bytes     bigint,
  output_pages     integer,
  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  finished_at      timestamptz,
  updated_at       timestamptz not null default now(),
  unique (paper_id, source_sha256, pipeline_version)
);

create index if not exists paper_jobs_queue on public.paper_jobs (status, next_attempt_at, id);
create index if not exists paper_jobs_paper on public.paper_jobs (paper_id, pipeline_version desc);

alter table public.paper_jobs enable row level security;

-- The highest pipeline version any job has used (1 when there are none): new papers are queued for it.
create or replace function public.paper_pipeline_current()
returns integer
language sql
stable
as $$
  select coalesce(max(pipeline_version), 1) from public.paper_jobs;
$$;

-- Queues every paper (not rejected or withdrawn) that has no job yet for its current file at this pipeline version.
-- p_paper limits it to one paper. Returns how many jobs were added.
create or replace function public.paper_jobs_enqueue(p_version integer, p_paper text default null)
returns integer
language sql
as $$
  with ins as (
    insert into public.paper_jobs (paper_id, source_sha256, pipeline_version)
    select p.id, p.sha256, p_version from public.past_papers p
     where p.status in ('needs_review', 'published') and (p_paper is null or p.id = p_paper)
    on conflict (paper_id, source_sha256, pipeline_version) do nothing
    returning 1)
  select count(*)::int from ins;
$$;

-- A new paper, or a paper whose file changed, is queued at once; a changed file also stops serving the old enhanced copy.
create or replace function public.paper_jobs_on_paper_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.sha256 is distinct from old.sha256 then
    new.enhanced_path := null; new.enhanced_md5 := null; new.enhanced_bytes := null; new.enhanced_pages := null;
    new.enhanced_pipeline := null; new.enhanced_at := null;
  end if;
  return new;
end;
$$;

create or replace function public.paper_jobs_after_paper_change()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('needs_review', 'published') and (tg_op = 'INSERT' or new.sha256 is distinct from old.sha256 or new.status is distinct from old.status) then
    insert into public.paper_jobs (paper_id, source_sha256, pipeline_version)
    values (new.id, new.sha256, public.paper_pipeline_current())
    on conflict (paper_id, source_sha256, pipeline_version) do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists past_papers_enhanced_reset on public.past_papers;
create trigger past_papers_enhanced_reset before update of sha256 on public.past_papers
  for each row execute function public.paper_jobs_on_paper_change();
drop trigger if exists past_papers_queue_job on public.past_papers;
create trigger past_papers_queue_job after insert or update of sha256, status on public.past_papers
  for each row execute function public.paper_jobs_after_paper_change();

-- Gives a worker up to p_limit jobs it may work on for p_lease_seconds: waiting ones whose time has come, and ones whose
-- previous worker's lease ran out (it crashed). Each job goes to one worker only (row locks, SKIP LOCKED).
-- Returns [{job, paper: {...metadata, storagePath, sha256}}].
create or replace function public.paper_job_claim(p_worker text, p_limit integer default 5, p_lease_seconds integer default 900)
returns jsonb
language plpgsql
as $$
declare
  claimed jsonb;
begin
  if coalesce(trim(p_worker), '') = '' then
    raise exception 'name the worker';
  end if;
  with picked as (
    select j.id from public.paper_jobs j
     where (j.status = 'pending' and j.next_attempt_at <= now())
        or (j.status = 'processing' and j.locked_until < now())
     order by j.next_attempt_at, j.id
     limit least(greatest(coalesce(p_limit, 5), 1), 50)
     for update skip locked),
  upd as (
    update public.paper_jobs j set status = 'processing', attempts = j.attempts + 1, locked_by = p_worker,
           locked_until = now() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 900), 60), 7200)),
           started_at = now(), updated_at = now()
      from picked where j.id = picked.id
    returning j.*)
  select coalesce(jsonb_agg(jsonb_build_object(
           'job', jsonb_build_object('id', u.id, 'attempts', u.attempts, 'maxAttempts', u.max_attempts, 'pipelineVersion', u.pipeline_version, 'sourceSha256', u.source_sha256),
           'paper', jsonb_build_object('id', p.id, 'academicPath', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject_name,
             'subjectCode', p.subject_code, 'year', p.exam_year, 'session', p.exam_session, 'paperNumber', p.paper_number, 'kind', p.kind,
             'language', p.language, 'title', p.title, 'pages', p.page_count, 'storagePath', p.storage_path, 'sha256', p.sha256,
             'bytes', p.bytes, 'status', p.status, 'source', p.source, 'sourceRef', p.source_ref))
         order by u.id), '[]')
    into claimed
    from upd u join public.past_papers p on p.id = u.paper_id;
  return claimed;
end;
$$;

-- The worker's result for a job it holds. p_result: {"status": "completed" | "needs_review", "classification", "ocrStatus",
-- "latexStatus", "report", "output": {"path", "sha256", "md5", "bytes", "pages"}}.
-- A completed job switches the paper to the enhanced copy only when the paper still has the file the job was made from;
-- the paper's version goes up so phones offer the new copy. Returns {"applied": bool, "replacedPath": text | null}.
create or replace function public.paper_job_complete(p_job bigint, p_worker text, p_result jsonb)
returns jsonb
language plpgsql
as $$
declare
  j public.paper_jobs;
  p public.past_papers;
  st text := p_result->>'status';
  o jsonb := p_result->'output';
  old_path text;
begin
  if st not in ('completed', 'needs_review') then
    raise exception 'status must be completed or needs_review';
  end if;
  select * into j from public.paper_jobs where id = p_job for update;
  if not found or j.status <> 'processing' or j.locked_by is distinct from p_worker then
    raise exception 'job % is not held by %', p_job, p_worker;
  end if;
  if st = 'completed' and (o is null or o->>'path' is null or o->>'md5' is null) then
    raise exception 'a completed job needs its output';
  end if;
  update public.paper_jobs set status = st, locked_by = null, locked_until = null, last_error = null, finished_at = now(), updated_at = now(),
         classification = p_result->>'classification', ocr_status = p_result->>'ocrStatus', latex_status = p_result->>'latexStatus',
         report = p_result->'report', output_path = o->>'path', output_sha256 = o->>'sha256', output_md5 = o->>'md5',
         output_bytes = (o->>'bytes')::bigint, output_pages = (o->>'pages')::int
   where id = p_job;
  if st <> 'completed' then
    return jsonb_build_object('applied', false, 'replacedPath', null);
  end if;
  select * into p from public.past_papers where id = j.paper_id for update;
  if not found or p.sha256 <> j.source_sha256 or coalesce(p.enhanced_pipeline, 0) > j.pipeline_version then
    -- The paper's file changed meanwhile, or a newer pipeline already serves it: keep what is there.
    return jsonb_build_object('applied', false, 'replacedPath', null);
  end if;
  old_path := p.enhanced_path;
  update public.past_papers set enhanced_path = o->>'path', enhanced_md5 = o->>'md5', enhanced_bytes = (o->>'bytes')::bigint,
         enhanced_pages = (o->>'pages')::int, enhanced_pipeline = j.pipeline_version, enhanced_at = now(), updated_at = now(),
         version = case when p.enhanced_md5 is distinct from o->>'md5' then p.version + 1 else p.version end
   where id = p.id;
  return jsonb_build_object('applied', true, 'replacedPath', case when old_path is distinct from o->>'path' then old_path end);
end;
$$;

-- A failed attempt. Retryable errors wait (1, 4, 9 ... minutes) until max_attempts; then, or for a permanent error, `failed`.
create or replace function public.paper_job_fail(p_job bigint, p_worker text, p_error text, p_retryable boolean default true)
returns text
language plpgsql
as $$
declare
  j public.paper_jobs;
  st text;
begin
  select * into j from public.paper_jobs where id = p_job for update;
  if not found or j.status <> 'processing' or j.locked_by is distinct from p_worker then
    raise exception 'job % is not held by %', p_job, p_worker;
  end if;
  st := case when p_retryable and j.attempts < j.max_attempts then 'pending' else 'failed' end;
  update public.paper_jobs set status = st, locked_by = null, locked_until = null, last_error = left(p_error, 2000),
         next_attempt_at = now() + make_interval(mins => j.attempts * j.attempts), finished_at = case when st = 'failed' then now() end,
         updated_at = now()
   where id = p_job;
  return st;
end;
$$;

-- Owner: put failed and needs_review jobs (of one paper, or all) back in the queue with fresh attempts. Returns how many.
create or replace function public.paper_jobs_retry(p_paper text default null)
returns integer
language sql
as $$
  with u as (update public.paper_jobs set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
              where status in ('failed', 'needs_review') and (p_paper is null or paper_id = p_paper) returning 1)
  select count(*)::int from u;
$$;

-- For the owner and the admin route: where processing stands. Looks at each paper's latest job only.
create or replace function public.paper_processing_summary()
returns jsonb
language sql
stable
as $$
  with latest as (
    select distinct on (j.paper_id) j.*, p.academic_path, p.subject_name
      from public.paper_jobs j join public.past_papers p on p.id = j.paper_id
     order by j.paper_id, j.pipeline_version desc, j.id desc)
  select jsonb_build_object(
    'papers', (select count(*) from public.past_papers),
    'skipped', (select jsonb_build_object('rejected', count(*) filter (where status = 'rejected'), 'withdrawn', count(*) filter (where status = 'withdrawn')) from public.past_papers),
    'withoutJob', (select count(*) from public.past_papers p where p.status in ('needs_review', 'published') and not exists (select 1 from public.paper_jobs j where j.paper_id = p.id)),
    'byStatus', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from latest group by status) s), '{}'),
    'byLevel', coalesce((select jsonb_object_agg(academic_path, s) from (
                  select academic_path, jsonb_object_agg(status, n) s from (select academic_path, status, count(*) n from latest group by 1, 2) x group by 1) y), '{}'),
    'bySubject', coalesce((select jsonb_agg(jsonb_build_object('path', academic_path, 'subject', subject_name, 'total', total, 'completed', done) order by academic_path, subject_name)
                  from (select academic_path, subject_name, count(*) total, count(*) filter (where status = 'completed') done from latest group by 1, 2) z), '[]'),
    'serving', (select count(*) from public.past_papers where enhanced_path is not null),
    'outputBytes', (select coalesce(sum(enhanced_bytes), 0) from public.past_papers),
    'lastCompletedAt', (select max(finished_at) from public.paper_jobs where status = 'completed'),
    'errors', coalesce((select jsonb_agg(jsonb_build_object('paper', paper_id, 'status', status, 'attempts', attempts, 'error', last_error) order by updated_at desc)
                  from (select * from latest where status in ('failed', 'needs_review') or last_error is not null order by updated_at desc limit 25) e), '[]'));
$$;

-- Two papers can never share an enhanced file.
create unique index if not exists past_papers_enhanced_path on public.past_papers (enhanced_path) where enhanced_path is not null;

-- True when no OTHER paper serves, or has a job that produced, this output path (the worker picks another name otherwise).
create or replace function public.paper_output_path_free(p_path text, p_paper text)
returns boolean
language sql
stable
as $$
  select not exists (select 1 from public.past_papers where enhanced_path = p_path and id <> p_paper)
     and not exists (select 1 from public.paper_jobs where output_path = p_path and paper_id <> p_paper);
$$;

-- Every paper in the library, whatever its status, a page at a time (keyset on id), with its latest job: for the worker's
-- inventory report. Returns {"items": [...], "next": id | null}.
create or replace function public.paper_inventory(p_after text default null, p_limit integer default 200)
returns jsonb
language sql
stable
as $$
  with lim as (select least(greatest(coalesce(p_limit, 200), 1), 1000) n),
  page as (
    select p.*, row_number() over (order by p.id) rn from public.past_papers p
     where p_after is null or p.id > p_after order by p.id limit (select n + 1 from lim))
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'academicPath', g.academic_path, 'subject', g.subject_name, 'subjectCode', g.subject_code,
        'year', g.exam_year, 'session', g.exam_session, 'paperNumber', g.paper_number, 'kind', g.kind, 'language', g.language, 'title', g.title,
        'pages', g.page_count, 'bytes', g.bytes, 'sha256', g.sha256, 'storagePath', g.storage_path, 'status', g.status, 'access', g.access,
        'rights', g.rights, 'enhancedPath', g.enhanced_path, 'enhancedPipeline', g.enhanced_pipeline,
        'job', (select jsonb_build_object('status', j.status, 'pipelineVersion', j.pipeline_version, 'attempts', j.attempts, 'error', j.last_error,
                  'classification', j.classification, 'ocrStatus', j.ocr_status, 'latexStatus', j.latex_status, 'outputPath', j.output_path)
                  from public.paper_jobs j where j.paper_id = g.id order by j.pipeline_version desc, j.id desc limit 1))
        order by g.rn) from page g where g.rn <= (select n from lim)), '[]'),
    'next', (select id from page where rn = (select n from lim) and exists (select 1 from page where rn > (select n from lim))));
$$;

-- ------------------------------------------------------------------------------------------------ serving the enhanced copy

-- What the app is told about a paper: the file it will download is the enhanced one when there is one.
create or replace function public.paper_summary(p public.past_papers)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', p.id, 'academicPath', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject_name,
    'subjectCode', p.subject_code, 'specialtyIds', to_jsonb(p.specialty_ids), 'year', p.exam_year, 'session', p.exam_session,
    'paperNumber', p.paper_number, 'kind', p.kind, 'language', p.language, 'title', p.title, 'description', p.description,
    'pages', coalesce(p.enhanced_pages, p.page_count), 'bytes', coalesce(p.enhanced_bytes, p.bytes), 'md5', coalesce(p.enhanced_md5, p.md5),
    'access', p.access, 'version', p.version, 'publishedAt', p.published_at, 'enhanced', p.enhanced_path is not null);
$$;

create or replace function public.paper_get(p_path text, p_id text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('paper', public.paper_summary(p), 'storagePath', coalesce(p.enhanced_path, p.storage_path))
    from public.past_papers p where p.id = p_id and p.academic_path = p_path and p.status = 'published';
$$;

create or replace function public.paper_check(p_path text, p_ids text[])
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(
           case when p.id is null then jsonb_build_object('id', i.id, 'status', 'gone')
                else jsonb_build_object('id', i.id, 'status', 'published', 'version', p.version, 'md5', coalesce(p.enhanced_md5, p.md5), 'access', p.access) end
           order by i.n), '[]')
    from unnest(p_ids[1:500]) with ordinality as i(id, n)
    left join public.past_papers p on p.id = i.id and p.academic_path = p_path and p.status = 'published';
$$;

-- Locked: only our server and the worker (service role) may call these or read the table.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'paper\_%') loop
    execute format('revoke all on function %s from public', r.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', r.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', r.sig); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.paper_jobs from anon, authenticated;
    execute 'drop policy if exists "paper_jobs: no direct access" on public.paper_jobs';
    execute 'create policy "paper_jobs: no direct access" on public.paper_jobs as restrictive for all to anon, authenticated using (false) with check (false)';
  end if;
end $$;
