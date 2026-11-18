-- 0028: two more kinds of source in the knowledge store (0027).
--
--   openstax  pages of OpenStax textbooks that are CC BY 4.0 (checked book by book: most OpenStax books are now
--             non-commercial and are never stored)
--   owner     documents the owner uploads in the Lesson Studio (course notes, Ministry syllabuses, law texts) with the
--             permission they chose; they have no public address, so `url` and `licence_url` may be empty for them
--
-- Also: the owner's list of uploaded documents, and deleting one (only owner documents can be deleted this way).
-- Safe to run twice.

alter table public.kb_documents drop constraint if exists kb_documents_source_check;
alter table public.kb_documents add constraint kb_documents_source_check check (source in ('wikipedia', 'wikibooks', 'boshplus', 'openstax', 'owner'));

alter table public.kb_documents alter column url drop not null;
alter table public.kb_documents drop constraint if exists kb_documents_url_check;
alter table public.kb_documents add constraint kb_documents_url_check check (
  -- `is not null` matters: a check on a null value is unknown, and Postgres lets unknown through.
  (url is null and source = 'owner') or (url is not null and url ~ '^https://' and char_length(url) <= 600)
);

alter table public.kb_documents alter column licence_url drop not null;
alter table public.kb_documents drop constraint if exists kb_documents_licence_url_check;
alter table public.kb_documents add constraint kb_documents_licence_url_check check (
  (licence_url is null and source = 'owner') or (licence_url is not null and licence_url ~ '^https://' and char_length(licence_url) <= 300)
);

-- The owner's uploaded documents, newest first, without their text.
create or replace function public.kb_owner_documents() returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'title', d.title, 'lang', d.lang, 'subjects', to_jsonb(d.subjects), 'licence', d.licence,
    'attribution', d.attribution, 'passages', (select count(*) from public.kb_chunks c where c.document_id = d.id),
    'version', d.version, 'updatedAt', (extract(epoch from d.updated_at) * 1000)::bigint
  ) order by d.updated_at desc), '[]'::jsonb)
  from public.kb_documents d where d.source = 'owner';
$$;

-- Deletes one uploaded document and its passages. Articles from the open sources are never deleted this way.
create or replace function public.kb_owner_document_delete(p_id bigint) returns boolean language plpgsql as $$
begin
  delete from public.kb_documents where id = p_id and source = 'owner';
  return found;
end;
$$;

-- Server only (the secret key), like every kb_ function.
revoke all on function public.kb_owner_documents() from public;
revoke all on function public.kb_owner_document_delete(bigint) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.kb_owner_documents() from anon, authenticated;
    revoke all on function public.kb_owner_document_delete(bigint) from anon, authenticated;
  end if;
end;
$$;
