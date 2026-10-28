-- BoshPlus: sync the study-time log (the heat map, calendar notes and weekly goal) to the student's account.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql (and 0006). It can be run again safely.
--
-- The study log is one more small JSON document per student, kept in the same table as the others. This only teaches the
-- table the new document name, `studylog`. Until it is run, the app keeps the study log on the phone only and carries on
-- normally: nothing else is affected.

do $$
declare
  c record;
begin
  if to_regclass('public.user_data') is null then
    raise exception 'Run 0001_user_data.sql first: this adds one more kind of document to the table it creates.';
  end if;

  -- Already accepted (this file, or a later one that knows more names, has been run): leave the list alone. Replacing it
  -- here would drop names a later migration added, and the rows students already saved under them would break the check.
  if exists (select 1 from pg_constraint con
               join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
              where con.conrelid = 'public.user_data'::regclass and con.contype = 'c' and att.attname = 'key'
                and pg_get_constraintdef(con.oid) like '%''studylog''%') then
    return;
  end if;

  -- Replace the old list of allowed document names (whatever the constraint on the `key` column happens to be called).
  for c in
    select con.conname
      from pg_constraint con
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
     where con.conrelid = 'public.user_data'::regclass
       and con.contype = 'c'
       and att.attname = 'key'
       and array_length(con.conkey, 1) = 1
  loop
    execute format('alter table public.user_data drop constraint %I', c.conname);
  end loop;

  alter table public.user_data
    add constraint user_data_key_check
    check (key in ('profile', 'progress', 'mistakes', 'chats', 'settings', 'revision', 'studylog'));
end;
$$;

-- The document names this database accepts. Read-only: the setup checker calls it to see that this file was run.
create or replace function public.sync_doc_keys()
returns text[]
language sql
immutable
as $$
  select array['profile', 'progress', 'mistakes', 'chats', 'settings', 'revision', 'studylog'];
$$;

-- Read-only: true once this file has been run (the setup checker calls it).
create or replace function public.sync_study_log_ready()
returns boolean
language sql
immutable
as $$
  select true;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.sync_doc_keys() from public, anon, authenticated;
    revoke all on function public.sync_study_log_ready() from public, anon, authenticated;
  end if;
end;
$$;
