-- BoshPlus "Rate the app": the private note a student sends after giving 1 to 3 stars.
--
-- Run this once in the Supabase SQL editor, after the earlier migrations. It can be run again safely. New table only.
--
-- Only the BoshPlus team reads these (nothing is posted anywhere). A student can send at most 5 a day. What is stored: the
-- account id, the stars (1 to 5), the topics they ticked, their own short note, and the platform (ios / android / web).
--
-- Only our own server (src/app/api/feedback+api.ts, with the Supabase secret key) calls these functions.

create table if not exists public.app_feedback (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null check (length(user_id) between 1 and 128),
  stars       smallint not null check (stars between 1 and 5),
  topics      text[] not null default '{}' check (cardinality(topics) <= 6),
  note        text not null default '' check (char_length(note) <= 1000),
  platform    text not null default '' check (platform in ('', 'ios', 'android', 'web')),
  created_at  timestamptz not null default now()
);
create index if not exists app_feedback_created_idx on public.app_feedback (created_at desc);

alter table public.app_feedback enable row level security;

create or replace function public.af_send(p_user text, p_stars integer, p_topics text[], p_note text, p_platform text) returns jsonb language plpgsql as $$
begin
  if (select count(*) from public.app_feedback where user_id = p_user and created_at > now() - interval '24 hours') >= 5 then
    return jsonb_build_object('error', 'slow_down');
  end if;
  begin
    insert into public.app_feedback (user_id, stars, topics, note, platform)
    values (p_user, p_stars, coalesce(p_topics, '{}'), left(coalesce(p_note, ''), 1000), coalesce(p_platform, ''));
  exception
    when check_violation or not_null_violation then
      return jsonb_build_object('error', 'bad_request');
  end;
  return jsonb_build_object('ok', true);
end;
$$;

-- Account deletion.
create or replace function public.af_delete_user(p_user text) returns integer language plpgsql as $$
declare n integer;
begin
  delete from public.app_feedback where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.af_send(text, integer, text[], text, text) from public;
revoke all on function public.af_delete_user(text) from public;

-- (Skipped where those roles do not exist, for example in tests.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table public.app_feedback from anon, authenticated;
    revoke all on function public.af_send(text, integer, text[], text, text) from anon, authenticated;
    revoke all on function public.af_delete_user(text) from anon, authenticated;
  end if;
end;
$$;
