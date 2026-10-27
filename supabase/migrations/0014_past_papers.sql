-- BoshPlus past-paper library: real exam PDFs (GCE O Level, A Level, HND, BTS) that students browse, download and read offline.
--
-- Run this once in the Supabase SQL editor, after 0013 (it needs 0004 for Premium). It can be run again safely.
--
-- How it works:
--   * The PDFs live in the PRIVATE storage bucket `boshplus-papers` (created at the bottom). Nobody can read that bucket
--     directly: our server (/api/papers) checks the student's Clerk login and, for a Premium paper, their Premium
--     (public.entitlement_get), then hands out a signed link that works for a few minutes.
--   * Rows here are written only by the import tool (scripts/papers/import.mjs) with the secret key. An imported paper
--     starts as `needs_review`. It can only become `published` after someone has checked its level, subject, year AND
--     that we may share it (rights): the table refuses anything else (constraint `past_papers_publish_checked`).
--   * Students never touch these tables. Row level security is on, the anonymous and signed-in Supabase roles are
--     locked out, and restrictive policies keep them out even if a broad policy is added later by mistake.
--
-- Owner, after checking a paper (see docs/backend-setup.md, "Past-paper library"):
--     select public.paper_review('pp_...', 'publish', 'owner', '{"level": true, "subject": true, "year": true}', 'board', 'GCE Board permission letter, 2026');
--     select public.paper_review('pp_...', 'reject', 'owner', '{}', null, 'blurred scan');
--     select public.paper_withdraw('pp_...', 'Board asked us to remove it');

