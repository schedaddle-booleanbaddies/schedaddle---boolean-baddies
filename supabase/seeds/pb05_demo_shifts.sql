-- =========================================================
-- SCHEDADDLE PB-05 / PB-06
-- Published demo shifts for the Scrum 1 team
--
-- Shifts for this week and next, counted from the day the
-- seed runs, in the team's time zone. Each one sits inside
-- the hours pb02_demo_availability.sql saves for that person,
-- so the schedule shows no conflicts, and they are published,
-- so the swap demo (PB-06) has shifts to swap straight away.
-- Next week's shifts haven't started yet, which swaps need.
--
-- Demo data only. Run after pb05_demo_team.sql and
-- pb02_demo_availability.sql. Safe to re-run: a shift is
-- only added if that person doesn't already have one
-- starting at the same time.
-- =========================================================

begin;

with team as (
  select
    id,
    time_zone,
    -- This week's Monday, midnight local time.
    date_trunc('week', now() at time zone time_zone) as monday
  from public.teams
  where id = 'a0000000-0000-4000-8000-000000000001'
),
plan (member_id, position, day_offset, start_hour, end_hour) as (
  values
    -- Maya Alvarez (weekdays 09:00-17:00).
    ('b0000000-0000-4000-8000-000000000002'::uuid, 'Triage', 0, 9, 13),
    ('b0000000-0000-4000-8000-000000000002'::uuid, 'Triage', 2, 9, 13),
    -- Jordan Kim (mornings 06:00-12:00).
    ('b0000000-0000-4000-8000-000000000003'::uuid, 'Floor Lead', 1, 7, 12),
    ('b0000000-0000-4000-8000-000000000003'::uuid, 'Floor Lead', 3, 7, 12),
    -- Daniel Okafor (weekday evenings, weekend days).
    ('b0000000-0000-4000-8000-000000000005'::uuid, 'Front Desk', 0, 17, 21),
    ('b0000000-0000-4000-8000-000000000005'::uuid, 'Front Desk', 5, 10, 16),
    -- Riley Chen. Thursday 11:00-13:00 is inside both the seed's
    -- hours and the ones edited in the app during testing.
    ('b0000000-0000-4000-8000-000000000006'::uuid, 'Floor Lead', 3, 11, 13)
),
weeks (week_offset) as (
  values (0), (1)
),
wanted as (
  select
    team.id as team_id,
    plan.member_id,
    plan.position,
    (team.monday
      + make_interval(days => weeks.week_offset * 7 + plan.day_offset, hours => plan.start_hour)
    ) at time zone team.time_zone as starts_at,
    (team.monday
      + make_interval(days => weeks.week_offset * 7 + plan.day_offset, hours => plan.end_hour)
    ) at time zone team.time_zone as ends_at
  from team
  cross join plan
  cross join weeks
)
insert into public.shifts (team_id, member_id, position, starts_at, ends_at, published_at)
select w.team_id, w.member_id, w.position, w.starts_at, w.ends_at, now()
from wanted w
join public.team_members m on m.id = w.member_id and m.team_id = w.team_id
where not exists (
  select 1
  from public.shifts s
  where s.team_id = w.team_id
    and s.member_id = w.member_id
    and s.starts_at = w.starts_at
);

commit;
