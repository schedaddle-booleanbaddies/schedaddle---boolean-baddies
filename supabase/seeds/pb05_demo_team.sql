-- =========================================================
-- SCHEDADDLE PB-05
-- Demo team for the shift schedule
--
-- The "Scrum 1" team from the Figma, so the schedule screen
-- has people on it before teams can be created (PB-18).
-- Demo data only: don't run this on a database real teams
-- use, because the manager token below is in the repo.
--
-- Run after 003_pb05_shift_scheduling.sql. Safe to re-run.
--
-- Manager link once applied:
--   /teams/a0000000-0000-4000-8000-000000000001/schedule/a9410eed-657f-431d-a84b-204f6194b2a0
--
-- The member IDs are fixed because the stand-in availability
-- in schedaddle/src/lib/scheduling/availability-source.ts is
-- keyed by them until PB-02 stores real availability.
-- =========================================================

begin;

insert into public.teams (id, name, time_zone, manager_token)
values (
  'a0000000-0000-4000-8000-000000000001',
  'Scrum 1',
  'America/Los_Angeles',
  'a9410eed-657f-431d-a84b-204f6194b2a0'
)
on conflict (id) do nothing;

insert into public.team_members (id, team_id, display_name, title, role)
values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Marcus Reed', 'Manager', 'manager'),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Maya Alvarez', 'RN', 'member'),
  ('b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'Jordan Kim', 'Shift Lead', 'member'),
  ('b0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', 'Priya Shah', 'Tech', 'member'),
  ('b0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', 'Daniel Okafor', 'Front Desk', 'member'),
  ('b0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000001', 'Riley Chen', 'Shift Lead', 'member')
on conflict (id) do nothing;

commit;
