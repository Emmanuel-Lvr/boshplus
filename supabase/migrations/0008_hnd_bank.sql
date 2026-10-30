-- BoshPlus HND past-question bank: source PDFs, papers, questions, figures, and the student PDF requests.
--
-- Run this once in the Supabase SQL editor, after 0007. It can be run again safely.
--
-- How data gets here: services/hnd-bank reads the scanned PDFs, an admin reviews and approves each paper on their own
-- computer, and `hndbank publish` sends ONLY approved papers here with the secret key (hnd_publish_exam). Students never
-- write; they read through our server (/api/hnd), which calls the read functions below. Row level security is on with no
-- policies, and the anonymous and signed-in Supabase roles are locked out at the bottom: only the service role gets in.
--
-- Normalized: the paper's metadata lives once in hnd_exams; a question row holds the main question with its parts
-- (nested, in order) as JSON, because parts are always read together with their question.

create table if not exists public.hnd_documents (
  id           text        primary key check (id ~ '^doc_[a-f0-9]{16}$'),
  filename     text        not null,
  sha256       text        not null check (sha256 ~ '^[a-f0-9]{64}$'),
  page_count   integer     not null check (page_count >= 0),
  status       text        not null check (status in ('pending', 'processing', 'needs_review', 'verified', 'failed')),
  storage_path text        not null,
  report       jsonb,
  error        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.hnd_exams (
  id                    text        primary key check (id ~ '^[a-z0-9][a-z0-9_.-]{2,159}$'),
  document_id           text        not null references public.hnd_documents (id) on delete cascade,
  schema_version        text        not null,
  authority             text,
  qualification         text        not null default 'HND' check (qualification = 'HND'),
  exam_title            text,
  exam_year             integer     check (exam_year between 1990 and 2100),
  exam_session          text,
  specialty             text,
  specialty_codes       text[]      not null default '{}',
  subject               text,
  -- Lower-case words of the subject, for matching "Engineering Mathematics" whatever the capitals or spaces.
  subject_key           text        generated always as (lower(regexp_replace(coalesce(subject, ''), '[^A-Za-z0-9]+', ' ', 'g'))) stored,
  subject_code          text,
  paper_number          text,
  paper_type            text,
  duration              text,
  duration_minutes      integer,
  total_marks           numeric,
  credit                text,
  language              text,
  general_instructions  jsonb       not null default '[]',
  sections              jsonb       not null default '[]',
  source_filename       text        not null,
  source_pages          integer[]   not null default '{}',
  printed_page_count    integer,
  question_count        integer     not null default 0,
  extraction_confidence numeric,
  review_status         text        not null check (review_status in ('needs_review', 'verified', 'rejected')),
  review_notes          text,
  fingerprint           text        not null,
  approved_by           text,
  approved_at           timestamptz,
  published_at          timestamptz not null default now()
);

create table if not exists public.hnd_questions (
  id                    text        primary key check (id ~ '^[a-z0-9][a-z0-9_.-]{2,159}$'),
  exam_id               text        not null references public.hnd_exams (id) on delete cascade,
  position              integer     not null check (position >= 1),
  section_id            text,
  question_number       text        not null,
  label                 text        not null,
  question_text         text        not null,
  marks                 numeric,
  marks_text            text,
  question_type         text        not null,
  options               jsonb       not null default '[]',
  subquestions          jsonb       not null default '[]',
  diagrams              jsonb       not null default '[]',
  tables                jsonb       not null default '[]',
  formulas              jsonb       not null default '[]',
  unreadable            jsonb       not null default '[]',
  source_filename       text        not null,
  source_page           integer     not null,
  source_pages          integer[]   not null default '{}',
  extraction_confidence numeric,
  review_status         text        not null check (review_status in ('needs_review', 'verified', 'rejected')),
  review_flags          text[]      not null default '{}',
  -- The question, its parts and options as plain text (filled by the publisher), for word search.
  search_text           text        not null default '',
  search                tsvector    generated always as (to_tsvector('simple', search_text)) stored,
  unique (exam_id, position)
);

create table if not exists public.hnd_assets (
  id          text    primary key check (id ~ '^[a-z0-9][a-z0-9_.-]{2,159}$'),
  exam_id     text    not null references public.hnd_exams (id) on delete cascade,
  kind        text    not null,
  caption     text,
  source_page integer not null,
  bbox        jsonb   not null,
  width       integer not null,
  height      integer not null,
  sha256      text    not null,
  path        text    not null
);

-- Every student PDF made: who asked, for what, and where the file is (the same request is served from the file again).
create table if not exists public.hnd_pdf_requests (
  id           text        primary key check (id ~ '^[a-f0-9]{32,64}$'),
  user_id      text        not null,
  kind         text        not null check (kind in ('original', 'compilation', 'selection')),
  request      jsonb       not null,
  storage_path text        not null,
  pages        integer,
  created_at   timestamptz not null default now()
);

create index if not exists hnd_exams_browse on public.hnd_exams (review_status, (coalesce(exam_year, 0)) desc, id);
create index if not exists hnd_exams_codes on public.hnd_exams using gin (specialty_codes);
create index if not exists hnd_exams_subject on public.hnd_exams (subject_key);
create index if not exists hnd_exams_fingerprint on public.hnd_exams (fingerprint);
create index if not exists hnd_questions_exam on public.hnd_questions (exam_id, position);
create index if not exists hnd_questions_search on public.hnd_questions using gin (search);
create index if not exists hnd_assets_exam on public.hnd_assets (exam_id);
create index if not exists hnd_pdf_requests_user on public.hnd_pdf_requests (user_id, created_at desc);

alter table public.hnd_documents enable row level security;
alter table public.hnd_exams enable row level security;
alter table public.hnd_questions enable row level security;
alter table public.hnd_assets enable row level security;
alter table public.hnd_pdf_requests enable row level security;

-- ------------------------------------------------------------------------------------------------ writing (publisher)

-- Puts one APPROVED paper in the bank, replacing what was there for it: questions and figures that are no longer in the
-- paper are removed, the rest are updated in place (ids are stable, so running it again never duplicates anything).
-- Returns {"exam": id, "questions": n, "assets": n, "duplicate_of": <another exam id with the same fingerprint> | null}.
create or replace function public.hnd_publish_exam(p_document jsonb, p_exam jsonb, p_questions jsonb, p_assets jsonb)
returns jsonb
language plpgsql
as $$
declare
  eid text := p_exam->>'id';
  dup text;
begin
  if coalesce(p_exam->>'review_status', '') <> 'verified' then
    raise exception 'only verified papers can be published (% is %)', eid, p_exam->>'review_status';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) = 0 then
    raise exception 'a paper needs at least one question';
  end if;
  if exists (select 1 from jsonb_array_elements(p_questions) q where q->>'exam_id' <> eid or q->>'review_status' <> 'verified') then
    raise exception 'every question must belong to % and be verified', eid;
  end if;

  insert into public.hnd_documents (id, filename, sha256, page_count, status, storage_path, report, error)
  values (p_document->>'id', p_document->>'filename', p_document->>'sha256', (p_document->>'page_count')::int,
          p_document->>'status', p_document->>'storage_path', p_document->'report', p_document->>'error')
  on conflict (id) do update set filename = excluded.filename, status = excluded.status, storage_path = excluded.storage_path,
                                 report = excluded.report, error = excluded.error, updated_at = now();

  insert into public.hnd_exams (id, document_id, schema_version, authority, exam_title, exam_year, exam_session, specialty, specialty_codes,
    subject, subject_code, paper_number, paper_type, duration, duration_minutes, total_marks, credit, language, general_instructions, sections,
    source_filename, source_pages, printed_page_count, question_count, extraction_confidence, review_status, review_notes, fingerprint,
    approved_by, approved_at, published_at)
  values (eid, p_exam->>'document_id', p_exam->>'schema_version', p_exam->>'authority', p_exam->>'exam_title', (p_exam->>'exam_year')::int,
    p_exam->>'exam_session', p_exam->>'specialty', array(select jsonb_array_elements_text(coalesce(p_exam->'specialty_codes', '[]'))),
    p_exam->>'subject', p_exam->>'subject_code', p_exam->>'paper_number', p_exam->>'paper_type', p_exam->>'duration',
    (p_exam->>'duration_minutes')::int, (p_exam->>'total_marks')::numeric, p_exam->>'credit', p_exam->>'language',
    coalesce(p_exam->'general_instructions', '[]'), coalesce(p_exam->'sections', '[]'), p_exam->>'source_filename',
    array(select jsonb_array_elements_text(coalesce(p_exam->'source_pages', '[]'))::int), (p_exam->>'printed_page_count')::int,
    jsonb_array_length(p_questions), (p_exam->>'extraction_confidence')::numeric, 'verified', p_exam->>'review_notes', p_exam->>'fingerprint',
    p_exam->>'approved_by', (p_exam->>'approved_at')::timestamptz, now())
  on conflict (id) do update set document_id = excluded.document_id, schema_version = excluded.schema_version, authority = excluded.authority,
    exam_title = excluded.exam_title, exam_year = excluded.exam_year, exam_session = excluded.exam_session, specialty = excluded.specialty,
    specialty_codes = excluded.specialty_codes, subject = excluded.subject, subject_code = excluded.subject_code, paper_number = excluded.paper_number,
    paper_type = excluded.paper_type, duration = excluded.duration, duration_minutes = excluded.duration_minutes, total_marks = excluded.total_marks,
    credit = excluded.credit, language = excluded.language, general_instructions = excluded.general_instructions, sections = excluded.sections,
    source_filename = excluded.source_filename, source_pages = excluded.source_pages, printed_page_count = excluded.printed_page_count,
    question_count = excluded.question_count, extraction_confidence = excluded.extraction_confidence, review_status = 'verified',
    review_notes = excluded.review_notes, fingerprint = excluded.fingerprint, approved_by = excluded.approved_by, approved_at = excluded.approved_at,
    published_at = now();

  -- The paper's questions are replaced as a whole (inside this one transaction), so a corrected paper never keeps a stale
  -- question and a re-ordered one cannot collide on (exam_id, position). Ids are stable, so links to questions keep working.
  delete from public.hnd_questions where exam_id = eid;
  insert into public.hnd_questions (id, exam_id, position, section_id, question_number, label, question_text, marks, marks_text, question_type,
    options, subquestions, diagrams, tables, formulas, unreadable, source_filename, source_page, source_pages, extraction_confidence,
    review_status, review_flags, search_text)
  select q->>'id', eid, (q->>'position')::int, q->>'section_id', q->>'question_number', q->>'label', coalesce(q->>'text', ''),
         (q->>'marks')::numeric, q->>'marks_text', q->>'question_type', coalesce(q->'options', '[]'), coalesce(q->'subquestions', '[]'),
         coalesce(q->'diagrams', '[]'), coalesce(q->'tables', '[]'), coalesce(q->'formulas', '[]'), coalesce(q->'unreadable', '[]'),
         q->>'source_filename', (q->>'source_page')::int, array(select jsonb_array_elements_text(coalesce(q->'source_pages', '[]'))::int),
         (q->>'extraction_confidence')::numeric, 'verified', array(select jsonb_array_elements_text(coalesce(q->'review_flags', '[]'))),
         coalesce(q->>'search_text', '')
    from jsonb_array_elements(p_questions) q;

  delete from public.hnd_assets where exam_id = eid;
  insert into public.hnd_assets (id, exam_id, kind, caption, source_page, bbox, width, height, sha256, path)
  select a->>'id', eid, a->>'kind', a->>'caption', (a->>'source_page')::int, a->'bbox', (a->>'width')::int, (a->>'height')::int, a->>'sha256', a->>'path'
    from jsonb_array_elements(coalesce(p_assets, '[]')) a;

  select id into dup from public.hnd_exams where fingerprint = p_exam->>'fingerprint' and id <> eid limit 1;
  return jsonb_build_object('exam', eid, 'questions', jsonb_array_length(p_questions), 'assets', jsonb_array_length(coalesce(p_assets, '[]')), 'duplicate_of', dup);
