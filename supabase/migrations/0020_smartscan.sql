-- BoshPlus SmartScan: the questions of a past paper, read from its PDF (typed text directly, scanned pages by OCR) and split
-- into numbered questions with their parts, marks, pages and diagrams, for the reader's "Questions" and "Ask AI" modes.
--
-- Run this once in the Supabase SQL editor, after 0019 (it needs 0014 for the library). It can be run again safely.
--
-- How it works:
--   * One scan per (paper, source file): `smartscan_docs` is keyed by the paper's sha256, so a paper is read once for
--     everyone and a changed file is read again. A student asking for a paper that is already read costs nothing.
--   * The paper worker (services/paper-worker, `python -m paperworker smartscan`) claims a document, reads it page by page
--     into `smartscan_pages` (text, line positions, OCR confidence, figures) and reports each page as it goes, so a failed
--     page is retried on its own. When every page is read it sends the structured questions (`ss_doc_put`).
--   * Nothing is guessed: a page that cannot be read stays failed (the document is `partial`), and a question the worker is
--     unsure of (confidence under 70, or a serious flag) is held back for an admin (`review`) instead of being shown.
--     Questions an admin has checked are `checked`; the rest that are shown are `auto` ("not checked yet" in the app).
--   * Page images and diagram crops live in the private bucket `boshplus-papers` under `smartscan/<doc>/`; students get
--     short signed links from our server, with the paper's Premium rules.
--   * Students never touch these tables or functions: row level security is on and the client roles are locked out.
--
-- Owner, in the SQL editor:
--     select public.ss_admin_docs(50);            -- every scanned paper and where it stands
--     select public.ss_admin_retry(1, null);      -- failed pages of document 1 back in the queue

create table if not exists public.smartscan_docs (
  id                 bigint      generated always as identity primary key,
  paper_id           text        not null references public.past_papers (id) on delete cascade,
  source_sha256      text        not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  -- queued: waiting for a worker; reading: pages being read; structuring: questions being found;
  -- ready: done; partial: done, but some pages could not be read; empty: read, no questions in it; failed: gave up.
  status             text        not null default 'queued' check (status in ('queued', 'reading', 'structuring', 'ready', 'partial', 'empty', 'failed')),
  -- What the worker is doing now, for the progress screen.
  step               text        check (step is null or step in ('analysing', 'text', 'ocr', 'questions', 'diagrams', 'structuring', 'saving')),
  pages_total        integer     check (pages_total is null or pages_total between 1 and 300),
  -- What the paper says about itself: title, subject, year, level, board, paper number, instructions, sections.
  meta               jsonb       not null default '{}',
  attempts           integer     not null default 0,
  max_attempts       integer     not null default 3,
  next_attempt_at    timestamptz not null default now(),
  locked_by          text,
  locked_until       timestamptz,
  last_error         text        check (last_error is null or length(last_error) <= 2000),
  requested_by       text,
  model              jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  finished_at        timestamptz,
  unique (paper_id, source_sha256)
);

-- One row per page: what kind it is, how it was read and how sure the reader was. The text is kept so questions can be
-- found again without reading the page again, and so an admin can compare.
create table if not exists public.smartscan_pages (
  doc_id          bigint      not null references public.smartscan_docs (id) on delete cascade,
  page_no         integer     not null check (page_no between 1 and 300),
  kind            text        check (kind is null or kind in ('digital', 'scanned')),
  status          text        not null default 'pending' check (status in ('pending', 'done', 'failed')),
  attempts        integer     not null default 0,
  max_attempts    integer     not null default 3,
  next_attempt_at timestamptz not null default now(),
  -- text: the PDF's own text layer; tesseract: OCR; vision: an AI model read the page image (low Tesseract confidence).
  source          text        check (source is null or source in ('text', 'tesseract', 'vision')),
  confidence      numeric(5, 1) check (confidence is null or confidence between 0 and 100),
  rotation        numeric(6, 2),
  text            text        check (text is null or length(text) <= 60000),
  -- [{t, b: [x0, y0, x1, y1]}] with coordinates 0..1 of the page, top left origin.
  lines           jsonb       not null default '[]',
  -- [{id, b: [x0, y0, x1, y1], path, kind}] regions that are pictures, graphs or tables, already cropped to the bucket.
  figures         jsonb       not null default '[]',
  image_path      text        check (image_path is null or (image_path ~ '^smartscan/[0-9]+/[a-z0-9_.-]+\.(png|jpg)$')),
  last_error      text        check (last_error is null or length(last_error) <= 1000),
  updated_at      timestamptz not null default now(),
  primary key (doc_id, page_no)
);

