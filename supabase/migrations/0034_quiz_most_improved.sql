-- Quiz Battles: the "Most improved" award.
--
-- One new award at the end of a game, for the student who climbed the most places:
--   most_improved  in a game of three or more, the biggest climb from the lowest place held after any question to the final
--                  place, of two places or more. One student only: on a draw, the one who ended higher. Not for a student who
--                  left before the end.
-- It pays 10 coins, like every other award. Only `qr_finish` changes (the rest of it is as 0016 made it), so this file can be
-- run again at any time. Run it after the server that knows the award is live; an older server simply does not show it.

create or replace function public.qr_finish(p_room uuid) returns void language plpgsql as $$
declare
  r public.quiz_rooms;
  n_players integer;
  ach record;
  member record;
  limit_ms integer;
begin
  select * into r from public.quiz_rooms where id = p_room;
  limit_ms := r.time_per_question * 1000;
  update public.quiz_rooms
     set status = 'finished', phase_ends_at = null, updated_at = now(), expires_at = greatest(expires_at, now() + interval '2 hours')
   where id = p_room;

  insert into public.quiz_room_results (session_id, user_id, pid, rank, score, correct, wrong, unanswered, accuracy, avg_ms, longest_streak, team, left_early)
  select r.session_id, p.user_id, p.id, coalesce(p.rank, 1), p.score, p.correct_count, p.wrong_count, p.unanswered_count,
         case when asked.n > 0 then round(100.0 * p.correct_count / asked.n)::integer else 0 end,
         case when asked.n > 0 then (p.total_response_ms / asked.n)::integer else 0 end,
         p.longest_streak, case when r.mode = 'teams' then p.team end, p.status <> 'active'
    from public.quiz_room_players p
    join lateral (select count(*)::integer as n from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = p.user_id) asked on true
   where p.room_id = p_room and p.role in ('host', 'player') and asked.n > 0
  on conflict do nothing;

  select count(*)::integer into n_players from public.quiz_room_results where session_id = r.session_id;

  -- Awards.
  with base as (
    select res.user_id, res.correct, res.accuracy, res.longest_streak,
           (select coalesce(avg(an.response_ms), 0) from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id and an.correct) as avg_correct_ms,
           (select count(*) from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id) as asked
      from public.quiz_room_results res where res.session_id = r.session_id
  ),
  speedy as (select * from base where correct >= greatest(3, ceil(asked / 2.0)) and avg_correct_ms < limit_ms / 2.0),
  -- The lowest place each student was in after any question, against where they ended.
  climbed as (
    select res.user_id
      from public.quiz_room_results res
      join lateral (select max(an.rank_after) as lowest from public.quiz_room_answers an where an.session_id = r.session_id and an.user_id = res.user_id) w on true
     where res.session_id = r.session_id and n_players >= 3 and not res.left_early and w.lowest - res.rank >= 2
     order by w.lowest - res.rank desc, res.rank, res.score desc, res.pid
     limit 1
  ),
  awarded as (
    select b.user_id, array_remove(array[
             case when exists (select 1 from speedy s where s.user_id = b.user_id) and (select min(avg_correct_ms) from speedy) = (select avg_correct_ms from speedy s where s.user_id = b.user_id) then 'speed_demon' end,
             case when b.accuracy >= 80 and b.accuracy = (select max(accuracy) from base) then 'brain_master' end,
             case when b.longest_streak >= 5 and b.longest_streak = (select max(longest_streak) from base) then 'unstoppable' end,
             case when b.asked >= 5 and b.correct = b.asked then 'sharp_shooter' end,
             case when b.user_id = (select user_id from climbed) then 'most_improved' end
           ], null) as list
      from base b
  )
  update public.quiz_room_results res set awards = awarded.list from awarded where res.session_id = r.session_id and res.user_id = awarded.user_id;

  -- The winning team (none on a draw).
  if r.mode = 'teams' then
    update public.quiz_room_sessions set winner_team = (
      select case when sum(score) filter (where team = 'red') > coalesce(sum(score) filter (where team = 'blue'), 0) then 'red'
                  when sum(score) filter (where team = 'blue') > coalesce(sum(score) filter (where team = 'red'), 0) then 'blue' end
        from public.quiz_room_results where session_id = r.session_id)
     where id = r.session_id;
  end if;
  update public.quiz_room_sessions set status = 'finished', finished_at = now() where id = r.session_id;

  -- Rewards for the game.
  insert into public.quiz_room_rewards (user_id, session_id, kind, xp, coins, answered, correct, level)
  select res.user_id, r.session_id, 'game',
         10 + 2 * res.correct + case when n_players >= 2 then case res.rank when 1 then 15 when 2 then 10 when 3 then 5 else 0 end else 0 end,
         5 + case when n_players >= 2 then case res.rank when 1 then 25 when 2 then 15 when 3 then 10 else 0 end else 0 end + 10 * coalesce(array_length(res.awards, 1), 0),
         res.correct + res.wrong + res.unanswered, res.correct, r.level
    from public.quiz_room_results res where res.session_id = r.session_id
  on conflict do nothing;

  -- Achievements, each paid once ever.
  for member in select res.*, pl.country from public.quiz_room_results res left join public.quiz_room_players pl on pl.id = res.pid where res.session_id = r.session_id loop
    for ach in
      select k from (values
        ('champion', member.rank = 1 and n_players >= 2),
        ('hot_streak', member.longest_streak >= 10),
        ('global_learner', member.country is not null and exists (
           select 1 from public.quiz_room_results o join public.quiz_room_players op on op.id = o.pid
            where o.session_id = r.session_id and o.user_id <> member.user_id and op.country is not null and op.country <> member.country)),
        ('social_scholar', (select count(*) from public.quiz_room_results mine
                             where mine.user_id = member.user_id
                               and (select count(*) from public.quiz_room_results o where o.session_id = mine.session_id) >= 2) >= 5),
        ('quiz_warrior', (select count(*) from public.quiz_room_results mine where mine.user_id = member.user_id) >= 10)
      ) as t(k, earned)
      where earned
    loop
      insert into public.quiz_room_achievements (user_id, kind, session_id) values (member.user_id, ach.k, r.session_id) on conflict do nothing;
      if found then
        insert into public.quiz_room_rewards (user_id, session_id, kind, xp, coins, level) values (member.user_id, r.session_id, 'achievement:' || ach.k, 25, 50, r.level)
        on conflict do nothing;
      end if;
    end loop;
  end loop;

  perform public.qr_emit(p_room, 'room_finished', jsonb_build_object('sessionId', r.session_id));
end;
$$;

-- Lets the setup check see that this migration was run, without changing anything.
create or replace function public.quiz_most_improved_ready()
returns boolean
language sql
stable
as $$
  select true;
$$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.qr_finish(uuid) from public, anon, authenticated;
    revoke all on function public.quiz_most_improved_ready() from public, anon, authenticated;
  end if;
end;
$$;
