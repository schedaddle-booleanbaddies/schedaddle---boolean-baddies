-- =========================================================
-- SCHEDADDLE PB-18 database tests
-- Team roles and permissions
--
-- Checks the rules that live in SQL, which the TypeScript
-- tests can't reach:
--
--   AC 1  a signed-in account creates a team and becomes its
--         admin; names, descriptions and keys are checked
--   AC 2  an account sees its own teams, newest first, and
--         a member sees their team with everyone's role
--   AC 3  admins and managers open the schedule, members
--         can't; only admins change roles
--   - a team always keeps at least one admin, including an
--     admin stepping down
--   - taking manager powers away changes the schedule link
--   - each account creates or joins at most 10 teams a day
--     and is on at most 50
--   - a member ID with someone else's token is refused
--   - nothing returns an account key, and only an account's
--     own key returns its member tokens
--   - the manager's member links leave out signed-in members
--   - the tables refuse unknown roles and malformed keys
--   - the app's key can call the functions, not the tables
--     or the helpers
--
-- Run against a database with migrations 001-018 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb18_team_roles_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- Team A: Zoe (admin), Yan (manager), Ana and Bo (members).
-- Zoe and Ana have signed in; Yan and Bo haven't. Team B: Cal
-- (admin, signed in). The names sort the other way round from
-- the roles, so the role order can be checked.
insert into public.teams (id, name, manager_token, created_at)
values
  ('e0000000-0000-4000-8000-00000000000a', 'Roles team A', 'e0000000-0000-4000-8000-0000000000aa', now() - interval '30 days'),
  ('e0000000-0000-4000-8000-00000000000b', 'Roles team B', 'e0000000-0000-4000-8000-0000000000bb', now() - interval '30 days');

insert into public.team_members (id, team_id, display_name, title, role, member_token, account_key, created_at)
values
  ('e1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-00000000000a', 'Zoe', 'Charge Nurse', 'admin',
   'e1000000-0000-4000-8000-0000000000a1', repeat('a', 64), now() - interval '30 days'),
  ('e1000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-00000000000a', 'Yan', 'Manager', 'manager',
   'e1000000-0000-4000-8000-0000000000b2', null, now() - interval '20 days'),
  ('e1000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-00000000000a', 'Ana', 'RN', 'member',
   'e1000000-0000-4000-8000-0000000000c3', repeat('c', 64), now() - interval '10 days'),
  ('e1000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-00000000000a', 'Bo', null, 'member',
   'e1000000-0000-4000-8000-0000000000d4', null, now() - interval '10 days'),
  ('e1000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-00000000000b', 'Cal', null, 'admin',
   'e1000000-0000-4000-8000-0000000000e5', repeat('e', 64), now() - interval '30 days');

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

-- One text value from each element of a JSON array, in order.
create function pg_temp.pluck(items jsonb, field text)
returns text[]
language sql
as $$
  select coalesce(array_agg(item ->> field order by ord), '{}')
  from jsonb_array_elements(items) with ordinality as x(item, ord)
$$;

-- The team's manager token right now.
create function pg_temp.manager_token_of(team uuid)
returns uuid
language sql
as $$ select manager_token from public.teams where id = team $$;

do $$
declare
  team_a constant uuid := 'e0000000-0000-4000-8000-00000000000a';
  team_b constant uuid := 'e0000000-0000-4000-8000-00000000000b';
  team_a_manager_token constant uuid := 'e0000000-0000-4000-8000-0000000000aa';
  zoe constant uuid := 'e1000000-0000-4000-8000-000000000001';
  zoe_token constant uuid := 'e1000000-0000-4000-8000-0000000000a1';
  zoe_key constant text := repeat('a', 64);
  yan constant uuid := 'e1000000-0000-4000-8000-000000000002';
  yan_token constant uuid := 'e1000000-0000-4000-8000-0000000000b2';
  ana constant uuid := 'e1000000-0000-4000-8000-000000000003';
  ana_token constant uuid := 'e1000000-0000-4000-8000-0000000000c3';
  ana_key constant text := repeat('c', 64);
  bo constant uuid := 'e1000000-0000-4000-8000-000000000004';
  cal constant uuid := 'e1000000-0000-4000-8000-000000000005';
  cal_token constant uuid := 'e1000000-0000-4000-8000-0000000000e5';
  ray_key constant text := repeat('9', 64);
  nobody_key constant text := repeat('f', 64);
  a_week constant text := format('%L, %L', now(), now() + interval '7 days');
  created jsonb;
  new_team uuid;
  new_member uuid;
  mine jsonb;
  overview jsonb;
  link jsonb;
  token_now uuid;
  i integer;
