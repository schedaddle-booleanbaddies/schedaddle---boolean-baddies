-- =========================================================
-- SCHEDADDLE PB-18 / PB-19 database tests
-- Removing a member; demotions cancel the invite code (027)
--
--   - only a signed-in admin can remove, never themselves,
--     and only members of their own team
--   - a removed member's shifts stay as open shifts, their
--     announcements stay, their booking links go
--   - removing an admin or manager gives the team a new
--     manager link and cancels the live invite code
--   - demoting an admin or manager to member cancels it too
--
-- Run against a database with migrations 001-027 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb18_remove_members_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- Team A: Ada (admin, signed in), Ned (admin, never signed in),
-- Max (manager), Mia and Moe (members). Team B: Bea.
insert into public.teams (id, name, manager_token)
values
  ('d7000000-0000-4000-8000-00000000000a', 'Removal team', 'd7000000-0000-4000-8000-0000000000aa'),
  ('d7000000-0000-4000-8000-00000000000b', 'Other team', 'd7000000-0000-4000-8000-0000000000bb');

insert into public.team_members (id, team_id, display_name, role, member_token, account_key)
values
  ('d7100000-0000-4000-8000-000000000001', 'd7000000-0000-4000-8000-00000000000a', 'Ada', 'admin', 'd7100000-0000-4000-8000-0000000000a1', repeat('a', 64)),
  ('d7100000-0000-4000-8000-000000000002', 'd7000000-0000-4000-8000-00000000000a', 'Ned', 'admin', 'd7100000-0000-4000-8000-0000000000a2', null),
  ('d7100000-0000-4000-8000-000000000003', 'd7000000-0000-4000-8000-00000000000a', 'Max', 'manager', 'd7100000-0000-4000-8000-0000000000a3', repeat('b', 64)),
  ('d7100000-0000-4000-8000-000000000004', 'd7000000-0000-4000-8000-00000000000a', 'Mia', 'member', 'd7100000-0000-4000-8000-0000000000a4', repeat('c', 64)),
  ('d7100000-0000-4000-8000-000000000005', 'd7000000-0000-4000-8000-00000000000a', 'Moe', 'member', 'd7100000-0000-4000-8000-0000000000a5', repeat('d', 64)),
  ('d7100000-0000-4000-8000-000000000006', 'd7000000-0000-4000-8000-00000000000b', 'Bea', 'member', 'd7100000-0000-4000-8000-0000000000b6', repeat('e', 64));

-- Mia's things: a published shift, saved hours, a booking link with a
-- booking, and an announcement.
insert into public.shifts (id, team_id, member_id, position, starts_at, ends_at, published_at)
values ('d7200000-0000-4000-8000-000000000001', 'd7000000-0000-4000-8000-00000000000a', 'd7100000-0000-4000-8000-000000000004', 'Desk', now() + interval '1 day', now() + interval '1 day 4 hours', now());
insert into public.member_weekly_availability (member_id, weekday, start_minute, end_minute)
values ('d7100000-0000-4000-8000-000000000004', 1, 540, 1020);
insert into public.booking_links (id, member_id, handle, slug, name, duration_minutes)
values ('d7300000-0000-4000-8000-000000000001', 'd7100000-0000-4000-8000-000000000004', 'pb18-mia', 'chat', 'Chat', 30);
insert into public.bookings (link_id, starts_at, ends_at, guest_name, guest_email)
values ('d7300000-0000-4000-8000-000000000001', now() + interval '2 days', now() + interval '2 days 30 minutes', 'Guest', 'guest@example.com');
insert into public.team_announcements (id, team_id, member_id, body)
values ('d7400000-0000-4000-8000-000000000001', 'd7000000-0000-4000-8000-00000000000a', 'd7100000-0000-4000-8000-000000000004', 'Mia was here');

-- A live invite code for team A.
insert into public.team_invite_codes (code, team_id, created_by_member_id, expires_at)
values ('REMOV-ABCD-EFGH', 'd7000000-0000-4000-8000-00000000000a', 'd7100000-0000-4000-8000-000000000003', now() + interval '7 days');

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

create function pg_temp.remove(by_id text, by_token text, target text)
returns text
language sql
as $$ select format('select public.remove_team_member(%L, %L, %L)', by_id, by_token, target) $$;

create function pg_temp.code_live()
returns boolean
language sql
as $$ select revoked_at is null from public.team_invite_codes where code = 'REMOV-ABCD-EFGH' $$;

