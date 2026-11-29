-- =========================================================
-- SCHEDADDLE PB-20 database tests
-- Request a preferred time when none are available
--
-- Checks the rules that live in SQL:
--
--   AC 1  a visitor with no account sends a request on a
--         link, and it's stored for that link
--   AC 2  the host sees their pending requests, newest first;
--         another member doesn't see them
--   AC 3  the host marks one handled and it leaves the list;
--         nobody else can
--   - bad names, emails and preferred times are refused
--   - an unknown link is refused
--   - 2 requests per email per host per day, 10 per link
--     per hour
--   - the app's key can call the functions, but not read the
--     table
--
-- Run against a database with migrations 001-029 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb20_time_requests_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- One team: Hana (host, two links) and Omar (another member).
insert into public.teams (id, name, manager_token)
values ('e0000000-0000-4000-8000-00000000000a', 'Requests team', 'e0000000-0000-4000-8000-0000000000aa');

insert into public.team_members (id, team_id, display_name, role, member_token)
values
  ('e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-00000000000a', 'Hana', 'member',
   'e1000000-0000-4000-8000-0000000000a1'),
  ('e1000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-00000000000a', 'Omar', 'member',
   'e1000000-0000-4000-8000-0000000000b2');

insert into public.booking_links (id, member_id, handle, slug, name, duration_minutes)
values
  ('e2000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001',
   'hana-pb20', 'chat', 'Quick chat', 30),
  ('e2000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000001',
   'hana-pb20', 'intro', 'Intro call', 30);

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
declare
  v_first uuid;
  v_requests jsonb;
  i integer;
begin
  -- ---- AC 1: a visitor sends a request ----------------------------------
  v_first := (public.request_preferred_time(
    'hana-pb20', 'chat', '  Jordan Kim ', ' Jordan@Example.com ', ' Any morning next week ') ->> 'id')::uuid;
  assert (select link_id = 'e2000000-0000-4000-8000-000000000001'
            and guest_name = 'Jordan Kim'
            and guest_email = 'jordan@example.com'
            and preferred = 'Any morning next week'
            and handled_at is null
          from public.booking_time_requests where id = v_first),
    'FAILED: a request should be stored on its link, trimmed, with the email in lowercase';

  -- The address is matched the way the booking page matches it.
  perform public.request_preferred_time('HANA-PB20', 'Intro', 'Sam', 'sam@example.com', 'Friday afternoon');

  -- ---- AC 2: the host sees them, newest first ---------------------------
  v_requests := public.get_my_time_requests(
    'e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-0000000000a1');
  assert jsonb_array_length(v_requests) = 2
     and v_requests -> 0 ->> 'guest_name' = 'Sam'
     and v_requests -> 0 ->> 'link_name' = 'Intro call'
     and v_requests -> 1 ->> 'preferred' = 'Any morning next week',
    'FAILED: the host should see both pending requests, newest first, with the link name';

  assert jsonb_array_length(public.get_my_time_requests(
    'e1000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-0000000000b2')) = 0,
    'FAILED: another member should not see the host''s requests';

  -- ---- AC 3: only the host can mark one handled -------------------------
  perform pg_temp.expect_error('another member resolves the host''s request',
    format($sql$select public.resolve_time_request('e1000000-0000-4000-8000-000000000002',
      'e1000000-0000-4000-8000-0000000000b2', %L)$sql$, v_first),
    'Request not found');

  perform public.resolve_time_request(
    'e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-0000000000a1', v_first);
  v_requests := public.get_my_time_requests(
    'e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-0000000000a1');
  assert jsonb_array_length(v_requests) = 1 and v_requests -> 0 ->> 'guest_name' = 'Sam',
    'FAILED: a handled request should leave the host''s list';

  -- Marking it again is harmless and keeps the first time.
  perform public.resolve_time_request(
    'e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-0000000000a1', v_first);

  perform pg_temp.expect_error('a made-up request',
    $sql$select public.resolve_time_request('e1000000-0000-4000-8000-000000000001',
      'e1000000-0000-4000-8000-0000000000a1', 'e9000000-0000-4000-8000-000000000000')$sql$,
    'Request not found');

  -- ---- Wrong tokens are refused ------------------------------------------
  perform pg_temp.expect_error('host ID with someone else''s token',
    $sql$select public.get_my_time_requests('e1000000-0000-4000-8000-000000000001',
      'e1000000-0000-4000-8000-0000000000b2')$sql$,
    'not found');

  -- ---- Bad input is refused ----------------------------------------------
  perform pg_temp.expect_error('unknown link',
    $sql$select public.request_preferred_time('hana-pb20', 'nope', 'Sam', 'sam@example.com', 'Monday')$sql$,
    'Booking link not found');
  perform pg_temp.expect_error('blank name',
    $sql$select public.request_preferred_time('hana-pb20', 'chat', '   ', 'x@example.com', 'Monday')$sql$,
    'Enter your name');
  perform pg_temp.expect_error('bad email',
    $sql$select public.request_preferred_time('hana-pb20', 'chat', 'Sam', 'not-an-email', 'Monday')$sql$,
    'Enter a valid email address');
  perform pg_temp.expect_error('blank preferred time',
    $sql$select public.request_preferred_time('hana-pb20', 'chat', 'Sam', 'y@example.com', '  ')$sql$,
    'Say when suits you');
  perform pg_temp.expect_error('preferred time too long',
    format($sql$select public.request_preferred_time('hana-pb20', 'chat', 'Sam', 'y@example.com', %L)$sql$,
      repeat('a', 501)),
    'Say when suits you');

  -- ---- Limits ------------------------------------------------------------
  -- sam@example.com has sent 1 today; a second (on the other link) is fine,
  -- a third to the same host is refused.
  perform public.request_preferred_time('hana-pb20', 'chat', 'Sam', 'SAM@example.com', 'Any evening');
  perform pg_temp.expect_error('third request from one email to one host today',
    $sql$select public.request_preferred_time('hana-pb20', 'chat', 'Sam', 'sam@example.com', 'Sunday')$sql$,
    'You already sent this host a request today');

  -- 'chat' has 2 requests this hour; fill it to 10, then the 11th is refused.
  for i in 1..8 loop
    perform public.request_preferred_time('hana-pb20', 'chat', 'Guest', format('guest%s@example.com', i), 'Any time');
  end loop;
  perform pg_temp.expect_error('11th request on one link in an hour',
    $sql$select public.request_preferred_time('hana-pb20', 'chat', 'Guest', 'late@example.com', 'Any time')$sql$,
    'getting a lot of requests');

  -- ---- The app's key: functions yes, table no -----------------------------
  assert has_function_privilege('anon', 'public.request_preferred_time(text, text, text, text, text)', 'execute')
     and has_function_privilege('anon', 'public.get_my_time_requests(uuid, uuid)', 'execute')
     and has_function_privilege('anon', 'public.resolve_time_request(uuid, uuid, uuid)', 'execute'),
    'FAILED: the app must be able to call the time request functions';
  assert not has_table_privilege('anon', 'public.booking_time_requests', 'select')
     and not has_table_privilege('authenticated', 'public.booking_time_requests', 'insert'),
    'FAILED: nobody should read or write the table directly';

  raise notice 'PB-20 time request tests: all checks passed';
end;
$$;

rollback;