begin
  -- ---- AC 1: create a team, and become its admin -------------
  created := public.create_team(zoe_key, '  Night Shift  ', E'  Weekend nights\n', '  Zoe Ward  ');
  new_team := (created ->> 'team_id')::uuid;
  new_member := (created ->> 'member_id')::uuid;
  assert (select name = 'Night Shift' and description = 'Weekend nights' and time_zone = 'America/Los_Angeles'
          from public.teams where id = new_team),
    format('FAILED: AC 1, the team should be saved trimmed with the default time zone, got %s', created);
  assert (select team_id = new_team and role = 'admin' and account_key = zoe_key and display_name = 'Zoe Ward'
          from public.team_members where id = new_member),
    'FAILED: AC 1, the creator should be the new team''s admin, linked to their account';
  assert (select count(*) from public.team_members where team_id = new_team) = 1,
    'FAILED: AC 1, a new team has only its creator';
  assert not (created::text like '%token%'),
    'FAILED: create_team must not return tokens';
  assert public.get_schedule_link(new_member, (select member_token from public.team_members where id = new_member))
         ->> 'team_id' = new_team::text,
    'FAILED: AC 1, the creator should be able to open the new team''s schedule';

  -- A blank description is no description.
  created := public.create_team(zoe_key, 'Day Shift', E' \t ', 'Zoe Ward');
  assert (select description is null from public.teams where id = (created ->> 'team_id')::uuid),
    'FAILED: a whitespace-only description should be saved as none';

  -- The limits are inclusive; a long name is cut to 80 characters.
  created := public.create_team(repeat('b', 64), repeat('n', 80), repeat('d', 280), repeat('z', 100));
  assert (select char_length(display_name) = 80 from public.team_members where id = (created ->> 'member_id')::uuid),
    'FAILED: a long display name should be cut to 80 characters';

  -- ---- AC 1: names, descriptions and keys are checked ---------
  perform pg_temp.expect_error('blank team name',
    format('select public.create_team(%L, %L, null, %L)', zoe_key, '   ', 'Zoe'), 'Give the team a name');
  perform pg_temp.expect_error('whitespace-only team name',
    format('select public.create_team(%L, %L, null, %L)', zoe_key, E'\t\n', 'Zoe'), 'Give the team a name');
  perform pg_temp.expect_error('no team name',
    format('select public.create_team(%L, null, null, %L)', zoe_key, 'Zoe'), 'Give the team a name');
  perform pg_temp.expect_error('team name over 80 characters',
    format('select public.create_team(%L, %L, null, %L)', zoe_key, repeat('n', 81), 'Zoe'), 'Team names can be up to 80 characters');
  perform pg_temp.expect_error('description over 280 characters',
    format('select public.create_team(%L, %L, %L, %L)', zoe_key, 'Team', repeat('d', 281), 'Zoe'), 'Descriptions can be up to 280 characters');
  perform pg_temp.expect_error('no display name',
    format('select public.create_team(%L, %L)', zoe_key, 'Team'), 'Add your name before creating a team');
  perform pg_temp.expect_error('blank display name',
    format('select public.create_team(%L, %L, null, %L)', zoe_key, 'Team', E' \n '), 'Add your name before creating a team');
  perform pg_temp.expect_error('no account key',
    format('select public.create_team(null, %L, null, %L)', 'Team', 'Zoe'), 'Sign in again to continue');
  perform pg_temp.expect_error('short account key',
    format('select public.create_team(%L, %L, null, %L)', repeat('a', 63), 'Team', 'Zoe'), 'Sign in again to continue');
  perform pg_temp.expect_error('upper-case account key',
    format('select public.create_team(%L, %L, null, %L)', repeat('A', 64), 'Team', 'Zoe'), 'Sign in again to continue');
  perform pg_temp.expect_error('account key with a line break',
    format('select public.create_team(%L, %L, null, %L)', repeat('a', 64) || E'\n', 'Team', 'Zoe'), 'Sign in again to continue');
  perform pg_temp.expect_error('account key that isn''t hex',
    format('select public.create_team(%L, %L, null, %L)', repeat('g', 64), 'Team', 'Zoe'), 'Sign in again to continue');

  -- ---- At most 10 new teams a day, and 50 in all ----------------
  for i in 1..10 loop
    perform public.create_team(ray_key, 'Ray team ' || i, null, 'Ray');
  end loop;
  perform pg_temp.expect_error('eleventh team in a day',
    format('select public.create_team(%L, %L, null, %L)', ray_key, 'Ray team 11', 'Ray'), 'too many teams today');
  -- Memberships from before today don't count towards the day.
  update public.team_members set created_at = now() - interval '2 days' where account_key = ray_key;
  perform public.create_team(ray_key, 'Ray team 11', null, 'Ray');
  with old_teams as (
    insert into public.teams (name)
    select 'Ray old team ' || g from generate_series(1, 39) g
    returning id
  )
  insert into public.team_members (team_id, display_name, account_key, created_at)
  select id, 'Ray', ray_key, now() - interval '30 days' from old_teams;
  perform pg_temp.expect_error('fifty-first team',
    format('select public.create_team(%L, %L, null, %L)', ray_key, 'Ray team 51', 'Ray'), 'You can be on at most 50 teams');

  -- ---- AC 2: an account's teams, newest first ------------------
  -- Night Shift and Day Shift were made in this transaction, so
  -- they share a time and fall back to name order.
  mine := public.get_my_teams(zoe_key) -> 'teams';
  assert pg_temp.pluck(mine, 'team_name') = '{"Day Shift","Night Shift","Roles team A"}',
    format('FAILED: AC 2, teams should be newest first, then by name, got %s', mine);
  assert (select t = jsonb_build_object(
            'team_id', team_a, 'team_name', 'Roles team A', 'member_id', zoe, 'member_token', zoe_token,
            'role', 'admin', 'title', 'Charge Nurse', 'display_name', 'Zoe', 'joined_at', t -> 'joined_at')
          from jsonb_array_elements(mine) t where t ->> 'team_id' = team_a::text),
    format('FAILED: AC 2, a membership should carry its team, role and token, got %s', mine);
  assert pg_temp.pluck(public.get_my_teams(ana_key) -> 'teams', 'member_token') = array[ana_token::text],
    'FAILED: an account should only get its own member tokens';
  assert public.get_my_teams(nobody_key) = '{"teams": []}'::jsonb,
    'FAILED: an account on no team should see no teams';
  assert position(zoe_key in mine::text) = 0,
    'FAILED: get_my_teams must not return the account key';
  perform pg_temp.expect_error('my teams without a key',
    'select public.get_my_teams(null)', 'Sign in again to continue');

  -- ---- AC 2: the team, with everyone's role ---------------------
  overview := public.get_team_overview(ana, ana_token);
  assert overview -> 'team' ->> 'id' = team_a::text and overview -> 'team' ->> 'name' = 'Roles team A'
     and overview -> 'team' ? 'description' and overview -> 'team' ->> 'time_zone' = 'America/Los_Angeles'
     and overview -> 'team' ->> 'created_at' is not null,
    format('FAILED: AC 2, the overview should describe the team, got %s', overview -> 'team');
  assert overview -> 'me' = jsonb_build_object('id', ana, 'role', 'member'),
    format('FAILED: AC 2, the overview should give the member''s own role, got %s', overview -> 'me');
  assert pg_temp.pluck(overview -> 'members', 'display_name') = '{Zoe,Yan,Ana,Bo}'
     and pg_temp.pluck(overview -> 'members', 'role') = '{admin,manager,member,member}',
    format('FAILED: AC 2, members should be admins, managers, then members, by name, got %s', overview -> 'members');
  assert pg_temp.pluck(overview -> 'members', 'is_me') = '{false,false,true,false}'
     and pg_temp.pluck(overview -> 'members', 'signed_in') = '{true,false,true,false}',
    format('FAILED: AC 2, is_me and signed_in are wrong, got %s', overview -> 'members');
  assert pg_temp.pluck(overview -> 'members', 'title') = array['Charge Nurse', 'Manager', 'RN', null]
     and (select bool_and(m ? 'joined_at') from jsonb_array_elements(overview -> 'members') m),
    format('FAILED: AC 2, members should carry their title and when they joined, got %s', overview -> 'members');
  assert not (overview::text like '%token%') and not (overview::text like '%account%')
     and position(zoe_key in overview::text) = 0 and position(ana_key in overview::text) = 0
     and position(zoe_token::text in overview::text) = 0 and position(team_a_manager_token::text in overview::text) = 0,
    'FAILED: the overview must not return tokens or account keys';
  assert pg_temp.pluck(public.get_team_overview(cal, cal_token) -> 'members', 'display_name') = '{Cal}',
    'FAILED: team B''s overview must not show team A''s members';
  assert public.get_team_overview(zoe, zoe_token) -> 'me' ->> 'role' = 'admin',
    'FAILED: AC 2, an admin''s overview should say so';

  -- ---- Someone else's token is refused --------------------------
  perform pg_temp.expect_error('overview with another member''s token',
    format('select public.get_team_overview(%L, %L)', zoe, ana_token), 'Member not found');
  perform pg_temp.expect_error('overview with another team''s token',
    format('select public.get_team_overview(%L, %L)', zoe, cal_token), 'Member not found');
  perform pg_temp.expect_error('overview without a member',
    format('select public.get_team_overview(null, %L)', zoe_token), 'Member not found');
  perform pg_temp.expect_error('overview without a token',
    format('select public.get_team_overview(%L, null)', zoe), 'Member not found');
  perform pg_temp.expect_error('schedule link with another member''s token',
    format('select public.get_schedule_link(%L, %L)', ana, zoe_token), 'Member not found');
  perform pg_temp.expect_error('role change with another member''s token',
    format('select public.set_member_role(%L, %L, %L, %L)', zoe, ana_token, ana, 'manager'), 'Member not found');

  -- ---- AC 3: who opens the schedule ------------------------------
  link := public.get_schedule_link(zoe, zoe_token);
  assert link = jsonb_build_object('team_id', team_a, 'manager_token', team_a_manager_token),
    format('FAILED: AC 3, an admin should get the schedule link, got %s', link);
  assert public.get_schedule_link(yan, yan_token) = link,
    'FAILED: AC 3, a manager should get the schedule link';
  perform pg_temp.expect_error('a member opens the schedule',
    format('select public.get_schedule_link(%L, %L)', ana, ana_token), 'Only a team admin or manager can open the schedule');
  perform public.get_team_schedule(team_a, (link ->> 'manager_token')::uuid, now(), now() + interval '7 days');

  -- ---- AC 3: only an admin changes roles -------------------------
  perform pg_temp.expect_error('a manager changes a role',
    format('select public.set_member_role(%L, %L, %L, %L)', yan, yan_token, ana, 'manager'), 'Only a team admin can change roles');
  perform pg_temp.expect_error('a member makes themselves admin',
    format('select public.set_member_role(%L, %L, %L, %L)', ana, ana_token, ana, 'admin'), 'Only a team admin can change roles');
  perform pg_temp.expect_error('an unknown role',
    format('select public.set_member_role(%L, %L, %L, %L)', zoe, zoe_token, ana, 'owner'), 'Choose admin, manager or member');
  perform pg_temp.expect_error('no role',
    format('select public.set_member_role(%L, %L, %L, null)', zoe, zoe_token, ana), 'Choose admin, manager or member');
  perform pg_temp.expect_error('a member of another team',
    format('select public.set_member_role(%L, %L, %L, %L)', zoe, zoe_token, cal, 'member'), 'Member is not on this team');
  perform pg_temp.expect_error('another team''s admin',
    format('select public.set_member_role(%L, %L, %L, %L)', cal, cal_token, ana, 'admin'), 'Member is not on this team');
  perform pg_temp.expect_error('no member',
    format('select public.set_member_role(%L, %L, null, %L)', zoe, zoe_token, 'member'), 'Member is not on this team');
  perform pg_temp.expect_error('an unknown member',
    format('select public.set_member_role(%L, %L, %L, %L)', zoe, zoe_token, '00000000-0000-4000-8000-000000000000', 'member'),
    'Member is not on this team');
  assert (select role from public.team_members where id = ana) = 'member',
    'FAILED: AC 3, refused role changes must leave the role as it was';

  -- ---- The last admin stays ---------------------------------------
  perform pg_temp.expect_error('the only admin steps down',
    format('select public.set_member_role(%L, %L, %L, %L)', zoe, zoe_token, zoe, 'member'), 'A team needs at least one admin');
  perform pg_temp.expect_error('the only admin becomes a manager',
    format('select public.set_member_role(%L, %L, %L, %L)', zoe, zoe_token, zoe, 'manager'), 'Make someone else an admin first');

  -- The same role again changes nothing, not even the link.
  perform public.set_member_role(zoe, zoe_token, zoe, 'admin');
  perform public.set_member_role(zoe, zoe_token, yan, 'manager');
  assert pg_temp.manager_token_of(team_a) = team_a_manager_token,
    'FAILED: setting the role someone already has must not change the schedule link';

  -- ---- AC 3: a promotion opens the schedule ------------------------
  perform public.set_member_role(zoe, zoe_token, ana, 'manager');
  assert public.get_schedule_link(ana, ana_token) = link,
    'FAILED: AC 3, a member made manager should get the schedule link';
  perform public.set_member_role(zoe, zoe_token, ana, 'admin');
  assert public.get_team_overview(ana, ana_token) -> 'me' ->> 'role' = 'admin',
    'FAILED: AC 3, a manager made admin should be an admin';

  -- With a second admin, Zoe can step down. Admin to manager
  -- keeps the schedule powers, so the link stays.
  perform public.set_member_role(zoe, zoe_token, zoe, 'manager');
  assert pg_temp.manager_token_of(team_a) = team_a_manager_token,
    'FAILED: admin to manager must not change the schedule link';
  perform pg_temp.expect_error('a former admin changes a role',
    format('select public.set_member_role(%L, %L, %L, %L)', zoe, zoe_token, bo, 'manager'), 'Only a team admin can change roles');
  perform pg_temp.expect_error('the new only admin steps down',
    format('select public.set_member_role(%L, %L, %L, %L)', ana, ana_token, ana, 'member'), 'A team needs at least one admin');

  -- ---- Losing manager powers changes the schedule link ---------------
  perform public.set_member_role(ana, ana_token, yan, 'member');
  token_now := pg_temp.manager_token_of(team_a);
  assert token_now <> team_a_manager_token,
    'FAILED: manager to member should change the schedule link';
  perform pg_temp.expect_error('the old schedule link after a demotion',
    format('select public.get_team_schedule(%L, %L, %s)', team_a, team_a_manager_token, a_week), 'Team not found');
  perform pg_temp.expect_error('a demoted manager opens the schedule',
    format('select public.get_schedule_link(%L, %L)', yan, yan_token), 'Only a team admin or manager can open the schedule');
  assert public.get_schedule_link(ana, ana_token) ->> 'manager_token' = token_now::text
     and public.get_schedule_link(zoe, zoe_token) ->> 'manager_token' = token_now::text,
    'FAILED: the remaining admins and managers should get the new link';
  perform public.get_team_schedule(team_a, token_now, now(), now() + interval '7 days');

  -- Admin to member too. Zoe is made admin again first.
  perform public.set_member_role(ana, ana_token, zoe, 'admin');
  perform public.set_member_role(zoe, zoe_token, ana, 'member');
  assert pg_temp.manager_token_of(team_a) not in (team_a_manager_token, token_now),
    'FAILED: admin to member should change the schedule link';
  assert pg_temp.manager_token_of(team_b) = 'e0000000-0000-4000-8000-0000000000bb',
    'FAILED: role changes must not touch another team''s link';

  -- ---- The manager's member links leave out signed-in members ------
  assert pg_temp.pluck(public.get_member_links(team_a, pg_temp.manager_token_of(team_a)), 'display_name') = '{Bo,Yan}',
    'FAILED: member links should only list members who haven''t signed in';
  assert position(ana_token::text in public.get_member_links(team_a, pg_temp.manager_token_of(team_a))::text) = 0
     and position(zoe_token::text in public.get_member_links(team_a, pg_temp.manager_token_of(team_a))::text) = 0,
    'FAILED: member links must not hand out a signed-in member''s token';
  perform pg_temp.expect_error('member links with an old link',
    format('select public.get_member_links(%L, %L)', team_a, team_a_manager_token), 'Team not found');

  -- ---- The tables check roles, keys and descriptions -----------------
  assert (select role from public.team_members where id = cal) = 'admin',
    'FAILED: the table should accept the admin role';
  perform pg_temp.expect_error('table refuses an unknown role',
    format('update public.team_members set role = %L where id = %L', 'owner', bo), 'team_members_role_valid');
  perform pg_temp.expect_error('table refuses a malformed account key',
    format('update public.team_members set account_key = %L where id = %L', repeat('A', 64), bo), 'team_members_account_key_valid');
  perform pg_temp.expect_error('an account is on a team once',
    format('update public.team_members set account_key = %L where id = %L', zoe_key, bo), 'team_members_team_id_account_key_key');
  perform pg_temp.expect_error('table refuses a whitespace-only description',
    format('update public.teams set description = %L where id = %L', E' \t\n', team_b), 'teams_description_valid');
  perform pg_temp.expect_error('table refuses a description over 280 characters',
    format('update public.teams set description = %L where id = %L', repeat('d', 281), team_b), 'teams_description_valid');

  -- ---- The app's public key can call these, not the tables -----------
  assert has_function_privilege('anon', 'public.create_team(text, text, text, text)', 'execute')
     and has_function_privilege('anon', 'public.get_my_teams(text)', 'execute')
     and has_function_privilege('anon', 'public.get_team_overview(uuid, uuid)', 'execute')
     and has_function_privilege('anon', 'public.set_member_role(uuid, uuid, uuid, text)', 'execute')
     and has_function_privilege('anon', 'public.get_schedule_link(uuid, uuid)', 'execute')
     and has_function_privilege('anon', 'public.get_member_links(uuid, uuid)', 'execute'),
    'FAILED: the app must be able to call the team functions';
  assert not has_table_privilege('anon', 'public.teams', 'select')
     and not has_table_privilege('anon', 'public.teams', 'insert')
     and not has_table_privilege('anon', 'public.team_members', 'select')
     and not has_table_privilege('anon', 'public.team_members', 'insert')
     and not has_table_privilege('anon', 'public.team_members', 'update'),
    'FAILED: the app must not read or write the team tables directly';
  assert not has_function_privilege('anon', 'public.pb18_member(uuid, uuid)', 'execute')
     and not has_function_privilege('anon', 'public.pb18_require_account(text)', 'execute')
     and not has_function_privilege('authenticated', 'public.pb18_member(uuid, uuid)', 'execute')
     and not has_function_privilege('authenticated', 'public.pb18_require_account(text)', 'execute'),
    'FAILED: the internal helpers must not be callable by the app';

  raise notice 'PB-18 team roles tests: all checks passed';
end;
$$;

rollback;