create table if not exists public.smartscan_questions (
  id           bigint      generated always as identity primary key,
  doc_id       bigint      not null references public.smartscan_docs (id) on delete cascade,
  ord          integer     not null check (ord between 0 and 1999),
  number       text        check (number is null or length(number) between 1 and 12),
  section      text        check (section is null or length(section) between 1 and 40),
  text         text        not null check (length(text) between 1 and 8000),
  marks        integer     check (marks is null or marks between 0 and 200),
  page_start   integer     not null check (page_start between 1 and 300),
  page_end     integer     not null check (page_end between 1 and 300),
  -- Where the question is on its first page: {page, b: [x0, y0, x1, y1]} (0..1), for the admin's highlight.
  bbox         jsonb,
  -- The text holds LaTeX between $...$ (or $$...$$) when this is true.
  has_math     boolean     not null default false,
  confidence   integer     not null check (confidence between 0 and 100),
  status       text        not null check (status in ('auto', 'review', 'checked', 'removed')),
  flags        text[]      not null default '{}',
  -- How many times students said something is wrong with it (ss_report).
  reports      integer     not null default 0,
  edited_by    text,
  edited_at    timestamptz,
  checked_by   text,
  checked_at   timestamptz,
  search_text  text        not null default '',
  search       tsvector    generated always as (to_tsvector('english', search_text)) stored,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (page_end >= page_start),
  unique (doc_id, ord)
);

alter table public.smartscan_questions add column if not exists reports integer not null default 0;

create table if not exists public.smartscan_parts (
  question_id bigint  not null references public.smartscan_questions (id) on delete cascade,
  ord         integer not null check (ord between 0 and 99),
  label       text    not null check (length(label) between 1 and 12),
  text        text    not null check (length(text) between 1 and 4000),
  marks       integer check (marks is null or marks between 0 and 200),
  primary key (question_id, ord)
);

create table if not exists public.smartscan_assets (
  id           bigint  generated always as identity primary key,
  question_id  bigint  not null references public.smartscan_questions (id) on delete cascade,
  kind         text    not null check (kind in ('figure', 'table')),
  page_no      integer not null check (page_no between 1 and 300),
  bbox         jsonb,
  storage_path text    not null check (storage_path ~ '^smartscan/[0-9]+/[a-z0-9_.-]+\.(png|jpg)$'),
  caption      text    check (caption is null or length(caption) <= 200)
);

-- Who asked for which paper to be scanned, for the daily limit only. Removed with the student's account.
create table if not exists public.smartscan_requests (
  id         bigint      generated always as identity primary key,
  user_id    text        not null check (length(user_id) between 4 and 128),
  doc_id     bigint      not null references public.smartscan_docs (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists smartscan_docs_queue on public.smartscan_docs (status, next_attempt_at, id);
create index if not exists smartscan_docs_paper on public.smartscan_docs (paper_id);
create index if not exists smartscan_questions_doc on public.smartscan_questions (doc_id, ord);
create index if not exists smartscan_questions_search on public.smartscan_questions using gin (search);
create index if not exists smartscan_assets_question on public.smartscan_assets (question_id);
create index if not exists smartscan_requests_user on public.smartscan_requests (user_id, created_at desc);
create index if not exists smartscan_requests_day on public.smartscan_requests (created_at);

alter table public.smartscan_docs enable row level security;
alter table public.smartscan_pages enable row level security;
alter table public.smartscan_questions enable row level security;
alter table public.smartscan_parts enable row level security;
alter table public.smartscan_assets enable row level security;
alter table public.smartscan_requests enable row level security;

-- ------------------------------------------------------------------------------------------------ shapes

-- A question as the app sees it. Assets carry their storage path for OUR server to sign; it never reaches the app.
create or replace function public.ss_question_json(q public.smartscan_questions, p_admin boolean default false)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('id', q.id, 'ord', q.ord, 'number', q.number, 'section', q.section, 'text', q.text, 'marks', q.marks,
    'pageStart', q.page_start, 'pageEnd', q.page_end, 'hasMath', q.has_math, 'status', q.status,
    'parts', coalesce((select jsonb_agg(jsonb_build_object('label', p.label, 'text', p.text, 'marks', p.marks) order by p.ord)
                         from public.smartscan_parts p where p.question_id = q.id), '[]'),
    'assets', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'page', a.page_no, 'caption', a.caption, 'path', a.storage_path) order by a.id)
                          from public.smartscan_assets a where a.question_id = q.id), '[]'))
    || case when p_admin then jsonb_build_object('confidence', q.confidence, 'flags', to_jsonb(q.flags), 'bbox', q.bbox,
             'reports', q.reports, 'editedBy', q.edited_by, 'editedAt', q.edited_at, 'checkedBy', q.checked_by, 'checkedAt', q.checked_at) else '{}' end;
$$;

create or replace function public.ss_paper_json(p public.past_papers)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', p.id, 'title', p.title, 'subjectId', p.subject_id, 'subject', p.subject_name, 'year', p.exam_year,
    'paperNumber', p.paper_number, 'kind', p.kind, 'academicPath', p.academic_path, 'access', p.access);
$$;

-- Where a document stands, for the progress screen.
create or replace function public.ss_doc_json(d public.smartscan_docs)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('id', d.id, 'status', d.status, 'step', d.step, 'pagesTotal', d.pages_total,
    'pagesDone', (select count(*) from public.smartscan_pages s where s.doc_id = d.id and s.status = 'done'),
    'pagesFailed', coalesce((select jsonb_agg(s.page_no order by s.page_no) from public.smartscan_pages s where s.doc_id = d.id and s.status = 'failed'), '[]'),
    'pagesScanned', (select count(*) from public.smartscan_pages s where s.doc_id = d.id and s.kind = 'scanned'),
    'questions', (select count(*) from public.smartscan_questions q where q.doc_id = d.id and q.status in ('auto', 'checked')),
    'held', (select count(*) from public.smartscan_questions q where q.doc_id = d.id and q.status = 'review'),
    'updatedAt', d.updated_at, 'finishedAt', d.finished_at);