create table if not exists public.past_papers (
  id               text        primary key check (id ~ '^pp_[a-z0-9][a-z0-9_.-]{2,120}$'),
  academic_path    text        not null check (academic_path in ('GCE_OL', 'GCE_AL', 'HND', 'BTS')),
  -- The app's subject catalogue id (src/academic/subjects.ts), for example `ol-math`. GCE papers need one to be published.
  subject_id       text        check (subject_id is null or subject_id ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  subject_name     text        not null check (length(subject_name) between 2 and 120),
  -- The GCE Board subject code as printed on the paper (for example 0570), or an HND/BTS course code.
  subject_code     text        check (subject_code is null or subject_code ~ '^[A-Za-z0-9 ./-]{1,20}$'),
  -- Official HND / BTS specialty ids (src/academic/syllabus/specialties.json). Empty = for every student of the path.
  specialty_ids    text[]      not null default '{}',
  exam_year        integer     check (exam_year is null or exam_year between 1980 and 2100),
  exam_session     text        check (exam_session is null or length(exam_session) <= 40),
  paper_number     text        check (paper_number is null or paper_number ~ '^[A-Za-z0-9 ]{1,10}$'),
  kind             text        not null default 'question_paper'
                               check (kind in ('question_paper', 'marking_scheme', 'examiner_report', 'specimen')),
  language         text        not null default 'en' check (language in ('en', 'fr', 'bilingual')),
  title            text        not null check (length(title) between 3 and 200),
  description      text        check (description is null or length(description) <= 1000),
  page_count       integer     check (page_count is null or page_count between 1 and 2000),
  bytes            bigint      not null check (bytes between 1 and 104857600),
  -- sha256 identifies the file (the same file is never imported twice); md5 is what the phone can check after a download.
  sha256           text        not null unique check (sha256 ~ '^[a-f0-9]{64}$'),
  md5              text        not null check (md5 ~ '^[a-f0-9]{32}$'),
  storage_path     text        not null unique check (storage_path ~ '^papers/[a-z0-9][a-z0-9_.-]{2,200}\.pdf$'),
  access           text        not null default 'premium' check (access in ('free', 'premium')),
  status           text        not null default 'needs_review' check (status in ('needs_review', 'published', 'rejected', 'withdrawn')),
  -- What a person has checked against the paper itself. All three, plus known rights, before it can be published.
  level_checked    boolean     not null default false,
  subject_checked  boolean     not null default false,
  year_checked     boolean     not null default false,
  -- May we give this file to students? unknown = nobody has checked, so it can never be published.
  rights           text        not null default 'unknown' check (rights in ('unknown', 'own', 'board', 'licensed', 'public')),
  rights_note      text        check (rights_note is null or length(rights_note) <= 500),
  checked_by       text,
  checked_at       timestamptz,
  review_note      text        check (review_note is null or length(review_note) <= 1000),
  -- Where the file came from: a manifest import by hand, or the HND bank pipeline (services/hnd-bank) later on.
  source           text        not null default 'manual' check (source in ('manual', 'hnd_bank')),
  source_ref       text        check (source_ref is null or length(source_ref) <= 200),
  -- Goes up when the file is replaced; the app uses it to offer the newer copy.
  version          integer     not null default 1 check (version >= 1),
  search_text      text        not null default '',
  search           tsvector    generated always as (to_tsvector('simple', search_text)) stored,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  published_at     timestamptz,
  constraint past_papers_publish_checked check (
    status <> 'published'
    or (level_checked and subject_checked and year_checked and rights <> 'unknown' and exam_year is not null
        and (academic_path not in ('GCE_OL', 'GCE_AL') or subject_id is not null))
  )
);

-- Who downloaded which paper, when: for abuse checks only. Removed with the student's account.
create table if not exists public.past_paper_downloads (
  id         bigint      generated always as identity primary key,
  user_id    text        not null check (length(user_id) between 4 and 128),
  paper_id   text        not null references public.past_papers (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists past_papers_browse on public.past_papers (academic_path, status, (coalesce(exam_year, 0)) desc, id desc);
create index if not exists past_papers_subject on public.past_papers (academic_path, subject_id);
create index if not exists past_papers_specialty on public.past_papers using gin (specialty_ids);
create index if not exists past_papers_search on public.past_papers using gin (search);
create index if not exists past_paper_downloads_user on public.past_paper_downloads (user_id, created_at desc);

alter table public.past_papers enable row level security;
alter table public.past_paper_downloads enable row level security;

-- ------------------------------------------------------------------------------------------------ reading (students, via our server)

-- What the app is told about a paper. Never the storage path, the checker's name or the review notes.
create or replace function public.paper_summary(p public.past_papers)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object('id', p.id, 'academicPath', p.academic_path, 'subjectId', p.subject_id, 'subject', p.subject_name,
    'subjectCode', p.subject_code, 'specialtyIds', to_jsonb(p.specialty_ids), 'year', p.exam_year, 'session', p.exam_session,
    'paperNumber', p.paper_number, 'kind', p.kind, 'language', p.language, 'title', p.title, 'description', p.description,
    'pages', p.page_count, 'bytes', p.bytes, 'md5', p.md5, 'access', p.access, 'version', p.version, 'publishedAt', p.published_at);
$$;

-- True when a published paper of path `p_path` matches the filters
-- {subject, specialty, year, yearFrom, yearTo, session, paperNumber, kind, language, access, q}.
create or replace function public.paper_matches(p public.past_papers, p_path text, f jsonb)
returns boolean
language sql
immutable
as $$
  select p.status = 'published' and p.academic_path = p_path
    and (f->>'subject' is null or p.subject_id = f->>'subject')
    and (f->>'specialty' is null or cardinality(p.specialty_ids) = 0 or (f->>'specialty') = any (p.specialty_ids))
    and (f->>'year' is null or p.exam_year = (f->>'year')::int)
    and (f->>'yearFrom' is null or p.exam_year >= (f->>'yearFrom')::int)
    and (f->>'yearTo' is null or p.exam_year <= (f->>'yearTo')::int)
    and (f->>'session' is null or p.exam_session ilike (f->>'session'))
    and (f->>'paperNumber' is null or p.paper_number = f->>'paperNumber')
    and (f->>'kind' is null or p.kind = f->>'kind')
    and (f->>'language' is null or p.language = f->>'language')
    and (f->>'access' is null or p.access = f->>'access')
    and (f->>'q' is null
         or p.search @@ plainto_tsquery('simple', f->>'q')
         or p.title ilike '%' || replace(replace(f->>'q', '%', ''), '_', '') || '%'
         or upper(coalesce(p.subject_code, '')) = upper(f->>'q'));
$$;

-- Published papers of one path, newest year first, a page at a time. p_cursor is the "next" of the previous page (or null).
-- Returns {"items": [summary...], "next": {"y": int, "id": text} | null}
create or replace function public.paper_search(p_path text, p_filters jsonb default '{}', p_limit integer default 20, p_cursor jsonb default null)
returns jsonb
language sql
stable
as $$
  with lim as (select least(greatest(coalesce(p_limit, 20), 1), 50) n),
  page as (
    select row_number() over (order by coalesce(p.exam_year, 0) desc, p.id desc) rn, coalesce(p.exam_year, 0) y, p.id, public.paper_summary(p) v
      from public.past_papers p
     where public.paper_matches(p, p_path, coalesce(p_filters, '{}'))
       and (p_cursor is null or (coalesce(p.exam_year, 0), p.id) < ((p_cursor->>'y')::int, p_cursor->>'id'))
     order by coalesce(p.exam_year, 0) desc, p.id desc
     limit (select n + 1 from lim)
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(v order by rn) from page where rn <= (select n from lim)), '[]'),
    'next', (select jsonb_build_object('y', y, 'id', id) from page where rn = (select n from lim)
              and exists (select 1 from page where rn > (select n from lim))));
$$;

-- What the filter chips can offer for one path: {"total", "subjects": [{"id", "name", "code", "papers"}], "years", "kinds", "languages"}
create or replace function public.paper_facets(p_path text)
returns jsonb
language sql
stable
as $$
  with p as (select * from public.past_papers where status = 'published' and academic_path = p_path)
  select jsonb_build_object(
    'total', (select count(*) from p),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('id', subject_id, 'name', name, 'code', code, 'papers', n) order by name)
                            from (select subject_id, min(subject_name) name, min(subject_code) code, count(*) n from p group by subject_id) s), '[]'),
    'years', coalesce((select jsonb_agg(y order by y desc) from (select distinct exam_year y from p where exam_year is not null) s), '[]'),
    'kinds', coalesce((select jsonb_agg(k order by k) from (select distinct kind k from p) s), '[]'),
    'languages', coalesce((select jsonb_agg(l order by l) from (select distinct language l from p) s), '[]'));
