-- BoshPlus cloud sync: one small JSON document per student per area of the app.
--
-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query), or with `supabase db push`.
--
-- Who may touch this data: only our own server (src/app/api/sync+api.ts), using the Supabase *secret* key. The server
-- first checks the student's Clerk session token and only ever passes that student's own id. The app itself never talks
-- to Supabase, and the anonymous / signed-in Supabase roles are locked out below.

create table if not exists public.user_data (
  -- The Clerk user id (for example user_2abc...). Not a Supabase auth user: accounts live in Clerk.
  user_id    text        not null check (length(user_id) between 4 and 128),
  -- Which part of the app the document belongs to.
  key        text        not null check (key in ('profile', 'progress', 'mistakes', 'chats', 'settings')),
  -- Goes up by one on every save. A save must name the version it was based on, so two phones cannot silently
  -- overwrite each other: the second one is told it is out of date and merges first.
  version    integer     not null default 1 check (version >= 1),
  data       jsonb       not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 400000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Row level security on with no policies: nobody but the service role gets in.
alter table public.user_data enable row level security;

-- Saves a document if (and only if) `p_base` is the version currently stored; 0 means "there is nothing stored yet".
--   saved:     {"ok": true,  "version": <new version>}
--   out of date: {"ok": false, "version": <current>, "data": <current document>, "updated_at": ...}
create or replace function public.sync_put(p_user text, p_key text, p_base integer, p_data jsonb)
returns jsonb
language plpgsql
as $$
declare
  v integer;
  cur record;
begin
  if p_base = 0 then
    insert into public.user_data (user_id, key, version, data)
    values (p_user, p_key, 1, p_data)
    on conflict (user_id, key) do nothing;
    if found then
      return jsonb_build_object('ok', true, 'version', 1);
    end if;
  else
    update public.user_data
       set data = p_data, version = version + 1, updated_at = now()
     where user_id = p_user and key = p_key and version = p_base
    returning version into v;
    if found then
      return jsonb_build_object('ok', true, 'version', v);
    end if;
  end if;

  select version, data, updated_at into cur from public.user_data where user_id = p_user and key = p_key;
  if not found then
    -- Asked to update a document that does not exist (for example it was deleted): start again from nothing.
    return jsonb_build_object('ok', false, 'version', 0, 'data', null, 'updated_at', null);
  end if;
  return jsonb_build_object('ok', false, 'version', cur.version, 'data', cur.data, 'updated_at', cur.updated_at);
end;
$$;

-- Every document of one student: {"progress": {"version": 3, "data": {...}, "updated_at": "..."}, ...}
create or replace function public.sync_get_all(p_user text)
returns jsonb
language sql
stable
as $$
  select coalesce(
    jsonb_object_agg(key, jsonb_build_object('version', version, 'data', data, 'updated_at', updated_at)),
    '{}'::jsonb
  )
  from public.user_data
  where user_id = p_user;
$$;

-- Forgets a student completely (account deletion). Returns how many documents were removed.
create or replace function public.sync_delete_user(p_user text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.user_data where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Forgets one document of one student (for example the chat backup, when the student turns it off). Returns how many were removed.
create or replace function public.sync_delete_doc(p_user text, p_key text)
returns integer
language plpgsql
as $$
declare
  n integer;
begin
  delete from public.user_data where user_id = p_user and key = p_key;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Lock the door for everyone except the service role. (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.user_data from anon, authenticated;
    revoke all on function public.sync_put(text, text, integer, jsonb) from public, anon, authenticated;
    revoke all on function public.sync_get_all(text) from public, anon, authenticated;
    revoke all on function public.sync_delete_user(text) from public, anon, authenticated;
    revoke all on function public.sync_delete_doc(text, text) from public, anon, authenticated;
  end if;
end;
$$;