$$;

-- The document for a paper's CURRENT file, or null.
create or replace function public.ss_current_doc(p_paper text)
returns public.smartscan_docs
language sql
stable
as $$
  select d.* from public.smartscan_docs d join public.past_papers p on p.id = d.paper_id and p.sha256 = d.source_sha256
   where d.paper_id = p_paper;
$$;

-- What a question's text is searched by: its section, its own text and its parts.
create or replace function public.ss_refresh_search(p_question bigint)
returns void
language sql
as $$
  update public.smartscan_questions q
     set search_text = left(concat_ws(' ', q.section, q.text, (select string_agg(p.text, ' ' order by p.ord) from public.smartscan_parts p where p.question_id = q.id)), 20000)
   where q.id = p_question;
$$;

-- ------------------------------------------------------------------------------------------------ students (via our server)

-- A student asks for a paper's questions. A paper that is already read (or being read) costs nothing; a new scan counts
-- towards the student's daily limit and the overall one. Only published papers of the student's own path.
-- Returns the document's state, or {"error": "not_found" | "quota" | "busy"}.
create or replace function public.ss_request(p_user text, p_path text, p_paper text, p_daily integer default 5, p_total integer default 200)
returns jsonb
language plpgsql
as $$
declare
  p public.past_papers;
  d public.smartscan_docs;
begin
  if coalesce(length(p_user), 0) not between 4 and 128 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  select * into p from public.past_papers where id = p_paper and academic_path = p_path and status = 'published';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  select * into d from public.smartscan_docs where paper_id = p.id and source_sha256 = p.sha256;
  if found then
    -- A document that gave up can be asked for again, once a day per student.
    if d.status = 'failed' and d.updated_at < now() - interval '1 hour' then
      if (select count(*) from public.smartscan_requests where user_id = p_user and created_at > now() - interval '1 day') >= p_daily then
        return jsonb_build_object('error', 'quota');
      end if;
      update public.smartscan_pages set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
       where doc_id = d.id and status = 'failed';
      update public.smartscan_docs set status = 'queued', step = null, attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
       where id = d.id returning * into d;
      insert into public.smartscan_requests (user_id, doc_id) values (p_user, d.id);
    end if;
    return jsonb_build_object('doc', public.ss_doc_json(d), 'paper', public.ss_paper_json(p));
  end if;
  if (select count(*) from public.smartscan_requests where user_id = p_user and created_at > now() - interval '1 day') >= p_daily then
    return jsonb_build_object('error', 'quota');
  end if;
  if (select count(*) from public.smartscan_docs where created_at > now() - interval '1 day') >= p_total then
    return jsonb_build_object('error', 'busy');
  end if;
  insert into public.smartscan_docs (paper_id, source_sha256, requested_by, pages_total)
  values (p.id, p.sha256, p_user, case when p.page_count between 1 and 300 then p.page_count end)
  on conflict (paper_id, source_sha256) do nothing
  returning * into d;
  if d.id is null then
    select * into d from public.smartscan_docs where paper_id = p.id and source_sha256 = p.sha256;
  else
    insert into public.smartscan_requests (user_id, doc_id) values (p_user, d.id);
  end if;
  return jsonb_build_object('doc', public.ss_doc_json(d), 'paper', public.ss_paper_json(p));
end;
$$;

-- Where the scan of a paper stands: {"doc": {...} | null, "paper": {...}} or {"error": "not_found"}.
create or replace function public.ss_status(p_path text, p_paper text)
returns jsonb
language plpgsql
stable
as $$
declare
  p public.past_papers;
  d public.smartscan_docs;
begin
  select * into p from public.past_papers where id = p_paper and academic_path = p_path and status = 'published';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  d := public.ss_current_doc(p.id);
  return jsonb_build_object('doc', case when d.id is null then null else public.ss_doc_json(d) end, 'paper', public.ss_paper_json(p));
end;
$$;

-- The questions of a paper students may see (checked, or found with enough confidence), in paper order.
create or replace function public.ss_questions(p_path text, p_paper text)
returns jsonb
language plpgsql
stable
as $$
declare
  p public.past_papers;
  d public.smartscan_docs;
begin
  select * into p from public.past_papers where id = p_paper and academic_path = p_path and status = 'published';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  d := public.ss_current_doc(p.id);
  if d.id is null then
    return jsonb_build_object('doc', null, 'paper', public.ss_paper_json(p), 'questions', '[]'::jsonb);
  end if;
  return jsonb_build_object('doc', public.ss_doc_json(d), 'paper', public.ss_paper_json(p),
    'meta', d.meta - 'raw',
    'questions', coalesce((select jsonb_agg(public.ss_question_json(q) order by q.ord) from public.smartscan_questions q
                            where q.doc_id = d.id and q.status in ('auto', 'checked')), '[]'));
end;
$$;