end;
$$;

-- Takes a paper out of the bank (its questions and figures go with it). Returns true when something was removed.
create or replace function public.hnd_unpublish_exam(p_exam text)
returns boolean
language sql
as $$
  with d as (delete from public.hnd_exams where id = p_exam returning 1) select exists (select 1 from d);
$$;

-- ------------------------------------------------------------------------------------------------ reading (students)

-- A paper's summary for lists (no questions).
create or replace function public.hnd_exam_summary(e public.hnd_exams)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', e.id, 'year', e.exam_year, 'session', e.exam_session, 'specialty', e.specialty, 'specialtyCodes', to_jsonb(e.specialty_codes),
    'subject', e.subject, 'subjectCode', e.subject_code, 'paperNumber', e.paper_number, 'paperType', e.paper_type, 'duration', e.duration,
    'durationMinutes', e.duration_minutes, 'totalMarks', e.total_marks, 'questionCount', e.question_count, 'language', e.language);
$$;

-- True when a verified paper matches the filters {specialty, subject, year, yearFrom, yearTo, session, paperNumber}.
-- `specialty` matches the printed specialty (any part of it, any capitals) or one of its codes.
create or replace function public.hnd_exam_matches(e public.hnd_exams, f jsonb)
returns boolean
language sql
immutable
as $$
  select e.review_status = 'verified'
    and (f->>'specialty' is null or e.specialty ilike '%' || (f->>'specialty') || '%' or upper(f->>'specialty') = any (e.specialty_codes))
    and (f->>'subject' is null or e.subject_key = lower(regexp_replace(f->>'subject', '[^A-Za-z0-9]+', ' ', 'g')))
    and (f->>'year' is null or e.exam_year = (f->>'year')::int)
    and (f->>'yearFrom' is null or e.exam_year >= (f->>'yearFrom')::int)
    and (f->>'yearTo' is null or e.exam_year <= (f->>'yearTo')::int)
    and (f->>'session' is null or e.exam_session ilike (f->>'session'))
    and (f->>'paperNumber' is null or e.paper_number = f->>'paperNumber');
