-- BoshPlus Exam Centre: "Report a problem" with a paper or a question.
--
-- Run this once in the Supabase SQL editor, after the earlier migrations. It can be run again safely. New table only.
--
-- A student can report an official past paper (missing pages, wrong details, should not be shared, will not open), a
-- typed past paper, or a question Ollie wrote (the answer looks wrong). The owner reads open reports on the app's
-- Moderation page and marks them done. A student sends one report per paper and reason (a second is a no-op), and at
-- most 20 a day. The note is the student's own words, kept short; nothing else about them is stored.
--
-- Only our own server (src/app/api/exams+api.ts, with the Supabase secret key) calls these functions; reading and resolving
-- reports is limited to the owner (ADMIN_USER_IDS) there.

create table if not exists public.paper_reports (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null check (length(user_id) between 1 and 128),
  source      text not null check (source in ('official', 'typed', 'ai')),
  -- The paper's id in its source; for a question, "<paper>#<question>".
  ref         text not null check (ref ~ '^[A-Za-z0-9._:#-]{1,200}$'),
  -- What the student saw, to read the report without looking the paper up.
  title       text not null default '' check (char_length(title) <= 200),
  reason      text not null check (reason in ('missing_pages', 'wrong_details', 'rights', 'broken_file', 'wrong_answer', 'unclear', 'other')),
  note        text not null default '' check (char_length(note) <= 500),
  status      text not null default 'open' check (status in ('open', 'resolved')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (user_id, source, ref, reason)
);
create index if not exists paper_reports_open_idx on public.paper_reports (status, created_at desc);

alter table public.paper_reports enable row level security;

create or replace function public.pr_report(p_user text, p_source text, p_ref text, p_reason text, p_note text, p_title text) returns jsonb language plpgsql as $$
begin
  if exists (select 1 from public.paper_reports where user_id = p_user and source = p_source and ref = p_ref and reason = p_reason) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  if (select count(*) from public.paper_reports where user_id = p_user and created_at > now() - interval '24 hours') >= 20 then
    return jsonb_build_object('error', 'slow_down');
  end if;
  begin
    insert into public.paper_reports (user_id, source, ref, reason, note, title)
    values (p_user, p_source, p_ref, p_reason, left(coalesce(p_note, ''), 500), left(coalesce(p_title, ''), 200));
  exception
    when check_violation or not_null_violation then
      return jsonb_build_object('error', 'bad_request');
    when unique_violation then
      return jsonb_build_object('ok', true, 'already', true);
  end;
  return jsonb_build_object('ok', true, 'already', false);
end;
$$;

-- Open reports for the owner, grouped by paper and reason (how many students said the same), newest first.
create or replace function public.pr_reports_open(p_limit integer) returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(row_to_json(r)::jsonb order by r."lastAt" desc), '[]'::jsonb)
    from (
      select min(id::text) as id, source, ref, max(title) as title, reason, count(*)::integer as students,
             max(created_at) as "lastAt",
             (array_agg(note order by created_at desc) filter (where note <> ''))[1:3] as notes
        from public.paper_reports
       where status = 'open'
       group by source, ref, reason
       order by max(created_at) desc
       limit greatest(1, least(coalesce(p_limit, 100), 300))
    ) r;
$$;

-- Marks every open report of one paper and reason as done.
create or replace function public.pr_resolve(p_source text, p_ref text, p_reason text) returns integer language plpgsql as $$
declare
  n integer;
begin
  update public.paper_reports set status = 'resolved', resolved_at = now()
   where source = p_source and ref = p_ref and reason = p_reason and status = 'open';
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.pr_delete_user(p_user text) returns integer language plpgsql as $$
declare
  n integer;
begin
  delete from public.paper_reports where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

do $$
declare
  fn record;
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.paper_reports from anon, authenticated;
    for fn in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname like 'pr\_%' loop
      execute format('revoke all on function %s from public, anon, authenticated', fn.sig);
    end loop;
  end if;
end;
$$;