$$;

-- One published paper of that path, for our server only: {"paper": summary, "storagePath": text} or null.
create or replace function public.paper_get(p_path text, p_id text)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('paper', public.paper_summary(p), 'storagePath', p.storage_path)
    from public.past_papers p where p.id = p_id and p.academic_path = p_path and p.status = 'published';
$$;

-- For papers already on a phone: which are still published, and at which version. Unknown or withdrawn ids say "gone".
-- Returns [{"id", "status": "published" | "gone", "version", "md5", "access"}] in the order asked (at most 500 ids).
create or replace function public.paper_check(p_path text, p_ids text[])
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(
           case when p.id is null then jsonb_build_object('id', i.id, 'status', 'gone')
                else jsonb_build_object('id', i.id, 'status', 'published', 'version', p.version, 'md5', p.md5, 'access', p.access) end
           order by i.n), '[]')
    from unnest(p_ids[1:500]) with ordinality as i(id, n)
    left join public.past_papers p on p.id = i.id and p.academic_path = p_path and p.status = 'published';
$$;

-- Remembers that a student was given a download link.
create or replace function public.paper_log_download(p_user text, p_paper text)
returns void
language sql
as $$
  insert into public.past_paper_downloads (user_id, paper_id) values (p_user, p_paper);
$$;

