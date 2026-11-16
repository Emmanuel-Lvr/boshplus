-- 0027: the BoshPlus knowledge store. A syllabus-sized copy of openly licensed knowledge (Wikipedia text, Wikidata facts,
-- Wikimedia Commons pictures), downloaded once by scripts/knowledge and searched here, so Ollie, lessons and search read it
-- from our own database instead of asking an outside service every time.
--
--   kb_documents        one article per source and language, with its licence, attribution and revision (content versioning:
--                       a changed article keeps its row, gets version + 1 and a new hash; an unchanged one is not rewritten).
--   kb_chunks           the article cut into passages, each with a full-text index in its own language (English or French).
--   kb_media            openly licensed pictures (our own copy in Storage), each with its licence, author and attribution.
--   kb_document_media   which pictures illustrate which article.
--   kb_facts            Wikidata facts (CC0) for an article's subject, in English and French.
--   kb_diagrams         diagrams BoshPlus drew itself (SVG), kept by the hash of their description so one is never drawn twice.
--   kb_lessons          lessons the lesson engine wrote, every version kept, with their sources and quality report, waiting
--                       for the owner's review.
--
-- Everything here is PUBLIC knowledge: nothing about a student is stored. All tables are server-only (the app never reads them
-- directly; the server's secret key does). Safe to run more than once.

create or replace function public.kb_cfg(p_lang text) returns regconfig language sql immutable as $$
  select case when p_lang = 'fr' then 'french'::regconfig else 'english'::regconfig end;
$$;

create table if not exists public.kb_documents (
  id            bigserial primary key,
  source        text not null check (source in ('wikipedia', 'wikibooks', 'boshplus')),
  lang          text not null check (lang in ('en', 'fr')),
  external_id   text not null check (char_length(external_id) between 1 and 120),
  title         text not null check (char_length(title) between 1 and 300),
  url           text not null check (url ~ '^https://' and char_length(url) <= 600),
  revision      text check (revision is null or char_length(revision) <= 40),
  licence       text not null check (char_length(licence) between 1 and 60),
  licence_url   text not null check (licence_url ~ '^https://' and char_length(licence_url) <= 300),
  attribution   text not null check (char_length(attribution) between 1 and 600),
  qid           text check (qid is null or qid ~ '^Q[0-9]{1,12}$'),
  subjects      text[] not null default '{}',
  topics        text[] not null default '{}',
  summary       text not null default '' check (char_length(summary) <= 4000),
  content_hash  text not null check (char_length(content_hash) between 8 and 128),
  version       integer not null default 1 check (version >= 1),
  fetched_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (source, lang, external_id)
);
create index if not exists kb_documents_subjects_idx on public.kb_documents using gin (subjects);
create index if not exists kb_documents_qid_idx on public.kb_documents (qid);
create index if not exists kb_documents_title_idx on public.kb_documents (lang, lower(title));

create table if not exists public.kb_chunks (
  id           bigserial primary key,
  document_id  bigint not null references public.kb_documents (id) on delete cascade,
  seq          integer not null check (seq >= 0),
  lang         text not null check (lang in ('en', 'fr')),
  heading      text not null default '' check (char_length(heading) <= 300),
  body         text not null check (char_length(body) between 1 and 4000),
  search       tsvector generated always as (
                 setweight(to_tsvector(public.kb_cfg(lang), heading), 'A') || setweight(to_tsvector(public.kb_cfg(lang), body), 'B')
               ) stored,
  unique (document_id, seq)
);
create index if not exists kb_chunks_search_idx on public.kb_chunks using gin (search);

create table if not exists public.kb_media (
  id              bigserial primary key,
  file_title      text not null unique check (char_length(file_title) between 1 and 300),
  sha1            text not null unique check (sha1 ~ '^[0-9a-f]{40}$'),
  storage_path    text not null check (char_length(storage_path) between 1 and 300),
  source_url      text not null check (source_url ~ '^https://' and char_length(source_url) <= 600),
  mime            text not null check (mime in ('image/png', 'image/jpeg', 'image/svg+xml', 'image/webp', 'image/gif')),
  width           integer not null check (width between 1 and 10000),
  height          integer not null check (height between 1 and 10000),
  licence         text not null check (char_length(licence) between 1 and 60),
  licence_url     text check (licence_url is null or (licence_url ~ '^https?://' and char_length(licence_url) <= 300)),
  artist          text not null default '' check (char_length(artist) <= 300),
  attribution     text not null check (char_length(attribution) between 1 and 600),
  description_en  text not null default '' check (char_length(description_en) <= 1000),
  description_fr  text not null default '' check (char_length(description_fr) <= 1000),
  subjects        text[] not null default '{}',
  search          tsvector generated always as (
                    setweight(to_tsvector('english'::regconfig, replace(file_title, '_', ' ')), 'A')
                    || setweight(to_tsvector('english'::regconfig, description_en), 'B')
                    || setweight(to_tsvector('french'::regconfig, description_fr), 'B')
                  ) stored,
  fetched_at      timestamptz not null default now()
);
create index if not exists kb_media_search_idx on public.kb_media using gin (search);

create table if not exists public.kb_document_media (
  document_id  bigint not null references public.kb_documents (id) on delete cascade,
  media_id     bigint not null references public.kb_media (id) on delete cascade,
  lead         boolean not null default false,
  primary key (document_id, media_id)
);

create table if not exists public.kb_facts (
  qid             text primary key check (qid ~ '^Q[0-9]{1,12}$'),
  label_en        text not null default '' check (char_length(label_en) <= 300),
  label_fr        text not null default '' check (char_length(label_fr) <= 300),
  description_en  text not null default '' check (char_length(description_en) <= 600),
  description_fr  text not null default '' check (char_length(description_fr) <= 600),
  claims          jsonb not null default '[]'::jsonb check (jsonb_typeof(claims) = 'array' and pg_column_size(claims) <= 32768),
  revision        text check (revision is null or char_length(revision) <= 40),
  fetched_at      timestamptz not null default now()
);

create table if not exists public.kb_diagrams (
  id          bigserial primary key,
  spec_hash   text not null unique check (char_length(spec_hash) between 8 and 128),
  kind        text not null check (char_length(kind) between 1 and 40),
  title       text not null check (char_length(title) between 1 and 200),
  lang        text not null check (lang in ('en', 'fr')),
  subjects    text[] not null default '{}',
  spec        jsonb not null check (pg_column_size(spec) <= 65536),
  svg         text not null check (char_length(svg) between 20 and 200000),
  created_at  timestamptz not null default now()
);

create table if not exists public.kb_lessons (
  id            bigserial primary key,
  subject_id    text not null check (char_length(subject_id) between 1 and 80),
  topic         text not null check (char_length(topic) between 1 and 200),
  level         text not null check (char_length(level) between 1 and 40),
  lang          text not null check (lang in ('en', 'fr')),
  version       integer not null check (version >= 1),
  status        text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  content       jsonb not null check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 262144),
  sources       jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  quality       jsonb not null default '{}'::jsonb check (jsonb_typeof(quality) = 'object'),
  content_hash  text not null unique check (char_length(content_hash) between 8 and 128),
  created_by    text not null default '' check (char_length(created_by) <= 128),
  reviewed_by   text check (reviewed_by is null or char_length(reviewed_by) <= 128),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  unique (subject_id, lang, topic, version)
);