-- One question students may see, with its paper (for the AI helper and the details screen), or {"error": "not_found"}.
create or replace function public.ss_question(p_path text, p_question bigint)
returns jsonb
language sql
stable
as $$
  select coalesce((
    select jsonb_build_object('question', public.ss_question_json(q), 'paper', public.ss_paper_json(p), 'meta', d.meta - 'raw')
      from public.smartscan_questions q
      join public.smartscan_docs d on d.id = q.doc_id
      join public.past_papers p on p.id = d.paper_id and p.sha256 = d.source_sha256
     where q.id = p_question and q.status in ('auto', 'checked') and p.status = 'published' and p.academic_path = p_path),
    jsonb_build_object('error', 'not_found'));
$$;

-- Questions of the student's path matching words (stemmed: "integrate" finds "integration"), best first.
-- p_filters: {subject, year, section, paper}. Returns {items: [{question, paper}], total, years: [int], papers}.
create or replace function public.ss_search(p_path text, p_q text, p_filters jsonb default '{}', p_limit integer default 30)
returns jsonb
language plpgsql
stable
as $$
declare
  tsq tsquery := websearch_to_tsquery('english', left(coalesce(p_q, ''), 200));
  lim integer := least(greatest(coalesce(p_limit, 30), 1), 50);
  f jsonb := coalesce(p_filters, '{}');
begin
  if numnode(tsq) = 0 then
    return jsonb_build_object('items', '[]'::jsonb, 'total', 0, 'years', '[]'::jsonb, 'papers', 0);
  end if;
  return (
    with hits as (
      select q, p, ts_rank_cd(q.search, tsq) as rank
        from public.smartscan_questions q
        join public.smartscan_docs d on d.id = q.doc_id
        join public.past_papers p on p.id = d.paper_id and p.sha256 = d.source_sha256
       where q.search @@ tsq and q.status in ('auto', 'checked') and p.status = 'published' and p.academic_path = p_path
         and (f->>'subject' is null or p.subject_id = f->>'subject')
         and (f->>'year' is null or p.exam_year = (f->>'year')::int)
         and (f->>'section' is null or q.section ilike (f->>'section'))
         and (f->>'paper' is null or p.id = f->>'paper'))
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object('question', public.ss_question_json(h.q), 'paper', public.ss_paper_json(h.p)) order by h.rank desc, (h.p).exam_year desc nulls last, (h.q).id)
                           from (select * from hits order by rank desc, (p).exam_year desc nulls last, (q).id limit lim) h), '[]'),
      'total', (select count(*) from hits),
      'years', coalesce((select jsonb_agg(y order by y) from (select distinct (p).exam_year y from hits where (p).exam_year is not null) ys), '[]'),
      'papers', (select count(distinct (p).id) from hits)));
end;
$$;

-- Questions from OTHER papers of the same path and subject that share the most words with this one.
create or replace function public.ss_related(p_path text, p_question bigint, p_limit integer default 5)
returns jsonb
language plpgsql
stable
as $$
declare
  base record;
  tsq tsquery;
begin
  select q.id, q.search, d.paper_id, p.subject_id, p.subject_name into base
    from public.smartscan_questions q join public.smartscan_docs d on d.id = q.doc_id join public.past_papers p on p.id = d.paper_id
   where q.id = p_question and p.academic_path = p_path and p.status = 'published';
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  -- The question's own (already stemmed) words, any of them.
  select to_tsquery('simple', string_agg(quote_literal(l), ' | ')) into tsq from unnest(tsvector_to_array(base.search)) l where length(l) >= 3 and l ~ '^[[:alnum:]]+$';
  if tsq is null then
    return jsonb_build_object('items', '[]'::jsonb);
  end if;
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object('question', public.ss_question_json(r.q), 'paper', public.ss_paper_json(r.p)) order by r.rank desc)
      from (select q, p, ts_rank_cd(q.search, tsq, 1) as rank
              from public.smartscan_questions q
              join public.smartscan_docs d on d.id = q.doc_id
              join public.past_papers p on p.id = d.paper_id and p.sha256 = d.source_sha256
             where q.search @@ tsq and q.status in ('auto', 'checked') and p.status = 'published' and p.academic_path = p_path
               and p.id <> base.paper_id
               and (p.subject_id is not distinct from base.subject_id and p.subject_name = base.subject_name)
             order by rank desc, q.id
             limit least(greatest(coalesce(p_limit, 5), 1), 20)) r
     where r.rank >= 0.05), '[]'));
end;
$$;

-- A student says something is wrong with a question (its text, its diagram, a missing part). The question stays shown (one
-- report must not hide it from everyone); it is flagged so it sorts to the top of the admin's review, with a count.
create or replace function public.ss_report(p_path text, p_question bigint, p_reason text)
returns boolean
language plpgsql
as $$
declare
  flag text := 'reported_' || p_reason;
begin
  if p_reason not in ('wrong_text', 'wrong_figure', 'missing_part') then
    return false;
  end if;
  update public.smartscan_questions q
     set flags = case when flag = any (q.flags) then q.flags else q.flags || flag end,
         reports = q.reports + 1, updated_at = now()
    from public.smartscan_docs d join public.past_papers p on p.id = d.paper_id
   where q.id = p_question and d.id = q.doc_id and q.status in ('auto', 'checked') and p.status = 'published' and p.academic_path = p_path;
  return found;
end;
$$;

-- Account deletion: forget which papers the student asked to be scanned.
create or replace function public.ss_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.smartscan_requests where user_id = p_user;
  get diagnostics n = row_count;
  update public.smartscan_docs set requested_by = null where requested_by = p_user;
  return n;
