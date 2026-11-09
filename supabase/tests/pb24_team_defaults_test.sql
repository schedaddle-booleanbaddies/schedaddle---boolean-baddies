-- =========================================================
-- SCHEDADDLE PB-24 database tests
-- Team defaults: time zone, week start and shift length
--
-- Checks the rules that live in SQL:
--
--   AC 1  an admin or manager saves the team's defaults, and
--         they're stored on the team
--   AC 2  new polls use the saved time zone, and the
--         schedule can read the defaults with its manager
--         token
--   AC 3  saving again replaces them
--   - a member can read them but not change them
--   - bad time zones, week starts and shift lengths are
--     refused
--   - a wrong member or manager token is refused
--   - the app's key can call the functions, not the helper
--
-- Run against a database with migrations 001-021 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb24_team_defaults_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- One team: Ada (admin), Max (manager), Mo (member), all signed
-- in, plus Dee, a manager who never signed in (like the shared
-- demo seeds, whose tokens are public). A second team, for AC 4.
insert into public.teams (id, name, manager_token)
values
  ('f0000000-0000-4000-8000-00000000000a', 'Defaults team', 'f0000000-0000-4000-8000-0000000000aa'),
  ('f0000000-0000-4000-8000-00000000000b', 'Other team', 'f0000000-0000-4000-8000-0000000000bb');

insert into public.team_members (id, team_id, display_name, role, member_token, account_key)
values
  ('f1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-00000000000a', 'Ada', 'admin',
   'f1000000-0000-4000-8000-0000000000a1', repeat('a', 64)),
  ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-00000000000a', 'Max', 'manager',
   'f1000000-0000-4000-8000-0000000000b2', repeat('b', 64)),
  ('f1000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-00000000000a', 'Mo', 'member',
   'f1000000-0000-4000-8000-0000000000c3', repeat('c', 64)),
  ('f1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-00000000000a', 'Dee', 'manager',
   'f1000000-0000-4000-8000-0000000000d4', null),
  ('f1000000-0000-4000-8000-000000000005', 'f0000000-0000-4000-8000-00000000000b', 'Ola', 'admin',
   'f1000000-0000-4000-8000-0000000000e5', repeat('e', 64));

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
  v_defaults jsonb;
  v_poll jsonb;