-- Account deletion: forget which papers this student downloaded. Returns how many rows were removed.
create or replace function public.paper_delete_user(p_user text)
returns integer
language sql
as $$
  with d as (delete from public.past_paper_downloads where user_id = p_user returning 1) select count(*)::int from d;
$$;

-- ------------------------------------------------------------------------------------------------ writing (import tool and owner)

-- Adds or updates one paper from the import tool. The file must already be in the bucket at `storage_path`.
-- Never publishes: a new paper is `needs_review`; a paper whose FILE changed goes back to `needs_review` with its checks
-- cleared and its version raised (a corrected scan has to be looked at again); a metadata-only change keeps its review.
-- Returns {"id", "action": "inserted" | "updated" | "file_changed" | "unchanged", "version", "status"}; a changed file also
-- says which storage object it replaced ("replacedPath"), so the import tool can delete it.
create or replace function public.paper_upsert(p jsonb)
returns jsonb
language plpgsql
as $$
declare
  cur public.past_papers;
  pid text := p->>'id';
  specs text[] := array(select jsonb_array_elements_text(coalesce(p->'specialty_ids', '[]')));
  v_search text := concat_ws(' ', p->>'title', p->>'subject_name', p->>'subject_code', p->>'exam_year', p->>'exam_session',
                           case when p->>'paper_number' is not null then 'paper ' || (p->>'paper_number') end,
                           replace(coalesce(p->>'kind', ''), '_', ' '), p->>'description');
  same_file public.past_papers;
  lvl boolean;
  subj boolean;
  yr boolean;
