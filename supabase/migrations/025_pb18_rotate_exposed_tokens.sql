-- =========================================================
-- SCHEDADDLE PB-18
-- New tokens for everything that was put in an address
--
-- Until #68 the sidebar's Shift Swap sent a signed-in member
-- to /shift-swap/<member token>, and until this change Open
-- Schedule sent an admin or manager to
-- /teams/<id>/schedule/<manager token>. Since PB-18 those
-- tokens are what the database trusts for a member's role
-- and a team's schedule, and in the address bar they ended up
-- in browser history, shared links, screenshots and server
-- logs. The app no longer puts them there, but any copy that
-- already leaked would keep working.
--
-- This gives each of them a new value, once:
--   - every signed-in member's member_token (account_key is
--     set: they reach the app by signing in, and the app looks
--     their token up on every request, so nothing breaks);
--   - the manager_token of every team with a signed-in member
--     (real teams; Open Schedule now looks it up each time).
--
-- Left alone on purpose:
--   - members who never signed in: their private Shift Swap
--     link is the only way they reach the app (PB-06), handed
--     out by their manager, so changing it would lock them out;
--   - the shared demo teams, whose tokens are in the repo's
--     seeds and are public by design.
--
-- Effect: old bookmarks of the token addresses stop working.
-- Signed-in people open Shift Swap and Teams -> Open Schedule
-- as usual. Safe to re-run (it just rotates again).
-- Run after 024_pb13_calendar_fails_closed.sql.
-- =========================================================

begin;

update public.team_members
set member_token = gen_random_uuid()
where account_key is not null;

update public.teams t
set manager_token = gen_random_uuid()
where exists (
  select 1
  from public.team_members m
  where m.team_id = t.id
    and m.account_key is not null
);

commit;