do $$
declare
  ada constant text := 'd7100000-0000-4000-8000-000000000001';
  ada_t constant text := 'd7100000-0000-4000-8000-0000000000a1';
  ned constant text := 'd7100000-0000-4000-8000-000000000002';
  ned_t constant text := 'd7100000-0000-4000-8000-0000000000a2';
  max_id constant text := 'd7100000-0000-4000-8000-000000000003';
  max_t constant text := 'd7100000-0000-4000-8000-0000000000a3';
  mia constant text := 'd7100000-0000-4000-8000-000000000004';
  moe constant text := 'd7100000-0000-4000-8000-000000000005';
  bea constant text := 'd7100000-0000-4000-8000-000000000006';
  old_manager_token uuid;
begin
  -- ---- Who may remove ---------------------------------------------
  perform pg_temp.expect_error('a manager removes someone', pg_temp.remove(max_id, max_t, mia), 'Only a team admin can remove members');
  perform pg_temp.expect_error('an admin who never signed in removes someone', pg_temp.remove(ned, ned_t, mia), 'Only a team admin can remove members');
  perform pg_temp.expect_error('an admin removes themselves', pg_temp.remove(ada, ada_t, ada), 'You can''t remove yourself');
  perform pg_temp.expect_error('an admin removes someone on another team', pg_temp.remove(ada, ada_t, bea), 'Member is not on this team');
  perform pg_temp.expect_error('wrong token', pg_temp.remove(ada, max_t, mia), 'Member not found');
  assert (select count(*) from public.team_members where id::text in (mia, bea)) = 2,
    'FAILED: refused removals must not remove anyone';

  -- ---- Removing a member -------------------------------------------
  old_manager_token := (select manager_token from public.teams where id = 'd7000000-0000-4000-8000-00000000000a');
  perform public.remove_team_member(ada::uuid, ada_t::uuid, mia::uuid);
  assert not exists (select 1 from public.team_members where id::text = mia),
    'FAILED: the member should be removed';
  assert (select member_id is null from public.shifts where id = 'd7200000-0000-4000-8000-000000000001'),
    'FAILED: their shift should stay on the schedule as an open shift';
  assert exists (select 1 from public.team_announcements where id = 'd7400000-0000-4000-8000-000000000001'),
    'FAILED: their announcement should stay';
  assert not exists (select 1 from public.booking_links where id = 'd7300000-0000-4000-8000-000000000001')
     and not exists (select 1 from public.member_weekly_availability where member_id::text = mia),
    'FAILED: their booking link and saved hours should go';
  assert (select manager_token from public.teams where id = 'd7000000-0000-4000-8000-00000000000a') = old_manager_token
     and pg_temp.code_live(),
    'FAILED: removing a plain member should leave the manager link and invite code alone';

  -- ---- Removing a manager cancels the link and the code ------------
  perform public.remove_team_member(ada::uuid, ada_t::uuid, max_id::uuid);
  assert (select manager_token from public.teams where id = 'd7000000-0000-4000-8000-00000000000a') <> old_manager_token,
    'FAILED: removing a manager should give the team a new manager link';
  assert not pg_temp.code_live(),
    'FAILED: removing a manager should cancel the live invite code';

  -- ---- Another admin can be removed while one remains ---------------
  perform public.remove_team_member(ada::uuid, ada_t::uuid, ned::uuid);
  assert (select count(*) from public.team_members where team_id = 'd7000000-0000-4000-8000-00000000000a' and role = 'admin') = 1,
    'FAILED: one admin should remain';

  -- ---- Demoting a manager cancels a live code (027's set_member_role)
  update public.team_invite_codes set revoked_at = null where code = 'REMOV-ABCD-EFGH';
  perform public.set_member_role(ada::uuid, ada_t::uuid, moe::uuid, 'manager');
  assert pg_temp.code_live(), 'FAILED: promoting someone should not cancel the code';
  perform public.set_member_role(ada::uuid, ada_t::uuid, moe::uuid, 'member');
  assert not pg_temp.code_live(), 'FAILED: demoting a manager to member should cancel the live invite code';

  -- ---- The app's key can call it, not the tables ---------------------
  assert has_function_privilege('anon', 'public.remove_team_member(uuid, uuid, uuid)', 'execute'),
    'FAILED: the app must be able to call remove_team_member';
  assert not has_table_privilege('anon', 'public.team_members', 'delete'),
    'FAILED: the app must not delete members directly';

  raise notice 'PB-18 remove members tests: all checks passed';
end;
$$;

rollback;