$$;

-- What the filter screen can offer: {"specialties": [{"name", "codes", "papers"}], "subjects": [{"name", "papers"}], "years": [..], "sessions": [..]}
create or replace function public.hnd_facets()
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'specialties', coalesce((select jsonb_agg(jsonb_build_object('name', specialty, 'codes', codes, 'papers', n) order by specialty)
                               from (select specialty, to_jsonb(min(specialty_codes)) codes, count(*) n from public.hnd_exams
                                      where review_status = 'verified' and specialty is not null group by specialty) s), '[]'),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('name', subject, 'papers', n) order by subject)
                            from (select min(subject) subject, count(*) n from public.hnd_exams
                                   where review_status = 'verified' and subject is not null group by subject_key) s), '[]'),
    'years', coalesce((select jsonb_agg(y order by y desc) from (select distinct exam_year y from public.hnd_exams where review_status = 'verified' and exam_year is not null) s), '[]'),
    'sessions', coalesce((select jsonb_agg(s order by s) from (select distinct exam_session s from public.hnd_exams where review_status = 'verified' and exam_session is not null) s), '[]'));
$$;

-- Papers matching the filters, newest first, a page at a time. p_cursor is the "next" of the previous page (or null).
-- Returns {"items": [summary...], "next": {"y": int, "id": text} | null}
create or replace function public.hnd_search_exams(p_filters jsonb default '{}', p_limit integer default 20, p_cursor jsonb default null)
returns jsonb
language sql
stable
as $$
  with lim as (select least(greatest(coalesce(p_limit, 20), 1), 50) n),
  page as (
    select row_number() over (order by coalesce(e.exam_year, 0) desc, e.id desc) rn, coalesce(e.exam_year, 0) y, e.id, public.hnd_exam_summary(e) v
      from public.hnd_exams e
     where public.hnd_exam_matches(e, coalesce(p_filters, '{}'))
       and (p_cursor is null or (coalesce(e.exam_year, 0), e.id) < ((p_cursor->>'y')::int, p_cursor->>'id'))
     order by coalesce(e.exam_year, 0) desc, e.id desc
     limit (select n + 1 from lim)
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(v order by rn) from page where rn <= (select n from lim)), '[]'),
    'next', (select jsonb_build_object('y', y, 'id', id) from page where rn = (select n from lim)
              and exists (select 1 from page where rn > (select n from lim))));