alter table public.kb_documents enable row level security;
alter table public.kb_chunks enable row level security;
alter table public.kb_media enable row level security;
alter table public.kb_document_media enable row level security;
alter table public.kb_facts enable row level security;
alter table public.kb_diagrams enable row level security;
alter table public.kb_lessons enable row level security;

-- Stores one article and its passages. p_doc carries the article's fields; p_chunks is [{heading, body}, ...] in order.
-- Unchanged (same hash): nothing is rewritten. Changed: the passages are replaced and the version goes up by one.
-- Returns {id, version, changed}.
create or replace function public.kb_upsert_document(p_doc jsonb, p_chunks jsonb) returns jsonb language plpgsql as $$
declare
  v_id bigint;
  v_hash text;
  v_version integer;
  v_lang text := p_doc ->> 'lang';
  v_chunk jsonb;
  v_seq integer := 0;
begin
  if jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) = 0 or jsonb_array_length(p_chunks) > 200 then
    raise exception 'kb_upsert_document: 1 to 200 passages are required';
  end if;
  select id, content_hash, version into v_id, v_hash, v_version from public.kb_documents
   where source = p_doc ->> 'source' and lang = v_lang and external_id = p_doc ->> 'external_id';
  if v_id is not null and v_hash = p_doc ->> 'content_hash' then
    -- Same text: only the classification may have grown (the article was found again for another subject or topic).
    update public.kb_documents set
      subjects = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(subjects || coalesce(array(select jsonb_array_elements_text(p_doc -> 'subjects')), '{}')) s),
      topics = (select coalesce(array_agg(distinct t order by t), '{}') from unnest(topics || coalesce(array(select jsonb_array_elements_text(p_doc -> 'topics')), '{}')) t)
    where id = v_id;
    return jsonb_build_object('id', v_id, 'version', v_version, 'changed', false);
  end if;
  insert into public.kb_documents as d (source, lang, external_id, title, url, revision, licence, licence_url, attribution, qid, subjects, topics, summary, content_hash, fetched_at)
  values (
    p_doc ->> 'source', v_lang, p_doc ->> 'external_id', p_doc ->> 'title', p_doc ->> 'url', p_doc ->> 'revision',
    p_doc ->> 'licence', p_doc ->> 'licence_url', p_doc ->> 'attribution', nullif(p_doc ->> 'qid', ''),
    coalesce(array(select jsonb_array_elements_text(p_doc -> 'subjects')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p_doc -> 'topics')), '{}'),
    left(coalesce(p_doc ->> 'summary', ''), 4000), p_doc ->> 'content_hash',
    coalesce((p_doc ->> 'fetched_at')::timestamptz, now())
  )
  on conflict (source, lang, external_id) do update set
    title = excluded.title, url = excluded.url, revision = excluded.revision, licence = excluded.licence,
    licence_url = excluded.licence_url, attribution = excluded.attribution, qid = excluded.qid,
    subjects = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(d.subjects || excluded.subjects) s),
    topics = (select coalesce(array_agg(distinct t order by t), '{}') from unnest(d.topics || excluded.topics) t),
    summary = excluded.summary, content_hash = excluded.content_hash, version = d.version + 1,
    fetched_at = excluded.fetched_at, updated_at = now()
  returning id, version into v_id, v_version;
  delete from public.kb_chunks where document_id = v_id;
  for v_chunk in select * from jsonb_array_elements(p_chunks) loop
    insert into public.kb_chunks (document_id, seq, lang, heading, body)
    values (v_id, v_seq, v_lang, left(coalesce(v_chunk ->> 'heading', ''), 300), left(v_chunk ->> 'body', 4000));
    v_seq := v_seq + 1;
  end loop;
  return jsonb_build_object('id', v_id, 'version', v_version, 'changed', true);