begin
  if coalesce(p->>'status', 'needs_review') <> 'needs_review' then
    raise exception 'the import tool cannot publish: use paper_review after checking the paper';
  end if;
  select * into same_file from public.past_papers where sha256 = p->>'sha256' and id <> pid;
  if found then
    raise exception 'this file is already in the library as %', same_file.id;
  end if;

  select * into cur from public.past_papers where id = pid for update;
  if not found then
    insert into public.past_papers (id, academic_path, subject_id, subject_name, subject_code, specialty_ids, exam_year, exam_session,
      paper_number, kind, language, title, description, page_count, bytes, sha256, md5, storage_path, access, source, source_ref, search_text)
    values (pid, p->>'academic_path', p->>'subject_id', p->>'subject_name', p->>'subject_code', specs, (p->>'exam_year')::int,
      p->>'exam_session', p->>'paper_number', coalesce(p->>'kind', 'question_paper'), coalesce(p->>'language', 'en'), p->>'title',
      p->>'description', (p->>'page_count')::int, (p->>'bytes')::bigint, p->>'sha256', p->>'md5', p->>'storage_path',
      coalesce(p->>'access', 'premium'), coalesce(p->>'source', 'manual'), p->>'source_ref', v_search);
    return jsonb_build_object('id', pid, 'action', 'inserted', 'version', 1, 'status', 'needs_review');
  end if;

  if cur.sha256 <> p->>'sha256' then
    update public.past_papers set academic_path = p->>'academic_path', subject_id = p->>'subject_id', subject_name = p->>'subject_name',
      subject_code = p->>'subject_code', specialty_ids = specs, exam_year = (p->>'exam_year')::int, exam_session = p->>'exam_session',
      paper_number = p->>'paper_number', kind = coalesce(p->>'kind', 'question_paper'), language = coalesce(p->>'language', 'en'),
      title = p->>'title', description = p->>'description', page_count = (p->>'page_count')::int, bytes = (p->>'bytes')::bigint,
      sha256 = p->>'sha256', md5 = p->>'md5', storage_path = p->>'storage_path', access = coalesce(p->>'access', 'premium'),
      source = coalesce(p->>'source', 'manual'), source_ref = p->>'source_ref', search_text = v_search,
      status = 'needs_review', level_checked = false, subject_checked = false, year_checked = false, checked_by = null, checked_at = null,
      version = cur.version + 1, updated_at = now(), published_at = null
    where id = pid;
    return jsonb_build_object('id', pid, 'action', 'file_changed', 'version', cur.version + 1, 'status', 'needs_review',
                              'replacedPath', case when cur.storage_path <> p->>'storage_path' then cur.storage_path end);
  end if;

  if cur.academic_path is distinct from p->>'academic_path' or cur.subject_id is distinct from p->>'subject_id'
     or cur.subject_name is distinct from p->>'subject_name' or cur.subject_code is distinct from p->>'subject_code'
     or cur.specialty_ids is distinct from specs or cur.exam_year is distinct from (p->>'exam_year')::int
     or cur.exam_session is distinct from p->>'exam_session' or cur.paper_number is distinct from p->>'paper_number'
     or cur.kind is distinct from coalesce(p->>'kind', 'question_paper') or cur.language is distinct from coalesce(p->>'language', 'en')
     or cur.title is distinct from p->>'title' or cur.description is distinct from p->>'description'
     or cur.page_count is distinct from (p->>'page_count')::int or cur.access is distinct from coalesce(p->>'access', 'premium') then
    -- What was checked still holds only where it did not change; a published paper that lost a check goes back for review.
    lvl := cur.level_checked and cur.academic_path = p->>'academic_path';
    subj := cur.subject_checked and cur.subject_id is not distinct from p->>'subject_id' and cur.subject_name = p->>'subject_name';
    yr := cur.year_checked and cur.exam_year is not distinct from (p->>'exam_year')::int;
    update public.past_papers set academic_path = p->>'academic_path', subject_id = p->>'subject_id', subject_name = p->>'subject_name',
      subject_code = p->>'subject_code', specialty_ids = specs, exam_year = (p->>'exam_year')::int, exam_session = p->>'exam_session',
      paper_number = p->>'paper_number', kind = coalesce(p->>'kind', 'question_paper'), language = coalesce(p->>'language', 'en'),
      title = p->>'title', description = p->>'description', page_count = (p->>'page_count')::int, access = coalesce(p->>'access', 'premium'),
      source_ref = p->>'source_ref', search_text = v_search, updated_at = now(),
      level_checked = lvl, subject_checked = subj, year_checked = yr,
      status = case when cur.status = 'published' and not (lvl and subj and yr) then 'needs_review' else cur.status end,
      published_at = case when cur.status = 'published' and not (lvl and subj and yr) then null else cur.published_at end
    where id = pid;
    return (select jsonb_build_object('id', id, 'action', 'updated', 'version', version, 'status', status) from public.past_papers where id = pid);
  end if;

  return jsonb_build_object('id', pid, 'action', 'unchanged', 'version', cur.version, 'status', cur.status);
end;
$$;

-- What the import tool needs to know before uploading: which of these ids exist, with which file. At most 500 ids.
-- Returns [{"id", "sha256", "storagePath", "status"}] for the ids that exist.
create or replace function public.paper_import_state(p_ids text[])
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'sha256', sha256, 'storagePath', storage_path, 'status', status) order by id), '[]')
    from public.past_papers where id = any (p_ids[1:500]);
$$;

-- The owner's decision on one paper, after looking at it.
--   p_decision 'publish': p_checks must say {"level": true, "subject": true, "year": true} and p_rights must be known
--                         ('own', 'board', 'licensed' or 'public'); otherwise the table's constraint refuses it.
--   p_decision 'reject':  takes it out of the library (or keeps it out).
create or replace function public.paper_review(p_id text, p_decision text, p_by text, p_checks jsonb default '{}', p_rights text default null, p_note text default null)
returns jsonb
language plpgsql
as $$
declare
  r public.past_papers;