$$;

-- One question as the app sees it, with where it came from.
create or replace function public.hnd_question_view(q public.hnd_questions, e public.hnd_exams)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', q.id, 'examId', q.exam_id, 'position', q.position, 'sectionId', q.section_id, 'number', q.question_number,
    'label', q.label, 'text', q.question_text, 'marks', q.marks, 'marksText', q.marks_text, 'type', q.question_type, 'options', q.options,
    'subquestions', q.subquestions, 'diagrams', q.diagrams, 'tables', q.tables, 'sourcePage', q.source_page,
    'exam', public.hnd_exam_summary(e));
$$;

-- Questions matching paper filters plus {examId, q (words)}, newest paper first then in paper order, a page at a time.
-- Returns {"items": [question view...], "next": {"y", "e", "p"} | null}
create or replace function public.hnd_search_questions(p_filters jsonb default '{}', p_limit integer default 20, p_cursor jsonb default null)
returns jsonb
language sql
stable
as $$
  with lim as (select least(greatest(coalesce(p_limit, 20), 1), 50) n),
  f as (select coalesce(p_filters, '{}') f),
  page as (
    select row_number() over (order by coalesce(e.exam_year, 0) desc, e.id desc, q.position) rn,
           coalesce(e.exam_year, 0) y, e.id e, q.position p, public.hnd_question_view(q, e) v
      from public.hnd_questions q join public.hnd_exams e on e.id = q.exam_id, f
     where public.hnd_exam_matches(e, f.f) and q.review_status = 'verified'
       and (f.f->>'examId' is null or e.id = f.f->>'examId')
       and (f.f->>'q' is null or q.search @@ plainto_tsquery('simple', f.f->>'q'))
       and (p_cursor is null
            or (coalesce(e.exam_year, 0), e.id) < ((p_cursor->>'y')::int, p_cursor->>'e')
            or (coalesce(e.exam_year, 0) = (p_cursor->>'y')::int and e.id = p_cursor->>'e' and q.position > (p_cursor->>'p')::int))
     order by coalesce(e.exam_year, 0) desc, e.id desc, q.position
     limit (select n + 1 from lim)
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(v order by rn) from page where rn <= (select n from lim)), '[]'),
    'next', (select jsonb_build_object('y', y, 'e', e, 'p', p) from page where rn = (select n from lim)
              and exists (select 1 from page where rn > (select n from lim))));
