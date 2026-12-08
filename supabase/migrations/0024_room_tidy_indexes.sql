-- BoshPlus: indexes for the quiz rooms' housekeeping (0016_quiz_rooms.sql).
--
-- qr_tidy() runs whenever a student opens Explore, creates, joins, peeks at or quick-matches a room, and qr_explore and
-- qr_live_stats run every time the Study Rooms home refreshes. Without these indexes each of their statements reads the
-- whole table: every room ever played (closed rooms are kept for history and only grow), a day of room events and chat,
-- and a week of delivered notification hooks.
--
-- Rooms are indexed by `status`, not `active_at`: qr_state moves `active_at` on about one call a second per player, and
-- an index on it would turn each of those small updates into index writes too. Status changes a few times per question.
-- Closed rooms (the ones that pile up) are left out of the index, so it stays the size of the rooms in use.
--
-- Run this once in the Supabase SQL editor, after 0016_quiz_rooms.sql. It can be run again safely. Only indexes are
-- added: no table, row or function changes.

-- Rooms waiting, playing or just finished: qr_tidy's sweep, qr_explore's list and qr_live_stats' count.
create index if not exists quiz_rooms_open on public.quiz_rooms (status) where status <> 'closed';

-- Finished and closed rooms whose join code is due to be freed (qr_tidy).
create index if not exists quiz_rooms_code_expiry on public.quiz_rooms (expires_at) where code is not null;

-- Old events, chat and delivered hooks cleared by qr_tidy (rows are added in time order, so these stay cheap to keep).
create index if not exists quiz_room_events_age on public.quiz_room_events (created_at);
create index if not exists quiz_room_chat_age on public.quiz_room_chat (created_at);
create index if not exists quiz_room_hooks_delivered on public.quiz_room_hooks (delivered_at) where delivered_at is not null;
