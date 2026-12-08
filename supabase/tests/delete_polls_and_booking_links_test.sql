-- =========================================================
-- SCHEDADDLE database tests
-- Delete your own team polls and booking links (030)
--
--   - the creator deletes their poll; its invitees and
--     answers go with it
--   - the owner deletes their booking link; its bookings and
--     time requests go with it
--   - nobody else can delete them, and they get the same
--     "not found" either way
--   - members who aren't signed in (the demo) can't delete
--   - a wrong member token is refused
--
-- Run against a database with migrations 001-030 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/delete_polls_and_booking_links_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind.
-- =========================================================

begin;

-- One team: Hana and Omar are signed in, Demo isn't.
insert into public.teams (id, name, manager_token)
values ('f0000000-0000-4000-8000-00000000000a', 'Delete team', 'f0000000-0000-4000-8000-0000000000aa');

insert into public.team_members (id, team_id, display_name, role, member_token, account_key)
values
  ('f1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-00000000000a', 'Hana', 'member',
   'f1000000-0000-4000-8000-0000000000a1', repeat('a', 64)),
  ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-00000000000a', 'Omar', 'member',
   'f1000000-0000-4000-8000-0000000000b2', repeat('b', 64)),
  ('f1000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-00000000000a', 'Demo', 'member',
   'f1000000-0000-4000-8000-0000000000c3', null);

-- Hana's poll, asking Omar, who answered.
insert into public.events (id, title, start_date, end_date, kind, team_id, created_by_member_id, closes_at)
values ('f3000000-0000-4000-8000-000000000001', 'Team lunch', current_date, current_date + 6, 'poll',
        'f0000000-0000-4000-8000-00000000000a', 'f1000000-0000-4000-8000-000000000001',
        now() + interval '2 days');

insert into public.poll_invitees (id, event_id, member_id)
values ('f4000000-0000-4000-8000-000000000001', 'f3000000-0000-4000-8000-000000000001',
        'f1000000-0000-4000-8000-000000000002');

insert into public.event_responses (event_id, guest_name, invitee_id)
values ('f3000000-0000-4000-8000-000000000001', 'Omar', 'f4000000-0000-4000-8000-000000000001');

-- Hana's booking link, with a booking and a time request; and Demo's link.
insert into public.booking_links (id, member_id, handle, slug, name, duration_minutes)
values
  ('f2000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-000000000001',
   'hana-del', 'chat', 'Quick chat', 30),
  ('f2000000-0000-4000-8000-000000000003', 'f1000000-0000-4000-8000-000000000003',
   'demo-del', 'chat', 'Demo chat', 30);

insert into public.bookings (link_id, starts_at, ends_at, guest_name, guest_email)
values ('f2000000-0000-4000-8000-000000000001', now() + interval '1 day',
        now() + interval '1 day 30 minutes', 'Jordan', 'jordan@example.com');

insert into public.booking_time_requests (link_id, guest_name, guest_email, preferred)
values ('f2000000-0000-4000-8000-000000000001', 'Jordan', 'jordan@example.com', 'Any morning');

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

do $$
begin
  -- ---- Polls -------------------------------------------------------------
  perform pg_temp.expect_error('someone else can''t delete the poll',
    $sql$select public.delete_poll('f1000000-0000-4000-8000-000000000002',
      'f1000000-0000-4000-8000-0000000000b2', 'f3000000-0000-4000-8000-000000000001')$sql$,
    'Poll not found');

  perform pg_temp.expect_error('a wrong token is refused',
    $sql$select public.delete_poll('f1000000-0000-4000-8000-000000000001',
      'f1000000-0000-4000-8000-0000000000b2', 'f3000000-0000-4000-8000-000000000001')$sql$,
    '');

  perform pg_temp.expect_error('the demo can''t delete polls',
    $sql$select public.delete_poll('f1000000-0000-4000-8000-000000000003',
      'f1000000-0000-4000-8000-0000000000c3', 'f3000000-0000-4000-8000-000000000001')$sql$,
    'Sign in to delete polls');

  assert exists (select 1 from public.events where id = 'f3000000-0000-4000-8000-000000000001'),
    'FAILED: the poll is still there after refused deletes';

  perform public.delete_poll('f1000000-0000-4000-8000-000000000001',
    'f1000000-0000-4000-8000-0000000000a1', 'f3000000-0000-4000-8000-000000000001');

  assert not exists (select 1 from public.events where id = 'f3000000-0000-4000-8000-000000000001'),
    'FAILED: the creator deletes their poll';
  assert not exists (select 1 from public.poll_invitees where event_id = 'f3000000-0000-4000-8000-000000000001'),
    'FAILED: the poll''s invitees go with it';
  assert not exists (select 1 from public.event_responses where event_id = 'f3000000-0000-4000-8000-000000000001'),
    'FAILED: the poll''s answers go with it';

  perform pg_temp.expect_error('deleting it twice says not found',
    $sql$select public.delete_poll('f1000000-0000-4000-8000-000000000001',
      'f1000000-0000-4000-8000-0000000000a1', 'f3000000-0000-4000-8000-000000000001')$sql$,
    'Poll not found');

  -- ---- Booking links -----------------------------------------------------
  perform pg_temp.expect_error('someone else can''t delete the link',
    $sql$select public.delete_booking_link('f1000000-0000-4000-8000-000000000002',
      'f1000000-0000-4000-8000-0000000000b2', 'f2000000-0000-4000-8000-000000000001')$sql$,
    'Booking link not found');

  perform pg_temp.expect_error('the demo can''t delete even its own link',
    $sql$select public.delete_booking_link('f1000000-0000-4000-8000-000000000003',
      'f1000000-0000-4000-8000-0000000000c3', 'f2000000-0000-4000-8000-000000000003')$sql$,
    'Sign in to delete booking links');

  assert exists (select 1 from public.booking_links where id = 'f2000000-0000-4000-8000-000000000003'),
    'FAILED: the demo link is still there';

  perform public.delete_booking_link('f1000000-0000-4000-8000-000000000001',
    'f1000000-0000-4000-8000-0000000000a1', 'f2000000-0000-4000-8000-000000000001');

  assert not exists (select 1 from public.booking_links where id = 'f2000000-0000-4000-8000-000000000001'),
    'FAILED: the owner deletes their link';
  assert not exists (select 1 from public.bookings where link_id = 'f2000000-0000-4000-8000-000000000001'),
    'FAILED: the link''s bookings go with it';
  assert not exists (select 1 from public.booking_time_requests where link_id = 'f2000000-0000-4000-8000-000000000001'),
    'FAILED: the link''s time requests go with it';

  -- ---- Access ------------------------------------------------------------
  assert has_function_privilege('anon', 'public.delete_poll(uuid, uuid, uuid)', 'execute'),
    'FAILED: the app can call delete_poll';
  assert has_function_privilege('anon', 'public.delete_booking_link(uuid, uuid, uuid)', 'execute'),
    'FAILED: the app can call delete_booking_link';

  raise notice 'Delete polls and booking links tests: all checks passed';
end;
$$;

rollback;
