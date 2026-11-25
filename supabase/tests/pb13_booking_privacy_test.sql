-- =========================================================
-- SCHEDADDLE PB-13 / PB-09 database tests
-- Public booking pages: less to see, harder to flood (026)
--
--   - get_booking_page returns this link's own bookings as
--     they are, and everything else only where it overlaps the
--     hours the link offers (widened by the buffer): no shifts,
--     calendar times or other bookings outside those hours
--   - book_slot allows 3 bookings per guest email per host per
--     day, and 10 new bookings per link per hour
--
-- Run against a database with migrations 001-026 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb13_booking_privacy_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- A Los Angeles team; Hana is free 09:00-17:00 every day and has
-- two links: "chat" (30 min, 15 min buffer, checks conflicts) and "other".
insert into public.teams (id, name, time_zone)
values ('d5000000-0000-4000-8000-00000000000a', 'Privacy test team', 'America/Los_Angeles');

insert into public.team_members (id, team_id, display_name, member_token)
values ('d5100000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-00000000000a', 'Hana', 'd5100000-0000-4000-8000-0000000000a1');

insert into public.member_weekly_availability (member_id, weekday, start_minute, end_minute)
select 'd5100000-0000-4000-8000-000000000001', weekday, 540, 1020
from generate_series(1, 7) weekday;

insert into public.booking_links (id, member_id, handle, slug, name, duration_minutes, buffer_minutes, horizon_days, block_conflicts)
values
  ('d5200000-0000-4000-8000-000000000001', 'd5100000-0000-4000-8000-000000000001', 'pb13-hana', 'chat', 'Chat', 30, 15, 30, true),
  ('d5200000-0000-4000-8000-000000000002', 'd5100000-0000-4000-8000-000000000001', 'pb13-hana', 'other', 'Other', 30, 0, 30, true);

-- A local time `days` from today in Los Angeles, e.g. at(1, '10:00').
create function pg_temp.at(days integer, clock text)
returns timestamptz
language sql
as $$
  select ((now() at time zone 'America/Los_Angeles')::date + days + clock::time) at time zone 'America/Los_Angeles'
$$;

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

-- Tomorrow: a night shift (02:00-04:00) and an evening shift that
-- starts inside the offered hours (16:30-18:30), a booking on the other
-- link in the evening (20:00), and a booking on this link at 10:00.
insert into public.shifts (team_id, member_id, position, starts_at, ends_at, published_at)
values
  ('d5000000-0000-4000-8000-00000000000a', 'd5100000-0000-4000-8000-000000000001', 'Night', pg_temp.at(1, '02:00'), pg_temp.at(1, '04:00'), now()),
  ('d5000000-0000-4000-8000-00000000000a', 'd5100000-0000-4000-8000-000000000001', 'Evening', pg_temp.at(1, '16:30'), pg_temp.at(1, '18:30'), now());
insert into public.bookings (link_id, starts_at, ends_at, guest_name, guest_email)
values
  ('d5200000-0000-4000-8000-000000000002', pg_temp.at(1, '20:00'), pg_temp.at(1, '20:30'), 'Other guest', 'other@example.com'),
  ('d5200000-0000-4000-8000-000000000001', pg_temp.at(1, '10:00'), pg_temp.at(1, '10:30'), 'Chat guest', 'chat@example.com');

do $$
declare
  busy jsonb := public.get_booking_page('pb13-hana', 'chat') -> 'busy';
  i integer;
begin
  -- ---- This link's own booking comes back as it is ---------------
  assert exists (
    select 1 from jsonb_array_elements(busy) b
    where (b ->> 'same_link')::boolean
      and (b ->> 'starts_at')::timestamptz = pg_temp.at(1, '10:00')
      and (b ->> 'ends_at')::timestamptz = pg_temp.at(1, '10:30')
  ), format('FAILED: this link''s booking should be returned as it is, got %s', busy);

  -- ---- Nothing outside the offered hours (+ buffer) leaks ---------
  assert not exists (
    select 1 from jsonb_array_elements(busy) b
    where (b ->> 'starts_at')::timestamptz < pg_temp.at(1, '08:45')
      and (b ->> 'ends_at')::timestamptz > pg_temp.at(1, '02:00')
  ), format('FAILED: the night shift must not be returned, got %s', busy);
  assert not exists (
    select 1 from jsonb_array_elements(busy) b
    where (b ->> 'ends_at')::timestamptz > pg_temp.at(1, '17:15')
      and (b ->> 'starts_at')::timestamptz < pg_temp.at(1, '21:00')
  ), format('FAILED: nothing after 17:15 (the evening shift''s end, the other link''s booking) should be returned, got %s', busy);

  -- ---- The part that matters is still there, cut to the hours -----
  assert exists (
    select 1 from jsonb_array_elements(busy) b
    where not (b ->> 'same_link')::boolean
      and (b ->> 'starts_at')::timestamptz = pg_temp.at(1, '16:30')
      and (b ->> 'ends_at')::timestamptz = pg_temp.at(1, '17:15')
  ), format('FAILED: the evening shift should be cut to 16:30-17:15 (hours end 17:00 + 15 min buffer), got %s', busy);

  -- ---- 3 bookings per guest email per host per day ----------------
  -- Slots start at 09:00 and every 45 minutes (30 min + 15 buffer).
  perform public.book_slot('pb13-hana', 'chat', pg_temp.at(3, '09:00'), 'Sam', 'sam@example.com');
  perform public.book_slot('pb13-hana', 'chat', pg_temp.at(3, '10:30'), 'Sam', 'sam@example.com');
  perform public.book_slot('pb13-hana', 'other', pg_temp.at(3, '13:00'), 'Sam', 'SAM@example.com ');
  perform pg_temp.expect_error('fourth booking for the same email today',
    format('select public.book_slot(%L, %L, %L, %L, %L)', 'pb13-hana', 'chat', pg_temp.at(4, '09:00'), 'Sam', 'sam@example.com'),
    'several bookings with this host today');
  -- Someone else can still book.
  perform public.book_slot('pb13-hana', 'chat', pg_temp.at(4, '09:00'), 'Kai', 'kai@example.com');

  -- ---- 10 new bookings per link per hour ---------------------------
  -- 'chat' has 3 so far this hour (Sam x2, Kai); add 7 more directly.
  for i in 1..7 loop
    insert into public.bookings (link_id, starts_at, ends_at, guest_name, guest_email)
    values ('d5200000-0000-4000-8000-000000000001', pg_temp.at(10 + i, '09:00'), pg_temp.at(10 + i, '09:30'), 'Filler', format('f%s@example.com', i));
  end loop;
  perform pg_temp.expect_error('eleventh booking on the link this hour',
    format('select public.book_slot(%L, %L, %L, %L, %L)', 'pb13-hana', 'chat', pg_temp.at(5, '09:00'), 'Lee', 'lee@example.com'),
    'getting a lot of bookings right now');
  -- The other link is unaffected.
  perform public.book_slot('pb13-hana', 'other', pg_temp.at(5, '09:00'), 'Lee', 'lee@example.com');

  -- ---- Grants unchanged ------------------------------------------------
  assert has_function_privilege('anon', 'public.get_booking_page(text, text)', 'execute')
     and has_function_privilege('anon', 'public.book_slot(text, text, timestamptz, text, text)', 'execute'),
    'FAILED: the public booking page must still be able to call these';

  raise notice 'PB-13 booking privacy and limits tests: all checks passed';
end;
$$;

rollback;