end;
$$;

-- ------------------------------------------------------------------------------------------------ the worker

-- Gives a worker one document to work on for p_lease_seconds: a queued or unfinished one whose time has come, or one whose
-- previous worker's lease ran out. Returns {doc, paper: {...storagePath, sha256, language}, pages: [...]} or null.
-- Pages that are already read come back with their text and figures, so questions can be found without reading them again.
create or replace function public.ss_doc_claim(p_worker text, p_lease_seconds integer default 1800)
returns jsonb
language plpgsql
as $$
declare
  d public.smartscan_docs;
  p public.past_papers;
begin
  if coalesce(trim(p_worker), '') = '' then
    raise exception 'name the worker';
  end if;
  select * into d from public.smartscan_docs x
   where x.status in ('queued', 'reading', 'structuring') and x.next_attempt_at <= now() and (x.locked_until is null or x.locked_until < now())
   order by x.next_attempt_at, x.id
   limit 1
   for update skip locked;
  if not found then
    return null;
  end if;
  update public.smartscan_docs set locked_by = p_worker, step = coalesce(step, 'analysing'),
         locked_until = now() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 1800), 60), 7200)),
         status = case when status = 'queued' then 'reading' else status end, updated_at = now()
   where id = d.id returning * into d;
  select * into p from public.past_papers where id = d.paper_id;
  return jsonb_build_object(
    'doc', jsonb_build_object('id', d.id, 'status', d.status, 'pagesTotal', d.pages_total, 'attempts', d.attempts, 'sourceSha256', d.source_sha256),
    'paper', jsonb_build_object('id', p.id, 'academicPath', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject_name,
      'subjectCode', p.subject_code, 'year', p.exam_year, 'session', p.exam_session, 'paperNumber', p.paper_number, 'kind', p.kind,
      'language', p.language, 'title', p.title, 'storagePath', p.storage_path, 'sha256', p.sha256, 'current', p.sha256 = d.source_sha256),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('page', s.page_no, 'kind', s.kind, 'status', s.status, 'attempts', s.attempts,
                         'due', s.next_attempt_at <= now(), 'source', s.source, 'confidence', s.confidence,
                         'text', case when s.status = 'done' then s.text end, 'lines', case when s.status = 'done' then s.lines end,
                         'figures', case when s.status = 'done' then s.figures end) order by s.page_no)
                         from public.smartscan_pages s where s.doc_id = d.id), '[]'));
end;
$$;

create or replace function public.ss_holds(p_doc bigint, p_worker text)
returns public.smartscan_docs
language plpgsql
as $$
declare
  d public.smartscan_docs;
begin
  select * into d from public.smartscan_docs where id = p_doc for update;
  if not found or d.locked_by is distinct from p_worker or d.locked_until < now() then
    raise exception 'document % is not held by %', p_doc, p_worker;
  end if;
  return d;
end;
$$;

-- The pages of a document the worker opened: [{page, kind}]. Adds the ones that are missing; never changes read pages.
create or replace function public.ss_doc_pages(p_doc bigint, p_worker text, p_pages jsonb)
returns integer
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
  total integer := jsonb_array_length(coalesce(p_pages, '[]'));
begin
  if total not between 1 and 300 then
    raise exception 'a document has 1 to 300 pages';
  end if;
  insert into public.smartscan_pages (doc_id, page_no, kind)
  select d.id, (e->>'page')::int, e->>'kind' from jsonb_array_elements(p_pages) e
  on conflict (doc_id, page_no) do update set kind = coalesce(public.smartscan_pages.kind, excluded.kind);
  update public.smartscan_docs set pages_total = total, updated_at = now() where id = d.id;
  return total;
end;
$$;

-- What the worker is doing now (for the progress screen); also renews its lease.
create or replace function public.ss_doc_step(p_doc bigint, p_worker text, p_step text, p_lease_seconds integer default 1800)
returns void
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
begin
  update public.smartscan_docs set step = p_step, updated_at = now(),
         status = case when p_step in ('questions', 'diagrams', 'structuring', 'saving') then 'structuring' else status end,
         locked_until = now() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 1800), 60), 7200))
   where id = d.id;
end;
$$;

-- One page read: {kind, source, confidence, rotation, text, lines, figures, imagePath}. Or a failure:
-- {error, retryable}: a retryable failure waits and is tried again (3 times), anything else fails the page for good.
create or replace function public.ss_page_put(p_doc bigint, p_worker text, p_page integer, p_result jsonb)
returns text
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
  s public.smartscan_pages;