begin
  -- ---- A new team starts on Monday weeks and 8-hour shifts ------------
  v_defaults := public.get_team_defaults(
    'f1000000-0000-4000-8000-000000000003', 'f1000000-0000-4000-8000-0000000000c3');
  assert (v_defaults ->> 'week_start')::int = 1
     and (v_defaults ->> 'default_shift_minutes')::int = 480,
    'FAILED: a new team should start on Monday weeks and 8-hour shifts';
  assert (v_defaults ->> 'can_edit')::boolean = false,
    'FAILED: a member should not be told they can edit the defaults';

  -- ---- AC 1: an admin saves them --------------------------------------
  v_defaults := public.save_team_defaults(
    'f1000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000a1',
    'Europe/London', 7, 360);
  assert (select time_zone = 'Europe/London' and week_start = 7 and default_shift_minutes = 360
          from public.teams where id = 'f0000000-0000-4000-8000-00000000000a'),
    'FAILED: an admin''s defaults should be stored on the team';

  -- ---- AC 3: a manager can change them again ---------------------------
  perform public.save_team_defaults(
    'f1000000-0000-4000-8000-000000000002', 'f1000000-0000-4000-8000-0000000000b2',
    'America/New_York', 6, 240);
  assert (select time_zone = 'America/New_York' and week_start = 6 and default_shift_minutes = 240
          from public.teams where id = 'f0000000-0000-4000-8000-00000000000a'),
    'FAILED: saving again should replace the defaults';

  -- ---- AC 2: the schedule reads them, and new polls use the zone -------
  v_defaults := public.get_schedule_defaults(
    'f0000000-0000-4000-8000-00000000000a', 'f0000000-0000-4000-8000-0000000000aa');
  assert (v_defaults ->> 'week_start')::int = 6
     and (v_defaults ->> 'default_shift_minutes')::int = 240,
    'FAILED: the schedule should read the team''s defaults';

  v_poll := public.create_poll(
    'f1000000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000a1',
    'Defaults poll', current_date + 7, current_date + 13, 8, 18, now() + interval '3 days',
    array['f1000000-0000-4000-8000-000000000003'::uuid]);
  assert (select time_zone = 'America/New_York' from public.events where id = (v_poll ->> 'event_id')::uuid),
    'FAILED: a new poll should use the team''s saved time zone';

  -- ---- AC 4: another team keeps its own defaults ------------------------
  assert (select time_zone <> 'America/New_York' and week_start = 1 and default_shift_minutes = 480
          from public.teams where id = 'f0000000-0000-4000-8000-00000000000b'),
    'FAILED: saving one team''s defaults must not change another team''s';
  perform public.save_team_defaults(
    'f1000000-0000-4000-8000-000000000005', 'f1000000-0000-4000-8000-0000000000e5',
    'Asia/Tokyo', 7, 600);
  assert (select time_zone = 'America/New_York' and week_start = 6 and default_shift_minutes = 240
          from public.teams where id = 'f0000000-0000-4000-8000-00000000000a'),
    'FAILED: the other team''s save must leave this team''s defaults alone';

  -- ---- A manager who never signed in can't change them (migration 023) ---
  assert (public.get_team_defaults('f1000000-0000-4000-8000-000000000004',
            'f1000000-0000-4000-8000-0000000000d4') ->> 'can_edit')::boolean = false,
    'FAILED: a manager with no account should see the defaults read-only';
  assert (public.get_team_defaults('f1000000-0000-4000-8000-000000000002',
            'f1000000-0000-4000-8000-0000000000b2') ->> 'can_edit')::boolean = true,
    'FAILED: a signed-in manager should be able to edit the defaults';
  perform pg_temp.expect_error('manager with no account saves defaults',
    $sql$select public.save_team_defaults('f1000000-0000-4000-8000-000000000004',
      'f1000000-0000-4000-8000-0000000000d4', 'Europe/London', 1, 480)$sql$,
    'Only a team admin or manager');

  -- ---- A member can't change them ---------------------------------------
  perform pg_temp.expect_error('member saves defaults',
    $sql$select public.save_team_defaults('f1000000-0000-4000-8000-000000000003',
      'f1000000-0000-4000-8000-0000000000c3', 'Europe/London', 1, 480)$sql$,
    'Only a team admin or manager');

  -- ---- Bad values are refused --------------------------------------------
  perform pg_temp.expect_error('unknown time zone',
    $sql$select public.save_team_defaults('f1000000-0000-4000-8000-000000000001',
      'f1000000-0000-4000-8000-0000000000a1', 'Mars/Olympus', 1, 480)$sql$,
    'Invalid time zone');
  perform pg_temp.expect_error('week start 0',
    $sql$select public.save_team_defaults('f1000000-0000-4000-8000-000000000001',
      'f1000000-0000-4000-8000-0000000000a1', 'Europe/London', 0, 480)$sql$,
    'Invalid week start');
  perform pg_temp.expect_error('week start 8',
    $sql$select public.save_team_defaults('f1000000-0000-4000-8000-000000000001',
      'f1000000-0000-4000-8000-0000000000a1', 'Europe/London', 8, 480)$sql$,
    'Invalid week start');
  perform pg_temp.expect_error('45-minute shift',
    $sql$select public.save_team_defaults('f1000000-0000-4000-8000-000000000001',
      'f1000000-0000-4000-8000-0000000000a1', 'Europe/London', 1, 45)$sql$,
    'Invalid shift length');
  perform pg_temp.expect_error('13-hour shift',
    $sql$select public.save_team_defaults('f1000000-0000-4000-8000-000000000001',
      'f1000000-0000-4000-8000-0000000000a1', 'Europe/London', 1, 780)$sql$,
    'Invalid shift length');

  -- ---- Wrong tokens are refused ------------------------------------------
  perform pg_temp.expect_error('member ID with someone else''s token',
    $sql$select public.get_team_defaults('f1000000-0000-4000-8000-000000000001',
      'f1000000-0000-4000-8000-0000000000c3')$sql$,
    'Member not found');
  perform pg_temp.expect_error('schedule with a wrong manager token',
    $sql$select public.get_schedule_defaults('f0000000-0000-4000-8000-00000000000a',
      'f1000000-0000-4000-8000-0000000000a1')$sql$,
    'Team not found');

  -- ---- The table refuses bad values even written directly ----------------
  perform pg_temp.expect_error('week start in the table',
    $sql$update public.teams set week_start = 9 where id = 'f0000000-0000-4000-8000-00000000000a'$sql$,
    'teams_week_start_valid');

  -- ---- The app's public key can call these, not the helper ---------------
  assert has_function_privilege('anon', 'public.get_team_defaults(uuid, uuid)', 'execute')
     and has_function_privilege('anon', 'public.get_schedule_defaults(uuid, uuid)', 'execute')
     and has_function_privilege('anon', 'public.save_team_defaults(uuid, uuid, text, integer, integer)', 'execute'),
    'FAILED: the app must be able to call the team defaults functions';
  assert not has_function_privilege('anon', 'public.pb24_team_defaults(uuid)', 'execute')
     and not has_function_privilege('authenticated', 'public.pb24_team_defaults(uuid)', 'execute'),
    'FAILED: the internal helper must not be callable by the app';

  raise notice 'PB-24 team defaults tests: all checks passed';
end;
$$;

rollback;
