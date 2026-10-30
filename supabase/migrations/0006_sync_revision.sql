-- BoshPlus: sync the review schedule (spaced repetition) to the student's account.
--
-- Run this once in the Supabase SQL editor, after 0001_user_data.sql. It can be run again safely.
--
-- The review schedule (which cards are due, and when) is one more small JSON document per student, kept in the same
-- table as the others. This only teaches the table the new document name, `revision`. Until it is run, the app keeps
-- the schedule on the phone only and carries on normally: nothing else is affected.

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
                and pg_get_constraintdef(con.oid) like '%''revision''%') then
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
    check (key in ('profile', 'progress', 'mistakes', 'chats', 'settings', 'revision'));
end;
$$;

-- The document names this database accepts. Read-only: it is what the setup checker calls to see that this file was run.
-- Made only when missing, so running this file again never shortens the list a later migration (0010) wrote.
do $do$
begin
  if to_regprocedure('public.sync_doc_keys()') is null then
    create function public.sync_doc_keys()
    returns text[]
    language sql
    immutable
    as $$
      select array['profile', 'progress', 'mistakes', 'chats', 'settings', 'revision'];
    $$;
  end if;
end;
$do$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.sync_doc_keys() from public, anon, authenticated;
  end if;
end;
$$;