begin
  select * into s from public.smartscan_pages where doc_id = d.id and page_no = p_page for update;
  if not found then
    raise exception 'page % is not in document %', p_page, p_doc;
  end if;
  if p_result ? 'error' then
    update public.smartscan_pages set attempts = attempts + 1, last_error = left(p_result->>'error', 1000), updated_at = now(),
           status = case when coalesce((p_result->>'retryable')::boolean, false) and attempts + 1 < max_attempts then 'pending' else 'failed' end,
           next_attempt_at = now() + make_interval(secs => 60 * power(2, attempts)::int)
     where doc_id = d.id and page_no = p_page returning * into s;
    return s.status;
  end if;
  update public.smartscan_pages set status = 'done', attempts = attempts + 1, last_error = null, updated_at = now(),
         kind = coalesce(p_result->>'kind', kind), source = p_result->>'source', confidence = (p_result->>'confidence')::numeric,
         rotation = (p_result->>'rotation')::numeric, text = left(coalesce(p_result->>'text', ''), 60000),
         lines = coalesce(p_result->'lines', '[]'), figures = coalesce(p_result->'figures', '[]'), image_path = p_result->>'imagePath'
   where doc_id = d.id and page_no = p_page;
  update public.smartscan_docs set step = case when p_result->>'source' = 'text' then 'text' else 'ocr' end, updated_at = now() where id = d.id;
  return 'done';
end;
$$;

-- Lets go of a document with pages still waiting to be tried again; it comes back when the first of them is due.
create or replace function public.ss_doc_release(p_doc bigint, p_worker text)
returns void
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
begin
  update public.smartscan_docs set locked_by = null, locked_until = null, updated_at = now(),
         next_attempt_at = coalesce((select min(next_attempt_at) from public.smartscan_pages where doc_id = d.id and status = 'pending'), now())
   where id = d.id;
end;
$$;

-- The questions found in a document whose pages are all read (or failed for good). p_result: {meta, model, questions: [{number,
-- section, text, marks, pageStart, pageEnd, bbox, hasMath, confidence, flags, parts: [{label, text, marks}], assets: [{kind, page,
-- bbox, path, caption}]}]}. Questions an admin already checked or edited are kept; everything else is replaced.
-- Whatever the worker says, a question under 70% or with a serious flag is held for review, never shown.
-- Returns the document's state.
create or replace function public.ss_doc_put(p_doc bigint, p_worker text, p_result jsonb)
returns jsonb
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
  e jsonb;
  part jsonb;
  asset jsonb;
  qid bigint;
  i integer := 0;
  j integer;
  conf integer;
  fl text[];
  kept integer;
  final text;
  serious constant text[] := array['not_in_source', 'merged', 'incomplete', 'missing_number', 'unreadable_symbols', 'missing_figure'];
begin
  if exists (select 1 from public.smartscan_pages where doc_id = d.id and status = 'pending') then
    raise exception 'document % still has pages to read', p_doc;
  end if;
  if jsonb_typeof(coalesce(p_result->'questions', 'null')) <> 'array' or jsonb_array_length(p_result->'questions') > 400 then
    raise exception 'questions must be a list of at most 400';
  end if;
  delete from public.smartscan_questions where doc_id = d.id and status <> 'checked' and edited_at is null;
  select coalesce(max(ord) + 1, 0) into i from public.smartscan_questions where doc_id = d.id;
  for e in select * from jsonb_array_elements(p_result->'questions') loop
    -- A question an admin kept already (same number and section) is not added twice.
    if exists (select 1 from public.smartscan_questions where doc_id = d.id and number is not distinct from nullif(e->>'number', '')
                 and section is not distinct from nullif(e->>'section', '')) then
      continue;
    end if;
    conf := least(greatest(coalesce((e->>'confidence')::numeric, 0), 0), 100)::int;
    fl := coalesce(array(select jsonb_array_elements_text(coalesce(e->'flags', '[]'))), '{}');
    insert into public.smartscan_questions (doc_id, ord, number, section, text, marks, page_start, page_end, bbox, has_math, confidence, status, flags)
    values (d.id, i, nullif(e->>'number', ''), nullif(e->>'section', ''), e->>'text', (e->>'marks')::int, (e->>'pageStart')::int,
            greatest((e->>'pageStart')::int, coalesce((e->>'pageEnd')::int, (e->>'pageStart')::int)), e->'bbox',
            coalesce((e->>'hasMath')::boolean, false), conf,
            case when conf < 70 or fl && serious then 'review' else 'auto' end, fl)
    returning id into qid;
    j := 0;
    for part in select * from jsonb_array_elements(coalesce(e->'parts', '[]')) loop
      insert into public.smartscan_parts (question_id, ord, label, text, marks) values (qid, j, part->>'label', part->>'text', (part->>'marks')::int);
      j := j + 1;
    end loop;
    for asset in select * from jsonb_array_elements(coalesce(e->'assets', '[]')) loop
      insert into public.smartscan_assets (question_id, kind, page_no, bbox, storage_path, caption)
      values (qid, coalesce(asset->>'kind', 'figure'), (asset->>'page')::int, asset->'bbox', asset->>'path', left(asset->>'caption', 200));
    end loop;
    perform public.ss_refresh_search(qid);
    i := i + 1;
  end loop;
  -- Paper order again: kept and new questions together, by page, then by number (9 before 10).
  update public.smartscan_questions set ord = ord + 1000 where doc_id = d.id;
  update public.smartscan_questions q set ord = r.rn - 1
    from (select id, row_number() over (order by page_start, nullif(substring(number from '^[0-9]+'), '')::int nulls last, number, id) rn
            from public.smartscan_questions where doc_id = d.id) r
   where q.id = r.id;
  select count(*) into kept from public.smartscan_questions where doc_id = d.id and status <> 'removed';
  final := case
    when not exists (select 1 from public.smartscan_pages where doc_id = d.id and status = 'done') then 'failed'
    when kept = 0 and exists (select 1 from public.smartscan_pages where doc_id = d.id and status = 'failed') then 'partial'
    when kept = 0 then 'empty'
    when exists (select 1 from public.smartscan_pages where doc_id = d.id and status = 'failed') then 'partial'
    else 'ready' end;
  update public.smartscan_docs set status = final, step = null, meta = coalesce(p_result->'meta', '{}'), model = p_result->'model',
         locked_by = null, locked_until = null, last_error = case when final = 'failed' then 'no page could be read' end,
         finished_at = now(), updated_at = now()
   where id = d.id returning * into d;
  return public.ss_doc_json(d);