begin
  if p_decision not in ('publish', 'reject') then
    raise exception 'decision must be publish or reject';
  end if;
  if coalesce(trim(p_by), '') = '' then
    raise exception 'say who checked the paper (p_by)';
  end if;
  update public.past_papers set
    level_checked = coalesce((p_checks->>'level')::boolean, level_checked),
    subject_checked = coalesce((p_checks->>'subject')::boolean, subject_checked),
    year_checked = coalesce((p_checks->>'year')::boolean, year_checked),
    rights = coalesce(p_rights, rights),
    rights_note = case when p_decision = 'publish' then coalesce(p_note, rights_note) else rights_note end,
    review_note = p_note,
    checked_by = p_by,
    checked_at = now(),
    status = case when p_decision = 'publish' then 'published' else 'rejected' end,
    published_at = case when p_decision = 'publish' then coalesce(published_at, now()) else null end,
    updated_at = now()
  where id = p_id
  returning * into r;
  if not found then
    raise exception 'no paper %', p_id;
  end if;
  return jsonb_build_object('id', r.id, 'status', r.status, 'version', r.version);
end;
$$;

-- Takes a published paper out of the library (phones that have it are told it is gone the next time they check).
create or replace function public.paper_withdraw(p_id text, p_note text default null)
returns boolean
language sql
as $$
  with u as (update public.past_papers set status = 'withdrawn', review_note = coalesce(p_note, review_note), published_at = null, updated_at = now()
              where id = p_id and status <> 'withdrawn' returning 1)
  select exists (select 1 from u);
$$;

-- The review list: papers waiting for a decision, oldest first, with what still has to be checked.
create or replace function public.paper_review_queue(p_limit integer default 50)
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'path', academic_path, 'subject', subject_name, 'year', exam_year,
           'title', title, 'storagePath', storage_path, 'source', source, 'sourceRef', source_ref, 'version', version,
           'missing', array_remove(array[case when not level_checked then 'level' end, case when not subject_checked then 'subject' end,
                                         case when not year_checked then 'year' end, case when rights = 'unknown' then 'rights' end], null))
         order by created_at), '[]')
    from (select * from public.past_papers where status = 'needs_review' order by created_at limit least(greatest(coalesce(p_limit, 50), 1), 500)) s;
$$;

-- ------------------------------------------------------------------------------------------------ the private bucket

-- Only exists on Supabase (not in plain Postgres tests): the bucket, PDF only, 100 MB per file, never public.
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('boshplus-papers', 'boshplus-papers', false, 104857600, array['application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- Restrictive policies: the anonymous and signed-in Supabase roles can never read, list, upload, change or delete anything in
-- `boshplus-papers`, whatever other (permissive) storage policies exist now or later. Our server uses the service role,
-- which bypasses row level security, to sign links and upload.
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'objects')
     and exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'drop policy if exists "boshplus-papers: no direct access" on storage.objects';
    execute $p$create policy "boshplus-papers: no direct access" on storage.objects as restrictive for all to anon, authenticated
              using (bucket_id <> 'boshplus-papers') with check (bucket_id <> 'boshplus-papers')$p$;
  end if;
end $$;

-- The same for the tables, and the functions are for our server only.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'paper\_%' loop
    execute format('revoke all on function %s from public', r.sig);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', r.sig); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', r.sig); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') and exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.past_papers, public.past_paper_downloads from anon, authenticated;
    execute 'drop policy if exists "past_papers: no direct access" on public.past_papers';
    execute 'create policy "past_papers: no direct access" on public.past_papers as restrictive for all to anon, authenticated using (false) with check (false)';
    execute 'drop policy if exists "past_paper_downloads: no direct access" on public.past_paper_downloads';
    execute 'create policy "past_paper_downloads: no direct access" on public.past_paper_downloads as restrictive for all to anon, authenticated using (false) with check (false)';
  end if;
end $$;