end;
$$;

-- Stores one picture (by its Commons file title) and links it to an article. Returns the picture's id.
create or replace function public.kb_upsert_media(p_media jsonb, p_document_id bigint, p_lead boolean) returns bigint language plpgsql as $$
declare
  v_id bigint;
begin
  insert into public.kb_media as m (file_title, sha1, storage_path, source_url, mime, width, height, licence, licence_url, artist, attribution, description_en, description_fr, subjects)
  values (
    p_media ->> 'file_title', p_media ->> 'sha1', p_media ->> 'storage_path', p_media ->> 'source_url', p_media ->> 'mime',
    (p_media ->> 'width')::int, (p_media ->> 'height')::int, p_media ->> 'licence', nullif(p_media ->> 'licence_url', ''),
    left(coalesce(p_media ->> 'artist', ''), 300), p_media ->> 'attribution',
    left(coalesce(p_media ->> 'description_en', ''), 1000), left(coalesce(p_media ->> 'description_fr', ''), 1000),
    coalesce(array(select jsonb_array_elements_text(p_media -> 'subjects')), '{}')
  )
  on conflict (file_title) do update set
    sha1 = excluded.sha1, storage_path = excluded.storage_path, source_url = excluded.source_url, mime = excluded.mime,
    width = excluded.width, height = excluded.height, licence = excluded.licence, licence_url = excluded.licence_url,
    artist = excluded.artist, attribution = excluded.attribution,
    description_en = case when excluded.description_en <> '' then excluded.description_en else m.description_en end,
    description_fr = case when excluded.description_fr <> '' then excluded.description_fr else m.description_fr end,
    subjects = (select coalesce(array_agg(distinct s order by s), '{}') from unnest(m.subjects || excluded.subjects) s),
    fetched_at = now()
  returning id into v_id;
  if p_document_id is not null then
    insert into public.kb_document_media (document_id, media_id, lead) values (p_document_id, v_id, coalesce(p_lead, false))
    on conflict (document_id, media_id) do update set lead = excluded.lead or public.kb_document_media.lead;
  end if;
  return v_id;