end;
$$;

-- Finding the questions failed (the AI was unreachable, its answer was unusable...). Retried 3 times with growing waits.
create or replace function public.ss_doc_fail(p_doc bigint, p_worker text, p_error text, p_retryable boolean default true)
returns text
language plpgsql
as $$
declare
  d public.smartscan_docs := public.ss_holds(p_doc, p_worker);
begin
  update public.smartscan_docs set attempts = attempts + 1, last_error = left(p_error, 2000), locked_by = null, locked_until = null, updated_at = now(),
         status = case when p_retryable and attempts + 1 < max_attempts then status else 'failed' end,
         step = case when p_retryable and attempts + 1 < max_attempts then step end,
         next_attempt_at = now() + make_interval(secs => 120 * power(2, attempts)::int),
         finished_at = case when p_retryable and attempts + 1 < max_attempts then null else now() end
   where id = d.id returning * into d;
  return d.status;
end;
$$;

-- ------------------------------------------------------------------------------------------------ admins (ADMIN_USER_IDS, via our server)

-- Every document, newest first, with how many questions wait for a check.
create or replace function public.ss_admin_docs(p_limit integer default 50)
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(x.j order by x.updated_at desc), '[]') from (
    select d.updated_at, public.ss_doc_json(d) || jsonb_build_object('paper', public.ss_paper_json(p), 'current', p.sha256 = d.source_sha256,
             'checked', (select count(*) from public.smartscan_questions q where q.doc_id = d.id and q.status = 'checked'),
             'reported', (select count(*) from public.smartscan_questions q where q.doc_id = d.id and q.reports > 0 and q.status <> 'removed'),
             'lastError', d.last_error) as j
      from public.smartscan_docs d join public.past_papers p on p.id = d.paper_id
     order by d.updated_at desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200)) x;
$$;

-- One document for review: its pages (text, confidence, image) and every question, held ones first.
create or replace function public.ss_admin_doc(p_doc bigint)
returns jsonb
language sql
stable
as $$
  select coalesce((
    select jsonb_build_object('doc', public.ss_doc_json(d) || jsonb_build_object('lastError', d.last_error, 'meta', d.meta),
      'paper', public.ss_paper_json(p),
      'pages', coalesce((select jsonb_agg(jsonb_build_object('page', s.page_no, 'kind', s.kind, 'status', s.status, 'source', s.source,
                  'confidence', s.confidence, 'rotation', s.rotation, 'imagePath', s.image_path, 'error', s.last_error) order by s.page_no)
                  from public.smartscan_pages s where s.doc_id = d.id), '[]'),
      'questions', coalesce((select jsonb_agg(public.ss_question_json(q, true) order by case when q.status = 'review' then 0 when q.reports > 0 then 1 when q.status = 'auto' then 2 else 3 end, q.ord)
                  from public.smartscan_questions q where q.doc_id = d.id and q.status <> 'removed'), '[]'))
      from public.smartscan_docs d join public.past_papers p on p.id = d.paper_id where d.id = p_doc),
    jsonb_build_object('error', 'not_found'));
$$;

-- An admin corrects a question: {number, section, text, marks, hasMath, parts: [{label, text, marks}]} (any of them).
-- p_check marks it checked (shown to students as checked); otherwise it keeps its status. Returns the question.
create or replace function public.ss_admin_save(p_question bigint, p_by text, p_patch jsonb, p_check boolean default false)
returns jsonb
language plpgsql
as $$
declare
  q public.smartscan_questions;
  part jsonb;
  j integer := 0;
begin
  select * into q from public.smartscan_questions where id = p_question and status <> 'removed' for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if p_patch ? 'text' and coalesce(length(trim(p_patch->>'text')), 0) = 0 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  update public.smartscan_questions set
         number = case when p_patch ? 'number' then nullif(trim(p_patch->>'number'), '') else number end,
         section = case when p_patch ? 'section' then nullif(trim(p_patch->>'section'), '') else section end,
         text = case when p_patch ? 'text' then trim(p_patch->>'text') else text end,
         marks = case when p_patch ? 'marks' then (p_patch->>'marks')::int else marks end,
         has_math = case when p_patch ? 'hasMath' then (p_patch->>'hasMath')::boolean else has_math end,
         edited_by = case when p_patch = '{}'::jsonb then edited_by else p_by end,
         edited_at = case when p_patch = '{}'::jsonb then edited_at else now() end,
         status = case when p_check then 'checked' else status end,
         checked_by = case when p_check then p_by else checked_by end,
         checked_at = case when p_check then now() else checked_at end,
         reports = case when p_check then 0 else reports end,
         flags = case when p_check then array(select f from unnest(flags) f where f not like 'reported\_%') else flags end,
         updated_at = now()
   where id = q.id;
  if p_patch ? 'parts' then
    delete from public.smartscan_parts where question_id = q.id;
    for part in select * from jsonb_array_elements(coalesce(p_patch->'parts', '[]')) loop
      insert into public.smartscan_parts (question_id, ord, label, text, marks) values (q.id, j, part->>'label', part->>'text', (part->>'marks')::int);
      j := j + 1;
    end loop;
  end if;
  perform public.ss_refresh_search(q.id);
  select * into q from public.smartscan_questions where id = q.id;
  return public.ss_question_json(q, true);
