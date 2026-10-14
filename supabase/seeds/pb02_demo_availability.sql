-- =========================================================
-- SCHEDADDLE PB-02
-- Demo availability for the Scrum 1 team
--
-- Gives Riley Chen, the signed-in stand-in user, a fixed
-- member token so the app can act as Riley until login
-- exists (schedaddle/src/lib/auth/current-user.ts), and
-- saves the same weekly patterns PB-05's stand-in uses
-- (schedaddle/src/lib/scheduling/availability-source.ts),
-- so the shift schedule demo looks the same once it reads
-- from the database. Priya has none on purpose.
--
-- Demo data only: don't run this on a database real teams
-- use, because the member token below is in the repo.
--
-- Run after 006_pb02_saved_availability.sql and
-- pb05_demo_team.sql. Safe to re-run: it only fills in
-- members who have no availability yet, so edits made in
-- the app are kept.
-- =========================================================

begin;

update public.team_members
set member_token = 'f26f6963-30b4-4aa5-a9f6-4a1c381ec91d'
where id = 'b0000000-0000-4000-8000-000000000006';

with demo (member_id, weekday, start_minute, end_minute) as (
  values
    -- Marcus Reed, manager: office hours.
    ('b0000000-0000-4000-8000-000000000001'::uuid, 1, 480, 1080),
    ('b0000000-0000-4000-8000-000000000001'::uuid, 2, 480, 1080),
    ('b0000000-0000-4000-8000-000000000001'::uuid, 3, 480, 1080),
    ('b0000000-0000-4000-8000-000000000001'::uuid, 4, 480, 1080),
    ('b0000000-0000-4000-8000-000000000001'::uuid, 5, 480, 1080),

    -- Maya Alvarez: weekday days.
    ('b0000000-0000-4000-8000-000000000002'::uuid, 1, 540, 1020),
    ('b0000000-0000-4000-8000-000000000002'::uuid, 2, 540, 1020),
    ('b0000000-0000-4000-8000-000000000002'::uuid, 3, 540, 1020),
    ('b0000000-0000-4000-8000-000000000002'::uuid, 4, 540, 1020),
    ('b0000000-0000-4000-8000-000000000002'::uuid, 5, 540, 1020),

    -- Jordan Kim: mornings only, every day.
    ('b0000000-0000-4000-8000-000000000003'::uuid, 1, 360, 720),
    ('b0000000-0000-4000-8000-000000000003'::uuid, 2, 360, 720),
    ('b0000000-0000-4000-8000-000000000003'::uuid, 3, 360, 720),
    ('b0000000-0000-4000-8000-000000000003'::uuid, 4, 360, 720),
    ('b0000000-0000-4000-8000-000000000003'::uuid, 5, 360, 720),
    ('b0000000-0000-4000-8000-000000000003'::uuid, 6, 360, 720),
    ('b0000000-0000-4000-8000-000000000003'::uuid, 7, 360, 720),

    -- Daniel Okafor: weekday evenings and weekend days.
    ('b0000000-0000-4000-8000-000000000005'::uuid, 1, 960, 1320),
    ('b0000000-0000-4000-8000-000000000005'::uuid, 2, 960, 1320),
    ('b0000000-0000-4000-8000-000000000005'::uuid, 3, 960, 1320),
    ('b0000000-0000-4000-8000-000000000005'::uuid, 4, 960, 1320),
    ('b0000000-0000-4000-8000-000000000005'::uuid, 5, 960, 1320),
    ('b0000000-0000-4000-8000-000000000005'::uuid, 6, 540, 1020),
    ('b0000000-0000-4000-8000-000000000005'::uuid, 7, 540, 1020),

    -- Riley Chen: Tuesday, Thursday and Saturday.
    ('b0000000-0000-4000-8000-000000000006'::uuid, 2, 600, 1080),
    ('b0000000-0000-4000-8000-000000000006'::uuid, 4, 600, 1080),
    ('b0000000-0000-4000-8000-000000000006'::uuid, 6, 600, 1080)
)
insert into public.member_weekly_availability (member_id, weekday, start_minute, end_minute)
select demo.member_id, demo.weekday, demo.start_minute, demo.end_minute
from demo
join public.team_members m on m.id = demo.member_id
where not exists (
  select 1
  from public.member_weekly_availability a
  where a.member_id = demo.member_id
);

commit;