end;
$$;

create or replace function public.kb_upsert_fact(p_fact jsonb) returns boolean language plpgsql as $$
begin
  insert into public.kb_facts (qid, label_en, label_fr, description_en, description_fr, claims, revision)
  values (
    p_fact ->> 'qid', left(coalesce(p_fact ->> 'label_en', ''), 300), left(coalesce(p_fact ->> 'label_fr', ''), 300),
    left(coalesce(p_fact ->> 'description_en', ''), 600), left(coalesce(p_fact ->> 'description_fr', ''), 600),
    coalesce(p_fact -> 'claims', '[]'::jsonb), p_fact ->> 'revision'
  )
  on conflict (qid) do update set label_en = excluded.label_en, label_fr = excluded.label_fr, description_en = excluded.description_en,
    description_fr = excluded.description_fr, claims = excluded.claims, revision = excluded.revision, fetched_at = now();
  return true;
end;
$$;

-- The best passages for a question, in one language, optionally only from some subjects. Words are first all required
-- (websearch syntax: "quoted phrases", -excluded); when that finds nothing, any of them will do. At most two passages per
-- article, so one long article cannot fill every place. Each row carries what is needed to credit the source.
-- p_subjects is a JSON list of subject ids (or null), like every list the server sends.
create or replace function public.kb_search(p_query text, p_lang text, p_subjects jsonb default null, p_limit integer default 8)
returns jsonb language plpgsql stable as $$
declare
  v_subjects text[] := case when jsonb_typeof(p_subjects) = 'array' then array(select jsonb_array_elements_text(p_subjects)) else null end;
  v_cfg regconfig := public.kb_cfg(p_lang);
  v_q tsquery;
  v_rows jsonb;
  v_limit integer := least(greatest(coalesce(p_limit, 8), 1), 30);
begin
  if p_query is null or char_length(trim(p_query)) = 0 or char_length(p_query) > 500 then
    return '[]'::jsonb;
  end if;
  v_q := websearch_to_tsquery(v_cfg, p_query);
  if v_q is null or numnode(v_q) = 0 then
    return '[]'::jsonb;
  end if;
  for attempt in 1..2 loop
    if attempt = 2 then
      -- Nothing had every word: accept passages with any of them (ranked, so more matching words still win).
      select string_agg(quote_literal(lexeme), ' | ')::tsquery into v_q from unnest(tsvector_to_array(to_tsvector(v_cfg, p_query))) lexeme;
      exit when v_q is null;
    end if;
    select coalesce(jsonb_agg(r order by (r ->> 'rank')::float8 desc), '[]'::jsonb) into v_rows from (
      select jsonb_build_object(
        'chunkId', c.id, 'documentId', d.id, 'source', d.source, 'lang', d.lang, 'title', d.title, 'heading', c.heading,
        'body', c.body, 'url', d.url, 'revision', d.revision, 'licence', d.licence, 'licenceUrl', d.licence_url,
        'attribution', d.attribution, 'qid', d.qid, 'subjects', to_jsonb(d.subjects), 'version', d.version,
        'rank', ranked.rank
      ) as r
      from (
        select c.id, c.document_id,
               ts_rank_cd(c.search, v_q, 32) * case when c.seq = 0 then 1.25 else 1 end as rank,
               row_number() over (partition by c.document_id order by ts_rank_cd(c.search, v_q, 32) desc) as n
        from public.kb_chunks c
        join public.kb_documents d0 on d0.id = c.document_id
        where c.lang = p_lang and c.search @@ v_q
          and (v_subjects is null or cardinality(v_subjects) = 0 or d0.subjects && v_subjects)
      ) ranked
      join public.kb_chunks c on c.id = ranked.id
      join public.kb_documents d on d.id = ranked.document_id
      where ranked.n <= 2
      order by ranked.rank desc
      limit v_limit
    ) rows;
    exit when jsonb_array_length(v_rows) > 0;
  end loop;
  return v_rows;
end;
$$;

