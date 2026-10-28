-- =========================================================
-- SCHEDADDLE PB-21
-- An empty demo team for the empty states
--
-- "Project 5", the team from the Figma's empty-state
-- screens: Riley Chen is its only member and nothing has
-- been posted, so Create Poll shows "No teammates yet"
-- (AC 1) and Announcements shows "No announcements yet"
-- (AC 3). Switch to it with the Team pill in the app header;
-- schedaddle/src/lib/auth/current-user.ts lists Riley's
-- membership here with the member token below.
--
-- Demo data only: don't run this on a database real teams
-- use, because the tokens below are in the repo.
--
-- Safe to re-run: it removes anyone else added to Project 5
-- and its announcements, so the team is empty again.
--
-- Run after 006_pb02_saved_availability.sql and
-- 014_pb17_team_announcements.sql.
-- =========================================================

begin;

insert into public.teams (id, name, time_zone, manager_token)
values (
  'a0000000-0000-4000-8000-000000000021',
  'Project 5',
  'America/Los_Angeles',
  'e9b32e45-1fe4-4c6c-b4c3-a88ad2487378'
)
on conflict (id) do nothing;

insert into public.team_members (id, team_id, display_name, title, role, member_token)
values (
  'b0000000-0000-4000-8000-000000000021',
  'a0000000-0000-4000-8000-000000000021',
  'Riley Chen',
  'Shift Lead',
  'manager',
  '77bc5d63-e46e-422f-9fd8-7d39cc88b94b'
)
on conflict (id) do nothing;

-- Keep the team empty: Riley alone, nothing posted.
delete from public.team_members
where team_id = 'a0000000-0000-4000-8000-000000000021'
  and id <> 'b0000000-0000-4000-8000-000000000021';

delete from public.team_announcements
where team_id = 'a0000000-0000-4000-8000-000000000021';

commit;