$$;

-- A whole verified paper: {"exam": {...all metadata, sections, instructions}, "questions": [...], "assets": [...]}, or null.
create or replace function public.hnd_get_exam(p_id text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'exam', to_jsonb(e) - 'subject_key' - 'review_notes' - 'approved_by',
    'questions', coalesce((select jsonb_agg(to_jsonb(q) - 'search' - 'search_text' order by q.position) from public.hnd_questions q where q.exam_id = e.id and q.review_status = 'verified'), '[]'),
    'assets', coalesce((select jsonb_agg(to_jsonb(a)) from public.hnd_assets a where a.exam_id = e.id), '[]'))
  from public.hnd_exams e where e.id = p_id and e.review_status = 'verified';
$$;

-- Verified questions by id, in the order asked, each with its paper and that paper's figures. Unknown ids are left out
-- (the caller compares counts to tell the student which ones are missing).
create or replace function public.hnd_get_questions(p_ids text[])
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'question', to_jsonb(q) - 'search' - 'search_text',
      'exam', to_jsonb(e) - 'subject_key' - 'review_notes' - 'approved_by',
      'assets', coalesce((select jsonb_agg(to_jsonb(a)) from public.hnd_assets a where a.exam_id = e.id and a.id in (select jsonb_array_elements(q.diagrams)->>'asset_id')), '[]'))
    order by array_position(p_ids, q.id)), '[]')
  from public.hnd_questions q join public.hnd_exams e on e.id = q.exam_id
  where q.id = any (p_ids[1:100]) and q.review_status = 'verified' and e.review_status = 'verified';
$$;

-- Remembers a generated PDF (same request id = same file, so it is made once).
create or replace function public.hnd_pdf_put(p_id text, p_user text, p_kind text, p_request jsonb, p_path text, p_pages integer)
returns void
language sql
as $$
  insert into public.hnd_pdf_requests (id, user_id, kind, request, storage_path, pages) values (p_id, p_user, p_kind, p_request, p_path, p_pages)
  on conflict (id) do nothing;
$$;

create or replace function public.hnd_pdf_get(p_id text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('path', storage_path, 'pages', pages) from public.hnd_pdf_requests where id = p_id;
$$;

-- Account deletion: forget which PDFs this student asked for (the PDFs hold only public bank content and stay cached).
create or replace function public.hnd_pdf_delete_user(p_user text)
returns integer
language sql
as $$
  with d as (delete from public.hnd_pdf_requests where user_id = p_user returning 1) select count(*)::int from d;
$$;

-- The private storage bucket for source PDFs, figures and generated PDFs (only exists on Supabase, not in tests).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    insert into storage.buckets (id, name, public) values ('hnd', 'hnd', false) on conflict (id) do nothing;
  end if;
end $$;

-- Locked: only our server (service role) may call these or read the tables.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'hnd\_%' loop
    execute format('revoke all on function %s from public', r.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', r.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', r.sig); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.hnd_documents, public.hnd_exams, public.hnd_questions, public.hnd_assets, public.hnd_pdf_requests from anon, authenticated;
  end if;
end $$;
