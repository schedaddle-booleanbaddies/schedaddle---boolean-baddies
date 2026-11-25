-- =========================================================
-- SCHEDADDLE PB-13 database tests
-- Calendar conflicts fail closed past the last sync (024)
--
-- PB-13 AC 4: a slot that overlaps a busy calendar event is
-- not offered. Booking pages use the host's saved calendar
-- snapshot, which only reaches synced_until. These check that:
--
--   - a slot inside the snapshot, with no clash, can be booked
--   - a slot past synced_until can't (book_slot), and the
--     booking page reports that time as busy
--   - a host with no calendar sync row is unaffected
--   - a link with block_conflicts off ignores the calendar
--
-- Run against a database with migrations 001-024 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb13_calendar_fails_closed_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- One team in Los Angeles, two hosts free all day every day.
-- Ana has a calendar synced 5 days ahead; Ben never connected one.
insert into public.teams (id, name, time_zone)
values ('d3000000-0000-4000-8000-00000000000a', 'Booking test team', 'America/Los_Angeles');

insert into public.team_members (id, team_id, display_name, member_token)
values
  ('d3100000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-00000000000a', 'Ana', 'd3100000-0000-4000-8000-0000000000a1'),
  ('d3100000-0000-4000-8000-000000000002', 'd3000000-0000-4000-8000-00000000000a', 'Ben', 'd3100000-0000-4000-8000-0000000000b2');

insert into public.member_weekly_availability (member_id, weekday, start_minute, end_minute)
select member_id, weekday, 0, 1440
from (values ('d3100000-0000-4000-8000-000000000001'::uuid), ('d3100000-0000-4000-8000-000000000002'::uuid)) m(member_id)
cross join generate_series(1, 7) weekday;

insert into public.booking_links (member_id, handle, slug, name, duration_minutes, buffer_minutes, horizon_days, block_conflicts)
values
  ('d3100000-0000-4000-8000-000000000001', 'pb13-ana', 'chat', 'Chat', 30, 0, 30, true),
  ('d3100000-0000-4000-8000-000000000001', 'pb13-ana', 'nocheck', 'No calendar check', 30, 0, 30, false),
  ('d3100000-0000-4000-8000-000000000002', 'pb13-ben', 'chat', 'Chat', 30, 0, 30, true);

insert into public.member_calendar_sync (member_id, provider, synced_at, synced_until)
values ('d3100000-0000-4000-8000-000000000001', 'google', now(), now() + interval '5 days');

-- Fails the run unless `statement` raises an error containing `expected`.
create function pg_temp.expect_error(check_name text, statement text, expected text)
returns void
language plpgsql
as $$
begin
  execute statement;
  raise exception 'FAILED: % (no error raised, expected "%")', check_name, expected;
exception
  when others then
    if sqlerrm like 'FAILED:%' then
      raise;
    end if;
    if position(expected in sqlerrm) = 0 then
      raise exception 'FAILED: % (got "%", expected "%")', check_name, sqlerrm, expected;
    end if;
end;
$$;

-- 10:00 Los Angeles time, `days` days from today: on a 30-minute
-- grid from midnight, so book_slot's alignment check passes.
create function pg_temp.ten_am(days integer)
returns timestamptz
language sql
as $$
  select ((now() at time zone 'America/Los_Angeles')::date + days + time '10:00')
    at time zone 'America/Los_Angeles'
$$;

do $$
declare
  page jsonb;
begin
  -- ---- Inside the snapshot, no clash: bookable --------------------
  perform public.book_slot('pb13-ana', 'chat', pg_temp.ten_am(2), 'Guest One', 'one@example.com');

  -- ---- Past synced_until: not bookable, and shown as busy (024) ---
  perform pg_temp.expect_error('book past the end of the calendar snapshot',
    format('select public.book_slot(%L, %L, %L, %L, %L)', 'pb13-ana', 'chat', pg_temp.ten_am(10), 'Guest Two', 'two@example.com'),
    'That time is no longer available');

  -- The page reports that time as busy too, so it isn't offered. (Since
  -- 026 it may arrive as one block per day of offered hours.)
  page := public.get_booking_page('pb13-ana', 'chat');
  assert exists (
    select 1
    from jsonb_array_elements(page -> 'busy') b
    where not (b ->> 'same_link')::boolean
      and (b ->> 'starts_at')::timestamptz <= pg_temp.ten_am(10)
      and (b ->> 'ends_at')::timestamptz >= pg_temp.ten_am(10) + interval '30 minutes'
  ), format('FAILED: the booking page should treat time past the snapshot as busy, got %s', page -> 'busy');

  -- ---- Same slot, fresh snapshot: bookable again ------------------
  update public.member_calendar_sync
  set synced_until = now() + interval '95 days'
  where member_id = 'd3100000-0000-4000-8000-000000000001';
  perform public.book_slot('pb13-ana', 'chat', pg_temp.ten_am(10), 'Guest Two', 'two@example.com');

  -- ---- A real busy event still blocks inside the snapshot ---------
  insert into public.member_calendar_busy (member_id, starts_at, ends_at)
  values ('d3100000-0000-4000-8000-000000000001', pg_temp.ten_am(12), pg_temp.ten_am(12) + interval '1 hour');
  perform pg_temp.expect_error('book over a busy calendar event',
    format('select public.book_slot(%L, %L, %L, %L, %L)', 'pb13-ana', 'chat', pg_temp.ten_am(12), 'Guest Three', 'three@example.com'),
    'That time is no longer available');

  -- ---- A link with the calendar check off ignores it --------------
  update public.member_calendar_sync
  set synced_until = now() + interval '1 day'
  where member_id = 'd3100000-0000-4000-8000-000000000001';
  perform public.book_slot('pb13-ana', 'nocheck', pg_temp.ten_am(20), 'Guest Four', 'four@example.com');

  -- ---- A host who never connected a calendar is unaffected --------
  perform public.book_slot('pb13-ben', 'chat', pg_temp.ten_am(25), 'Guest Five', 'five@example.com');

  -- ---- Still private ------------------------------------------------
  assert not has_function_privilege('anon', 'public.pb13_host_conflicts(uuid, timestamptz, timestamptz)', 'execute'),
    'FAILED: the app''s key must not call pb13_host_conflicts directly';

  raise notice 'PB-13 calendar fails-closed tests: all checks passed';
end;
$$;

rollback;
