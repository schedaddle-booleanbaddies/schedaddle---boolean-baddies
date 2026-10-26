-- =========================================================
-- SCHEDADDLE PB-16
-- Demo poll that is waiting on Riley
--
-- The app always acts as Riley Chen (the stand-in user), and
-- every poll made in the app is Riley's own, so nothing would
-- ever be waiting on Riley. This adds one open poll from
-- Marcus Reed that asks Riley and Maya, sent two days ago, so
-- the dashboard's "Waiting on you" group has a row (AC 5).
--
-- Demo data only. Safe to re-run: it reopens the poll, moves
-- its dates to next week, and clears any answers, so it also
-- resets the demo after a practice run.
--
-- Run after 017_pb16_pending_responses.sql and
-- pb05_demo_team.sql.
-- =========================================================

begin;

with team as (
  select id, time_zone, (date_trunc('week', now() at time zone time_zone))::date as monday
  from public.teams
  where id = 'a0000000-0000-4000-8000-000000000001'
)
insert into public.events (
  id, title, start_date, end_date, kind, team_id, created_by_member_id,
  day_start_hour, day_end_hour, slot_minutes, time_zone, closes_at, created_at
)
select
  'c0000000-0000-4000-8000-000000000016',
  'Team lunch, next week',
  team.monday + 7,
  team.monday + 11,
  'poll',
  team.id,
  'b0000000-0000-4000-8000-000000000001',  -- Marcus Reed
  11, 15, 30,
  team.time_zone,
  now() + interval '5 days',
  now() - interval '2 days'
from team
on conflict (id) do update
set start_date = excluded.start_date,
    end_date = excluded.end_date,
    closes_at = excluded.closes_at,
    closed_at = null,
    created_at = excluded.created_at;

insert into public.poll_invitees (event_id, member_id)
values
  ('c0000000-0000-4000-8000-000000000016', 'b0000000-0000-4000-8000-000000000006'),  -- Riley Chen
  ('c0000000-0000-4000-8000-000000000016', 'b0000000-0000-4000-8000-000000000002')   -- Maya Alvarez
on conflict (event_id, member_id) do nothing;

-- Clear answers from a practice run, so Riley is waiting again.
delete from public.event_responses
where event_id = 'c0000000-0000-4000-8000-000000000016';

commit;
