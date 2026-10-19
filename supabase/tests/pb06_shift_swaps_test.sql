-- =========================================================
-- SCHEDADDLE PB-06 database tests
-- Shift swap approval order
--
-- Checks the rules that live in SQL, which the TypeScript
-- tests can't reach: who can approve, in what order, and that
-- shifts only change hands on the manager's approval.
--
--   AC 1  a request is saved as pending
--   AC 2  the teammate's approval doesn't change the schedule
--   AC 3  the manager's approval swaps the shifts
--   AC 4  until both approve, the shifts stay as they were
--
-- Run against a database with migrations 001-010 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb06_shift_swaps_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- One team: a manager, two members asked to swap, and a third
-- member who has no part in it. Shifts start tomorrow, so none
-- of them has started yet.
insert into public.teams (id, name, manager_token)
values ('c0000000-0000-4000-8000-000000000001', 'Swap test team', 'c0000000-0000-4000-8000-0000000000aa');

insert into public.team_members (id, team_id, display_name, role, member_token)
values
  ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Ana', 'member', 'c1000000-0000-4000-8000-0000000000a1'),
  ('c1000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Ben', 'member', 'c1000000-0000-4000-8000-0000000000b2'),
  ('c1000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'Cal', 'member', 'c1000000-0000-4000-8000-0000000000c3');

insert into public.shifts (id, team_id, position, starts_at, ends_at, member_id, published_at)
values
  -- Ana's and Ben's published shifts, the pair to swap.
  ('c2000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000001', 'Desk',
   now() + interval '1 day', now() + interval '1 day 4 hours', 'c1000000-0000-4000-8000-000000000001', now()),
  ('c2000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-000000000001', 'Floor',
   now() + interval '2 days', now() + interval '2 days 4 hours', 'c1000000-0000-4000-8000-000000000002', now()),
  -- Cal's published shift.
  ('c2000000-0000-4000-8000-00000000000c', 'c0000000-0000-4000-8000-000000000001', 'Desk',
   now() + interval '3 days', now() + interval '3 days 4 hours', 'c1000000-0000-4000-8000-000000000003', now()),
  -- Ana's draft shift, never published.
  ('c2000000-0000-4000-8000-00000000000d', 'c0000000-0000-4000-8000-000000000001', 'Desk',
   now() + interval '4 days', now() + interval '4 days 4 hours', 'c1000000-0000-4000-8000-000000000001', null),
  -- Ben's shift that started an hour ago.
  ('c2000000-0000-4000-8000-00000000000e', 'c0000000-0000-4000-8000-000000000001', 'Floor',
   now() - interval '1 hour', now() + interval '3 hours', 'c1000000-0000-4000-8000-000000000002', now());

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

-- Who holds a shift right now.
create function pg_temp.holder(shift_id uuid)
returns uuid
language sql
as $$ select member_id from public.shifts where id = shift_id $$;

do $$
declare
  ana constant uuid := 'c1000000-0000-4000-8000-000000000001';
  ben constant uuid := 'c1000000-0000-4000-8000-000000000002';
  cal constant uuid := 'c1000000-0000-4000-8000-000000000003';
  ana_token constant uuid := 'c1000000-0000-4000-8000-0000000000a1';
  ben_token constant uuid := 'c1000000-0000-4000-8000-0000000000b2';
  cal_token constant uuid := 'c1000000-0000-4000-8000-0000000000c3';
  team constant uuid := 'c0000000-0000-4000-8000-000000000001';
  manager_token constant uuid := 'c0000000-0000-4000-8000-0000000000aa';
  shift_a constant uuid := 'c2000000-0000-4000-8000-00000000000a';
  shift_b constant uuid := 'c2000000-0000-4000-8000-00000000000b';
  shift_c constant uuid := 'c2000000-0000-4000-8000-00000000000c';
  swap_id uuid;
  second_swap uuid;
begin
  -- ---- Requests that must be refused ----------------------
  perform pg_temp.expect_error('blank reason',
    format('select public.request_swap(%L, %L, %L, %L)', ana_token, shift_a, shift_b, '  '),
    'Give a reason for the swap');
  perform pg_temp.expect_error('offering a shift that is not yours',
    format('select public.request_swap(%L, %L, %L, %L)', ana_token, shift_b, shift_c, 'Exam'),
    'That shift is not yours');
  perform pg_temp.expect_error('offering a draft shift',
    format('select public.request_swap(%L, %L, %L, %L)', ana_token, 'c2000000-0000-4000-8000-00000000000d', shift_b, 'Exam'),
    'Only published shifts can be swapped');
  perform pg_temp.expect_error('asking for a shift that has started',
    format('select public.request_swap(%L, %L, %L, %L)', ana_token, shift_a, 'c2000000-0000-4000-8000-00000000000e', 'Exam'),
    'That shift has already started');
  perform pg_temp.expect_error('unknown member link',
    format('select public.request_swap(%L, %L, %L, %L)', '00000000-0000-4000-8000-000000000000', shift_a, shift_b, 'Exam'),
    'Member not found');

  -- ---- AC 1: a valid request is saved as pending ----------
  swap_id := public.request_swap(ana_token, shift_a, shift_b, 'Exam that morning');
  assert (select status from public.shift_swaps where id = swap_id) = 'pending_teammate',
    'FAILED: AC 1, new request should be pending_teammate';
  assert pg_temp.holder(shift_a) = ana and pg_temp.holder(shift_b) = ben,
    'FAILED: AC 4, requesting must not change the shifts';

  perform pg_temp.expect_error('a shift can only be in one open request',
    format('select public.request_swap(%L, %L, %L, %L)', ana_token, shift_a, shift_c, 'Exam'),
    'already in a swap request');

  -- ---- AC 4: the manager can't go first --------------------
  perform pg_temp.expect_error('manager approving before the teammate',
    format('select public.decide_swap(%L, %L, %L, true)', team, manager_token, swap_id),
    'The teammate has not approved this swap yet');
  assert pg_temp.holder(shift_a) = ana and pg_temp.holder(shift_b) = ben,
    'FAILED: AC 4, a refused manager approval must not change the shifts';

  -- Only the teammate who was asked can answer.
  perform pg_temp.expect_error('a third member answering',
    format('select public.answer_swap(%L, %L, true)', cal_token, swap_id),
    'no longer waiting for you');
  perform pg_temp.expect_error('the requester answering their own request',
    format('select public.answer_swap(%L, %L, true)', ana_token, swap_id),
    'no longer waiting for you');

  -- ---- AC 2: teammate approves, schedule unchanged ---------
  assert public.answer_swap(ben_token, swap_id, true) = 'pending_manager',
    'FAILED: AC 2, teammate approval should move the request to pending_manager';
  assert (select teammate_responded_at is not null from public.shift_swaps where id = swap_id),
    'FAILED: AC 2, teammate approval should be recorded';
  assert pg_temp.holder(shift_a) = ana and pg_temp.holder(shift_b) = ben,
    'FAILED: AC 2/AC 4, teammate approval must not change the shifts';

  perform pg_temp.expect_error('answering twice',
    format('select public.answer_swap(%L, %L, true)', ben_token, swap_id),
    'no longer waiting for you');
  perform pg_temp.expect_error('approving with a wrong manager token',
    format('select public.decide_swap(%L, %L, %L, true)', team, '00000000-0000-4000-8000-000000000000', swap_id),
    'Team not found');
  assert pg_temp.holder(shift_a) = ana and pg_temp.holder(shift_b) = ben,
    'FAILED: AC 4, a wrong manager token must not change the shifts';

  -- ---- AC 3: manager approves, shifts swap -----------------
  perform public.decide_swap(team, manager_token, swap_id, true);
  assert (select status from public.shift_swaps where id = swap_id) = 'approved',
    'FAILED: AC 3, manager approval should mark the request approved';
  assert pg_temp.holder(shift_a) = ben and pg_temp.holder(shift_b) = ana,
    'FAILED: AC 3, manager approval should swap the two shifts';

  perform pg_temp.expect_error('deciding a finished request again',
    format('select public.decide_swap(%L, %L, %L, true)', team, manager_token, swap_id),
    'This swap request is no longer open');

  -- ---- Declines leave the schedule alone -------------------
  -- Ben now holds shift A; he asks Cal for shift C, Cal says no.
  second_swap := public.request_swap(ben_token, shift_a, shift_c, 'Childcare');
  assert public.answer_swap(cal_token, second_swap, false) = 'declined',
    'FAILED: a teammate decline should mark the request declined';
  assert pg_temp.holder(shift_a) = ben and pg_temp.holder(shift_c) = cal,
    'FAILED: a declined request must not change the shifts';

  -- ---- Reassigning a shift cancels its open swap -----------
  second_swap := public.request_swap(ben_token, shift_a, shift_c, 'Childcare');
  perform public.answer_swap(cal_token, second_swap, true);
  perform public.assign_shift(team, manager_token, shift_c, ana);
  assert (select status from public.shift_swaps where id = second_swap) = 'cancelled',
    'FAILED: reassigning a shift should cancel the open swap it is in';
  perform pg_temp.expect_error('approving a cancelled request',
    format('select public.decide_swap(%L, %L, %L, true)', team, manager_token, second_swap),
    'This swap request is no longer open');
  assert pg_temp.holder(shift_a) = ben,
    'FAILED: a cancelled request must not change the shifts';

  -- ---- The app's public key can call these, not the table --
  assert has_function_privilege('anon', 'public.request_swap(uuid, uuid, uuid, text)', 'execute')
     and has_function_privilege('anon', 'public.answer_swap(uuid, uuid, boolean)', 'execute')
     and has_function_privilege('anon', 'public.decide_swap(uuid, uuid, uuid, boolean)', 'execute'),
    'FAILED: the app must be able to call the swap functions';
  assert not has_table_privilege('anon', 'public.shift_swaps', 'select')
     and not has_table_privilege('anon', 'public.shifts', 'update'),
    'FAILED: the app must not read or change the tables directly';

  raise notice 'PB-06 shift swap tests: all checks passed';
end;
$$;

rollback;