-- Pictures for some articles (their lead picture first), or found by words when no article is given.
-- p_document_ids is a JSON list of article ids (or null).
create or replace function public.kb_media_for(p_document_ids jsonb, p_query text, p_lang text, p_limit integer default 4)
returns jsonb language sql stable as $$
  with ids as (
    select case when jsonb_typeof(p_document_ids) = 'array'
                then array(select (e)::bigint from jsonb_array_elements_text(p_document_ids) e)
                else '{}'::bigint[] end as v
  ),
  by_doc as (
    select m.*, dm.lead, 0::real as rank
    from public.kb_document_media dm join public.kb_media m on m.id = dm.media_id, ids
    where dm.document_id = any (ids.v)
  ),
  by_words as (
    select m.*, false as lead, ts_rank_cd(m.search, q) as rank
    from public.kb_media m, ids, websearch_to_tsquery(public.kb_cfg(p_lang), coalesce(p_query, '')) q
    where cardinality(ids.v) = 0 and coalesce(p_query, '') <> '' and m.search @@ q
  ),
  picked as (
    select distinct on (id) * from (select * from by_doc union all select * from by_words) a order by id, lead desc
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'fileTitle', file_title, 'storagePath', storage_path, 'sourceUrl', source_url, 'mime', mime,
    'width', width, 'height', height, 'licence', licence, 'licenceUrl', licence_url, 'artist', artist,
    'attribution', attribution,
    'description', case when p_lang = 'fr' and description_fr <> '' then description_fr else description_en end
  ) order by lead desc, rank desc, id), '[]'::jsonb)
  from (select * from picked order by lead desc, rank desc, id limit least(greatest(coalesce(p_limit, 4), 1), 12)) p;
$$;

-- p_qids is a JSON list of Wikidata ids.
create or replace function public.kb_facts_for(p_qids jsonb) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(to_jsonb(f) - 'fetched_at'), '[]'::jsonb) from public.kb_facts f
  where jsonb_typeof(p_qids) = 'array' and f.qid in (select jsonb_array_elements_text(p_qids));
$$;

-- One stored article by its title (any case), with its opening passages and lead picture, or null. Lets the existing
-- Explore screens read an article from our own copy before asking Wikipedia.
create or replace function public.kb_document_by_title(p_title text, p_lang text) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', d.id, 'title', d.title, 'url', d.url, 'revision', d.revision, 'licence', d.licence, 'attribution', d.attribution,
    'summary', d.summary, 'qid', d.qid,
    'text', (select string_agg(c.body, E'\n\n' order by c.seq) from (select body, seq from public.kb_chunks where document_id = d.id order by seq limit 3) c),
    'image', (select m.storage_path from public.kb_document_media dm join public.kb_media m on m.id = dm.media_id where dm.document_id = d.id order by dm.lead desc, m.id limit 1)
  )
  from public.kb_documents d
  where d.lang = p_lang and lower(d.title) = lower(trim(p_title))
  order by d.version desc
  limit 1;
$$;

-- A drawn diagram by the hash of its description, or null.
create or replace function public.kb_diagram_get(p_hash text) returns jsonb language sql stable as $$
  select jsonb_build_object('id', id, 'kind', kind, 'title', title, 'lang', lang, 'spec', spec, 'svg', svg)
  from public.kb_diagrams where spec_hash = p_hash;
$$;

create or replace function public.kb_diagram_put(p_diagram jsonb) returns bigint language plpgsql as $$
declare
  v_id bigint;
begin
  insert into public.kb_diagrams (spec_hash, kind, title, lang, subjects, spec, svg)
  values (
    p_diagram ->> 'spec_hash', p_diagram ->> 'kind', left(p_diagram ->> 'title', 200), p_diagram ->> 'lang',
    coalesce(array(select jsonb_array_elements_text(p_diagram -> 'subjects')), '{}'), p_diagram -> 'spec', p_diagram ->> 'svg'
  )
  on conflict (spec_hash) do update set title = excluded.title
  returning id into v_id;
  return v_id;
end;
$$;

-- Keeps a lesson the engine wrote as the next version for its subject, language and topic. The same content twice is kept
-- once (by hash). Returns {id, version, duplicate}.
create or replace function public.kb_lesson_put(p_lesson jsonb) returns jsonb language plpgsql as $$
declare
  v_existing record;
  v_version integer;
  v_id bigint;