end;
$$;

-- Not a question (or a duplicate): hidden from students. Kept, so a new run does not bring it back.
create or replace function public.ss_admin_remove(p_question bigint, p_by text)
returns boolean
language plpgsql
as $$
begin
  update public.smartscan_questions set status = 'removed', edited_by = p_by, edited_at = now(), updated_at = now()
   where id = p_question and status <> 'removed';
  return found;
end;
$$;

-- Failed pages (all, or the ones listed) back in the queue; the questions are found again once they are read.
-- Questions an admin checked or edited are kept.
create or replace function public.ss_admin_retry(p_doc bigint, p_pages integer[] default null)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  update public.smartscan_pages set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
   where doc_id = p_doc and (status = 'failed' or (p_pages is not null and page_no = any (p_pages)))
     and (p_pages is null or page_no = any (p_pages));
  get diagnostics n = row_count;
  update public.smartscan_docs set status = 'queued', step = null, attempts = 0, next_attempt_at = now(), last_error = null,
         locked_by = null, locked_until = null, finished_at = null, updated_at = now()
   where id = p_doc and (n > 0 or status in ('failed', 'empty', 'partial'));
  return n;
end;
$$;

-- Read the whole document again from scratch (after a pipeline change, say). Checked and edited questions are kept.
create or replace function public.ss_admin_reprocess(p_doc bigint)
returns boolean
language plpgsql
as $$
begin
  delete from public.smartscan_pages where doc_id = p_doc;
  update public.smartscan_docs set status = 'queued', step = null, attempts = 0, next_attempt_at = now(), last_error = null,
         locked_by = null, locked_until = null, finished_at = null, updated_at = now()
   where id = p_doc;
  return found;
end;
$$;

-- An admin queues a library paper (published or still being reviewed), with no daily limit. Returns the document.
create or replace function public.ss_admin_queue(p_paper text, p_by text)
returns jsonb
language plpgsql
as $$
declare
  p public.past_papers;
  d public.smartscan_docs;
begin
  select * into p from public.past_papers where id = p_paper and status in ('published', 'needs_review');
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  insert into public.smartscan_docs (paper_id, source_sha256, requested_by, pages_total)
  values (p.id, p.sha256, p_by, case when p.page_count between 1 and 300 then p.page_count end)
  on conflict (paper_id, source_sha256) do update set updated_at = now()
  returning * into d;
  return public.ss_doc_json(d) || jsonb_build_object('paper', public.ss_paper_json(p));
end;
$$;

-- Library papers that have no scan for their current file yet, for the admin's "Scan a paper" list.
create or replace function public.ss_admin_unscanned(p_q text default null, p_limit integer default 30)
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(public.ss_paper_json(x) order by x.exam_year desc nulls last, x.id), '[]') from (
    select p.* from public.past_papers p
     where p.status in ('published', 'needs_review')
       and not exists (select 1 from public.smartscan_docs d where d.paper_id = p.id and d.source_sha256 = p.sha256)
       and (coalesce(trim(p_q), '') = '' or p.title ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%' or p.subject_name ilike '%' || replace(replace(p_q, '%', ''), '_', '') || '%')
     order by p.exam_year desc nulls last, p.id
     limit least(greatest(coalesce(p_limit, 30), 1), 100)) x;
$$;

-- ------------------------------------------------------------------------------------------------ locked to our server

do $$
declare r record;
begin
  for r in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'ss\_%' loop
    execute format('revoke all on function %s from public', r.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', r.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', r.sig); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.smartscan_docs, public.smartscan_pages, public.smartscan_questions, public.smartscan_parts,
                  public.smartscan_assets, public.smartscan_requests from anon, authenticated;
    execute 'drop policy if exists "smartscan_docs: no direct access" on public.smartscan_docs';
    execute 'create policy "smartscan_docs: no direct access" on public.smartscan_docs as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_pages: no direct access" on public.smartscan_pages';
    execute 'create policy "smartscan_pages: no direct access" on public.smartscan_pages as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_questions: no direct access" on public.smartscan_questions';
    execute 'create policy "smartscan_questions: no direct access" on public.smartscan_questions as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_parts: no direct access" on public.smartscan_parts';
    execute 'create policy "smartscan_parts: no direct access" on public.smartscan_parts as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_assets: no direct access" on public.smartscan_assets';
    execute 'create policy "smartscan_assets: no direct access" on public.smartscan_assets as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "smartscan_requests: no direct access" on public.smartscan_requests';
    execute 'create policy "smartscan_requests: no direct access" on public.smartscan_requests as restrictive for all to anon, authenticated using (false) with check (false)';
  end if;
end $$;
