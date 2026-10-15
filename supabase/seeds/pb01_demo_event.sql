-- =========================================================
-- SCHEDADDLE PB-01 / PB-03
-- Demo event for the event page
--
-- The "Scrum 1 - week of 20 April" event from the Figma, with
-- Riley, Maya, Jordan and Priya's times already in, so the
-- heat map and best time have something to show. Their times
-- put everyone free on Tue 21 at 10 AM and Wed 22 at 12 PM.
--
-- Demo data only. Run after 006_pb01_event_page.sql. Safe to
-- re-run: it resets the event to these four guests.
--
-- Event link once applied:
--   /event/b0000000-0000-4000-8000-000000000001
-- =========================================================

begin;

insert into public.events (
  id,
  title,
  start_date,
  end_date,
  day_start_hour,
  day_end_hour,
  slot_minutes,
  time_zone
)
values (
  'b0000000-0000-4000-8000-000000000001',
  'Scrum 1 - week of 20 April',
  '2026-04-20',
  '2026-04-24',
  8,
  18,
  30,
  'America/Los_Angeles'
)
on conflict (id) do update
set
  title = excluded.title,
  start_date = excluded.start_date,
  end_date = excluded.end_date,
  day_start_hour = excluded.day_start_hour,
  day_end_hour = excluded.day_end_hour,
  slot_minutes = excluded.slot_minutes,
  time_zone = excluded.time_zone;

delete from public.event_responses
where event_id = 'b0000000-0000-4000-8000-000000000001';

insert into public.event_responses (id, event_id, guest_name, created_at)
values
  ('b0000000-0000-4000-8000-000000000011', 'b0000000-0000-4000-8000-000000000001', 'Riley', now() - interval '4 hours'),
  ('b0000000-0000-4000-8000-000000000012', 'b0000000-0000-4000-8000-000000000001', 'Maya', now() - interval '3 hours'),
  ('b0000000-0000-4000-8000-000000000013', 'b0000000-0000-4000-8000-000000000001', 'Jordan', now() - interval '2 hours'),
  ('b0000000-0000-4000-8000-000000000014', 'b0000000-0000-4000-8000-000000000001', 'Priya', now() - interval '1 hour');

insert into public.availability_ranges (response_id, start_time, end_time)
select
  response_id::uuid,
  (day || ' ' || from_time)::timestamp at time zone 'America/Los_Angeles',
  (day || ' ' || to_time)::timestamp at time zone 'America/Los_Angeles'
from (
  values
    -- Riley
    ('b0000000-0000-4000-8000-000000000011', '2026-04-20', '08:00', '11:00'),
    ('b0000000-0000-4000-8000-000000000011', '2026-04-21', '08:00', '12:00'),
    ('b0000000-0000-4000-8000-000000000011', '2026-04-22', '10:00', '13:00'),
    ('b0000000-0000-4000-8000-000000000011', '2026-04-23', '13:00', '16:00'),
    ('b0000000-0000-4000-8000-000000000011', '2026-04-24', '09:00', '12:00'),
    -- Maya
    ('b0000000-0000-4000-8000-000000000012', '2026-04-20', '12:00', '15:00'),
    ('b0000000-0000-4000-8000-000000000012', '2026-04-21', '10:00', '15:00'),
    ('b0000000-0000-4000-8000-000000000012', '2026-04-22', '12:00', '15:00'),
    ('b0000000-0000-4000-8000-000000000012', '2026-04-24', '12:00', '15:00'),
    -- Jordan
    ('b0000000-0000-4000-8000-000000000013', '2026-04-20', '13:00', '17:00'),
    ('b0000000-0000-4000-8000-000000000013', '2026-04-21', '09:00', '11:00'),
    ('b0000000-0000-4000-8000-000000000013', '2026-04-21', '12:00', '16:00'),
    ('b0000000-0000-4000-8000-000000000013', '2026-04-22', '11:00', '14:00'),
    ('b0000000-0000-4000-8000-000000000013', '2026-04-24', '12:00', '16:00'),
    -- Priya
    ('b0000000-0000-4000-8000-000000000014', '2026-04-20', '11:00', '14:00'),
    ('b0000000-0000-4000-8000-000000000014', '2026-04-21', '10:00', '12:00'),
    ('b0000000-0000-4000-8000-000000000014', '2026-04-22', '12:00', '16:00'),
    ('b0000000-0000-4000-8000-000000000014', '2026-04-23', '13:30', '15:00'),
    ('b0000000-0000-4000-8000-000000000014', '2026-04-24', '12:00', '15:00')
) as seed(response_id, day, from_time, to_time);

commit;