begin
  select id, version into v_existing from public.kb_lessons where content_hash = p_lesson ->> 'content_hash';
  if found then
    return jsonb_build_object('id', v_existing.id, 'version', v_existing.version, 'duplicate', true);
  end if;
  perform pg_advisory_xact_lock(hashtext('kb_lesson:' || (p_lesson ->> 'subject_id') || ':' || (p_lesson ->> 'lang') || ':' || lower(p_lesson ->> 'topic')));
  select coalesce(max(version), 0) + 1 into v_version from public.kb_lessons
   where subject_id = p_lesson ->> 'subject_id' and lang = p_lesson ->> 'lang' and lower(topic) = lower(p_lesson ->> 'topic');
  insert into public.kb_lessons (subject_id, topic, level, lang, version, content, sources, quality, content_hash, created_by)
  values (
    p_lesson ->> 'subject_id', p_lesson ->> 'topic', p_lesson ->> 'level', p_lesson ->> 'lang', v_version,
    p_lesson -> 'content', coalesce(p_lesson -> 'sources', '[]'::jsonb), coalesce(p_lesson -> 'quality', '{}'::jsonb),
    p_lesson ->> 'content_hash', left(coalesce(p_lesson ->> 'created_by', ''), 128)
  )
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'version', v_version, 'duplicate', false);
end;
$$;

-- The owner's review: a draft becomes approved or rejected.
create or replace function public.kb_lesson_review(p_id bigint, p_status text, p_by text) returns boolean language plpgsql as $$
begin
  if p_status not in ('approved', 'rejected') then
    return false;
  end if;
  update public.kb_lessons set status = p_status, reviewed_by = left(coalesce(p_by, ''), 128), reviewed_at = now() where id = p_id;
  return found;
end;
$$;

-- Lessons for the owner's review screen or the export script: newest first, optionally only one status.
create or replace function public.kb_lessons_list(p_status text default null, p_limit integer default 50) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'subjectId', subject_id, 'topic', topic, 'level', level, 'lang', lang, 'version', version, 'status', status,
    'content', content, 'sources', sources, 'quality', quality, 'createdAt', (extract(epoch from created_at) * 1000)::bigint
  ) order by created_at desc), '[]'::jsonb)
  from (select * from public.kb_lessons where p_status is null or status = p_status order by created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) l;
$$;

-- How big the store is (for the owner and for the storage budget on the free plan).
create or replace function public.kb_stats() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'documents', (select count(*) from public.kb_documents),
    'documentsByLang', coalesce((select jsonb_object_agg(lang, n) from (select lang, count(*) n from public.kb_documents group by lang) x), '{}'::jsonb),
    'chunks', (select count(*) from public.kb_chunks),
    'media', (select count(*) from public.kb_media),
    'facts', (select count(*) from public.kb_facts),
    'diagrams', (select count(*) from public.kb_diagrams),
    'lessons', (select count(*) from public.kb_lessons),
    'bytes', (select coalesce(sum(pg_total_relation_size(c.oid)), 0) from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relname like 'kb\_%' and c.relkind in ('r', 'm'))
  );
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.kb_upsert_document(jsonb, jsonb)', 'public.kb_upsert_media(jsonb, bigint, boolean)', 'public.kb_upsert_fact(jsonb)',
    'public.kb_search(text, text, jsonb, integer)', 'public.kb_media_for(jsonb, text, text, integer)', 'public.kb_facts_for(jsonb)',
    'public.kb_document_by_title(text, text)', 'public.kb_diagram_get(text)', 'public.kb_diagram_put(jsonb)', 'public.kb_lesson_put(jsonb)', 'public.kb_lesson_review(bigint, text, text)',
    'public.kb_lessons_list(text, integer)', 'public.kb_stats()'
  ] loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function %s from anon, authenticated', f);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.kb_documents, public.kb_chunks, public.kb_media, public.kb_document_media, public.kb_facts,
      public.kb_diagrams, public.kb_lessons from anon, authenticated;
  end if;
end;
$$;

-- Our own copies of the pictures, readable by anyone (they are openly licensed), written only with the secret key.
-- Only on Supabase (the local test database has no storage schema).
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('kb-media', 'kb-media', true, 2097152, array['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp', 'image/gif'])
    on conflict (id) do nothing;
  end if;
end;
$$;
