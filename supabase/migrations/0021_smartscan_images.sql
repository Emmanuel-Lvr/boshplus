-- BoshPlus SmartScan: the private bucket also takes the pictures SmartScan makes.
--
-- Run this once in the Supabase SQL editor, after 0020. It can be run again safely.
--
-- 0014 created `boshplus-papers` for PDFs only. SmartScan (0020) keeps a small picture of each page it read and the diagrams
-- it cropped under `smartscan/<doc>/` in the same bucket (PNG and JPEG), so the bucket now accepts those too. It stays
-- private: students only ever get short signed links from our server, and the restrictive policies of 0014 still lock the
-- anonymous and signed-in roles out of it.

-- Only exists on Supabase (not in plain Postgres tests).
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    update storage.buckets
       set allowed_mime_types = array(select distinct t from unnest(coalesce(allowed_mime_types, '{}') || array['application/pdf', 'image/png', 'image/jpeg']) t order by t),
           public = false
     where id = 'boshplus-papers';
  end if;
end $$;
