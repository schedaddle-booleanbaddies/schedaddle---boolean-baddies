-- =========================================================
-- SCHEDADDLE PB-19 database tests
-- Invite members with a team code
--
-- Checks the rules that live in SQL, which the TypeScript
-- tests can't reach:
--
--   AC 1  a team's admins and managers get a code unique to
--         that team, the same one each time until it's
--         replaced
--   AC 2  a signed-in account that enters the code joins
--         the team as a member, whatever the case, spaces
--         or hyphens
--   AC 3  a blank, unknown, replaced or expired code is
--         refused with a message saying which, and nobody
--         joins
--   - members can't see or replace the code, nor can
--     admins and managers who never signed in (like the
--     demo seeds), and a member ID with someone else's
--     token is refused
--   - joining a team you're on just returns the membership
--   - codes start with the team's name and end with 8
--     characters drawn evenly from the 32 allowed
--   - at most 20 new codes per team in 24 hours, whoever
--     makes them
--   - joining counts towards create_team's 10 teams in 24
--     hours and 50 in all, and a team has at most 200
--     members, at most 50 of them new in 24 hours
--   - a new code that clashes with an old one tries again,
--     6 times in all, so no two teams share a code
--   - the table refuses malformed codes and a second live
--     code for a team
--   - the app's key can call the functions, not the table
--     or the helpers
--
-- Run against a database with migrations 001-019 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb19_team_invite_codes_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- Team A, "Scrum 1": Ada (admin), Mo (manager) and Mia
-- (member), all signed in, and Abe (manager), who never
-- signed in. Teams B to E have an admin each, signed in: B's
-- name has no letters or digits, C's is long and it has a
-- manager too, D is one short of full, and E is called
-- "Team", which is also the start of B's codes. Team F's
-- admin and manager never signed in, like the demo seeds.
-- Team G has had 50 new members today.
insert into public.teams (id, name)
values
  ('90000000-0000-4000-8000-00000000000a', 'Scrum 1'),
  ('90000000-0000-4000-8000-00000000000b', '!!!'),
  ('90000000-0000-4000-8000-00000000000c', 'Overnight Pharmacy Crew'),
  ('90000000-0000-4000-8000-00000000000d', 'Full House'),
  ('90000000-0000-4000-8000-00000000000e', 'Team'),
  ('90000000-0000-4000-8000-00000000000f', 'Demo Crew'),
  ('90000000-0000-4000-8000-000000000010', 'Busy Ward');

insert into public.team_members (id, team_id, display_name, role, member_token, account_key)
values
  ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-00000000000a', 'Ada', 'admin',
   '91000000-0000-4000-8000-0000000000a1', repeat('a', 64)),
  ('91000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-00000000000a', 'Mo', 'manager',
   '91000000-0000-4000-8000-0000000000b2', repeat('b', 64)),
  ('91000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-00000000000a', 'Mia', 'member',
   '91000000-0000-4000-8000-0000000000c3', repeat('c', 64)),
  ('91000000-0000-4000-8000-000000000004', '90000000-0000-4000-8000-00000000000b', 'Bea', 'admin',
   '91000000-0000-4000-8000-0000000000d4', repeat('d', 64)),
  ('91000000-0000-4000-8000-000000000005', '90000000-0000-4000-8000-00000000000c', 'Cy', 'admin',
   '91000000-0000-4000-8000-0000000000e5', repeat('e', 64)),
  ('91000000-0000-4000-8000-000000000006', '90000000-0000-4000-8000-00000000000d', 'Dot', 'admin',
   '91000000-0000-4000-8000-0000000000f6', repeat('f', 64)),
  ('91000000-0000-4000-8000-000000000007', '90000000-0000-4000-8000-00000000000e', 'Eve', 'admin',
   '91000000-0000-4000-8000-0000000000a7', repeat('0', 64)),
  ('91000000-0000-4000-8000-000000000008', '90000000-0000-4000-8000-00000000000a', 'Abe', 'manager',
   '91000000-0000-4000-8000-0000000000b8', null),
  ('91000000-0000-4000-8000-000000000009', '90000000-0000-4000-8000-00000000000c', 'Cal', 'manager',
   '91000000-0000-4000-8000-0000000000c9', repeat('ce', 32)),
  ('91000000-0000-4000-8000-00000000000a', '90000000-0000-4000-8000-00000000000f', 'Fay', 'admin',
   '91000000-0000-4000-8000-0000000000da', null),
  ('91000000-0000-4000-8000-00000000000b', '90000000-0000-4000-8000-00000000000f', 'Finn', 'manager',
   '91000000-0000-4000-8000-0000000000eb', null),
  ('91000000-0000-4000-8000-00000000000c', '90000000-0000-4000-8000-000000000010', 'Gil', 'admin',
   '91000000-0000-4000-8000-0000000000fc', repeat('ad', 32));

-- With Dot, team D has 199 members, 49 of them new today.
insert into public.team_members (team_id, display_name, created_at)
select '90000000-0000-4000-8000-00000000000d', 'Filler ' || g,
       case when g <= 150 then now() - interval '2 days' else now() end
from generate_series(1, 198) g;

-- With Gil, team G has had 50 new members today.
insert into public.team_members (team_id, display_name)
select '90000000-0000-4000-8000-000000000010', 'Newcomer ' || g
from generate_series(1, 49) g;

-- Counts draws from the stand-in random part near the end.
create temp sequence pb19_draws;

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

-- A call to join_team_with_code, as SQL text for expect_error.
create function pg_temp.join_sql(account_key text, code text, display_name text)
returns text
language sql
as $$ select format('select public.join_team_with_code(%L, %L, %L)', account_key, code, display_name) $$;

do $$
declare
  team_a constant uuid := '90000000-0000-4000-8000-00000000000a';
  team_b constant uuid := '90000000-0000-4000-8000-00000000000b';
  team_c constant uuid := '90000000-0000-4000-8000-00000000000c';
  team_d constant uuid := '90000000-0000-4000-8000-00000000000d';
  team_f constant uuid := '90000000-0000-4000-8000-00000000000f';
  team_g constant uuid := '90000000-0000-4000-8000-000000000010';
  ada constant uuid := '91000000-0000-4000-8000-000000000001';
  ada_token constant uuid := '91000000-0000-4000-8000-0000000000a1';
  ada_key constant text := repeat('a', 64);
  mo constant uuid := '91000000-0000-4000-8000-000000000002';
  mo_token constant uuid := '91000000-0000-4000-8000-0000000000b2';
  mia constant uuid := '91000000-0000-4000-8000-000000000003';
  mia_token constant uuid := '91000000-0000-4000-8000-0000000000c3';
  bea constant uuid := '91000000-0000-4000-8000-000000000004';
  bea_token constant uuid := '91000000-0000-4000-8000-0000000000d4';
  cy constant uuid := '91000000-0000-4000-8000-000000000005';
  cy_token constant uuid := '91000000-0000-4000-8000-0000000000e5';
  dot constant uuid := '91000000-0000-4000-8000-000000000006';
  dot_token constant uuid := '91000000-0000-4000-8000-0000000000f6';
  eve constant uuid := '91000000-0000-4000-8000-000000000007';
  eve_token constant uuid := '91000000-0000-4000-8000-0000000000a7';
  abe constant uuid := '91000000-0000-4000-8000-000000000008';
  abe_token constant uuid := '91000000-0000-4000-8000-0000000000b8';
  cal constant uuid := '91000000-0000-4000-8000-000000000009';
  cal_token constant uuid := '91000000-0000-4000-8000-0000000000c9';
  fay constant uuid := '91000000-0000-4000-8000-00000000000a';
  fay_token constant uuid := '91000000-0000-4000-8000-0000000000da';
  finn constant uuid := '91000000-0000-4000-8000-00000000000b';
  finn_token constant uuid := '91000000-0000-4000-8000-0000000000eb';
  gil constant uuid := '91000000-0000-4000-8000-00000000000c';
  gil_token constant uuid := '91000000-0000-4000-8000-0000000000fc';
  jo_key constant text := repeat('1', 64);
  kim_key constant text := repeat('2', 64);
  lee_key constant text := repeat('3', 64);
  sam_key constant text := repeat('4', 64);
  zed_key constant text := repeat('5', 64);
  quinn_key constant text := repeat('6', 64);
  new_key constant text := repeat('7', 64);
  ned_key constant text := repeat('8', 64);
  ray_key constant text := repeat('9', 64);
  pat_key constant text := repeat('12', 32);
  una_key constant text := repeat('13', 32);
  vic_key constant text := repeat('14', 32);
  shape constant text := '-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$';
  invite jsonb;
  invite_b jsonb;
  regen jsonb;
  joined jsonb;
  mine jsonb;
  code_a text;
  old_code_a text;
  code_b text;
  code_c text;
  code_d text;
  code_g text;
  jo uuid;
  jo_token uuid;
  members_before bigint;
  i integer;
begin
  -- ---- AC 1: admins and managers get the team's code ---------
  invite := public.get_team_invite(ada, ada_token);
  code_a := invite ->> 'code';
  assert code_a ~ ('^SCRUM1' || shape),
    format('FAILED: AC 1, the code should look like SCRUM1-XXXX-XXXX, got %s', code_a);
  assert invite = jsonb_build_object(
           'code', code_a,
           'expires_at', now() + interval '7 days',
           'created_at', now(),
           'team_name', 'Scrum 1',
           'time_zone', 'America/Los_Angeles'),
    format('FAILED: AC 1, a new code should work for 7 days and come with its team, got %s', invite);
  assert (select team_id = team_a and created_by_member_id = ada and revoked_at is null
          from public.team_invite_codes where code = code_a),
    'FAILED: AC 1, the code should be saved for the team, made by the admin';
  assert public.get_team_invite(mo, mo_token) = invite,
    'FAILED: AC 1, a manager should get the same code';
  assert public.get_team_invite(ada, ada_token) = invite,
    'FAILED: AC 1, showing the code again should give the same code';
  assert (select count(*) from public.team_invite_codes where team_id = team_a) = 1,
    'FAILED: AC 1, showing the code again must not make another';
  assert position('token' in invite::text) = 0 and position(ada_key in invite::text) = 0,
    'FAILED: the invite must not return tokens or account keys';

  -- Every team gets its own code, starting with its name.
  invite_b := public.get_team_invite(bea, bea_token);
  code_b := invite_b ->> 'code';
  code_c := public.get_team_invite(cy, cy_token) ->> 'code';
  assert code_b ~ ('^TEAM' || shape) and invite_b ->> 'team_name' = '!!!',
    format('FAILED: AC 1, a team without letters or digits should get TEAM codes, got %s', invite_b);
  assert code_c ~ ('^OVERNI' || shape),
    format('FAILED: AC 1, a long name should be cut to 6 characters, got %s', code_c);
  assert (select array_agg(team_id order by team_id) from public.team_invite_codes
          where code in (code_a, code_b, code_c)) = array[team_a, team_b, team_c],
    'FAILED: AC 1, each team should get a code of its own';
  assert public.get_team_invite(ada, ada_token) ->> 'code' = code_a,
    'FAILED: AC 1, another team''s code must not change this team''s';

  -- ---- How codes start ------------------------------------------
  assert public.pb19_code_prefix('Scrum 1') = 'SCRUM1'
     and public.pb19_code_prefix('night shift') = 'NIGHTS'
     and public.pb19_code_prefix('A&E 2') = 'AE2'
     and public.pb19_code_prefix('!!!') = 'TEAM'
     and public.pb19_code_prefix(E' \t') = 'TEAM'
     and public.pb19_code_prefix(null) = 'TEAM',
    'FAILED: code prefixes should be the name''s letters and digits in capitals, at most 6, else TEAM';

  -- ---- The random part: 8 of the 32 characters, evenly ----------
  -- 400 draws are all different (a repeat is about a 1 in 10^7
  -- chance), each position sees at least 30 of the 32
  -- characters (missing more is about 1 in 10^13), and no two
  -- positions match more often than chance (1 in 32) allows.
  assert (
    select count(distinct part) = 400 and bool_and(part ~ '^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$')
    from (select public.pb19_random_part() as part from generate_series(1, 400)) draws
  ), 'FAILED: the random part should be 8 allowed characters, different every time';
  assert (
    with draws as (
      select replace(public.pb19_random_part(), '-', '') as part
      from generate_series(1, 400)
    ),
    chars as (
      select pos, substr(part, pos, 1) as ch
      from draws, generate_series(1, 8) as pos
    )
    select min(seen) >= 30 and (select count(distinct ch) from chars) = 32
    from (select count(distinct ch) as seen from chars group by pos) per_position
  ), 'FAILED: every position of the random part should use the whole alphabet';
  assert (
    with draws as (
      select replace(public.pb19_random_part(), '-', '') as part
      from generate_series(1, 400)
    )
    select max(same) < 0.2
    from (
      select avg((substr(part, p1, 1) = substr(part, p2, 1))::integer) as same
      from draws, generate_series(1, 8) as p1, generate_series(1, 8) as p2
      where p1 < p2
      group by p1, p2
    ) pairs
  ), 'FAILED: each character of the random part should be drawn on its own';

  -- ---- Members can't see or replace the code ---------------------
  perform pg_temp.expect_error('a member asks for the code',
    format('select public.get_team_invite(%L, %L)', mia, mia_token), 'Only a team admin or manager can invite people');
  perform pg_temp.expect_error('a member makes a new code',
    format('select public.regenerate_team_invite(%L, %L)', mia, mia_token), 'Only a team admin or manager can invite people');

  -- ---- Nor can admins and managers who never signed in -------------
  -- Like the demo seeds, whose tokens are in the repo. They
  -- get the members' message. Team A has a code; team F has
  -- none, and still has none after.
  perform pg_temp.expect_error('a manager who never signed in asks for the code',
    format('select public.get_team_invite(%L, %L)', abe, abe_token), 'Only a team admin or manager can invite people');
  perform pg_temp.expect_error('a manager who never signed in makes a new code',
    format('select public.regenerate_team_invite(%L, %L)', abe, abe_token), 'Only a team admin or manager can invite people');
  perform pg_temp.expect_error('an admin who never signed in asks for the code',
    format('select public.get_team_invite(%L, %L)', fay, fay_token), 'Only a team admin or manager can invite people');
  perform pg_temp.expect_error('an admin who never signed in makes a new code',
    format('select public.regenerate_team_invite(%L, %L)', fay, fay_token), 'Only a team admin or manager can invite people');
  perform pg_temp.expect_error('a manager who never signed in asks for a first code',
    format('select public.get_team_invite(%L, %L)', finn, finn_token), 'Only a team admin or manager can invite people');
  perform pg_temp.expect_error('a manager who never signed in makes a first code',
    format('select public.regenerate_team_invite(%L, %L)', finn, finn_token), 'Only a team admin or manager can invite people');
  assert (select array_agg(code) from public.team_invite_codes where team_id = team_a) = array[code_a]
     and not exists (select 1 from public.team_invite_codes where team_id = team_f),
    'FAILED: someone who never signed in must not get or make a code';

  -- ---- Someone else's token is refused ----------------------------
  perform pg_temp.expect_error('code with another member''s token',
    format('select public.get_team_invite(%L, %L)', ada, mia_token), 'Member not found');
  perform pg_temp.expect_error('code with another team''s token',
    format('select public.get_team_invite(%L, %L)', ada, bea_token), 'Member not found');
  perform pg_temp.expect_error('code without a member',
    format('select public.get_team_invite(null, %L)', ada_token), 'Member not found');
  perform pg_temp.expect_error('new code with another member''s token',
    format('select public.regenerate_team_invite(%L, %L)', mo, ada_token), 'Member not found');
  perform pg_temp.expect_error('new code without a token',
    format('select public.regenerate_team_invite(%L, null)', ada), 'Member not found');

  -- ---- AC 1: a new code replaces the old one ----------------------
  regen := public.regenerate_team_invite(mo, mo_token);
  assert regen ->> 'code' ~ ('^SCRUM1' || shape) and regen ->> 'code' <> code_a
     and regen - 'code' = invite - 'code',
    format('FAILED: AC 1, a manager should get a new code that works for 7 days, got %s', regen);
  assert public.get_team_invite(ada, ada_token) = regen,
    'FAILED: AC 1, the new code should be the one shown from now on';
  assert (select count(*) from public.team_invite_codes where team_id = team_a and revoked_at is null) = 1
     and (select revoked_at = now() from public.team_invite_codes where code = code_a),
    'FAILED: AC 1, the old code should be revoked, leaving one live code';
  assert public.get_team_invite(bea, bea_token) = invite_b,
    'FAILED: a new code for one team must not touch another team''s';
  old_code_a := code_a;
  code_a := regen ->> 'code';

  -- ---- At most 20 new codes per team a day -------------------------
  -- Team C has 1, from showing it. Its manager and its admin
  -- take turns making 19 more: 20 for the team, 10 each.
  for i in 1..19 loop
    if i % 2 = 1 then
      code_c := public.regenerate_team_invite(cal, cal_token) ->> 'code';
    else
      code_c := public.regenerate_team_invite(cy, cy_token) ->> 'code';
    end if;
  end loop;
  assert (select count(*) from public.team_invite_codes where team_id = team_c and created_by_member_id = cy) = 10
     and (select count(*) from public.team_invite_codes where team_id = team_c and created_by_member_id = cal) = 10,
    'FAILED: the admin and the manager should have made 10 codes each';
  perform pg_temp.expect_error('twenty-first code in a day',
    format('select public.regenerate_team_invite(%L, %L)', cy, cy_token),
    'You''ve made too many new codes today. Try again tomorrow');
  perform pg_temp.expect_error('twenty-first code in a day, by the other one',
    format('select public.regenerate_team_invite(%L, %L)', cal, cal_token), 'too many new codes today');
  assert public.get_team_invite(cy, cy_token) ->> 'code' = code_c,
    'FAILED: the limit must not stop the team''s code being shown';
  -- Other teams aren't held back.
  code_a := public.regenerate_team_invite(ada, ada_token) ->> 'code';
  -- Codes made 23 hours 59 minutes ago still count; codes
  -- made 24 hours ago don't.
  update public.team_invite_codes set created_at = now() - interval '23 hours 59 minutes' where team_id = team_c;
  perform pg_temp.expect_error('twenty-first code in 24 hours',
    format('select public.regenerate_team_invite(%L, %L)', cy, cy_token), 'too many new codes today');
  update public.team_invite_codes set created_at = now() - interval '24 hours' where team_id = team_c;
  code_c := public.regenerate_team_invite(cy, cy_token) ->> 'code';
  assert (select count(*) from public.team_invite_codes where team_id = team_c) = 21,
    'FAILED: codes made 24 hours ago should no longer count';

  -- ---- AC 2: joining with the code ---------------------------------
  joined := public.join_team_with_code(jo_key, code_a, '  Jo Park  ');
  jo := (joined ->> 'member_id')::uuid;
  assert joined = jsonb_build_object('team_id', team_a, 'team_name', 'Scrum 1', 'member_id', jo, 'already_member', false),
    format('FAILED: AC 2, joining should return the team and the new membership, got %s', joined);
  assert (select team_id = team_a and role = 'member' and account_key = jo_key and display_name = 'Jo Park'
          and title is null from public.team_members where id = jo),
    'FAILED: AC 2, the account should join as a member under its name';

  -- Case, spaces and hyphens don't matter.
  assert public.join_team_with_code(kim_key, lower(code_a), 'Kim') ->> 'team_id' = team_a::text,
    'FAILED: AC 2, a lower-case code should work';
  assert public.join_team_with_code(lee_key, E' \t' || replace(lower(code_a), '-', ' ') || ' ', 'Lee')
         ->> 'team_id' = team_a::text,
    'FAILED: AC 2, a code with spaces should work';
  assert public.join_team_with_code(sam_key, replace(code_a, '-', ''), 'Sam') ->> 'team_id' = team_a::text,
    'FAILED: AC 2, a code without hyphens should work';
  assert (select count(*) from public.team_members
          where team_id = team_a and role = 'member' and account_key in (jo_key, kim_key, lee_key, sam_key)) = 4,
    'FAILED: AC 2, each account should have joined as a member';

  -- A code joins its own team, and a long name is cut to 80.
  joined := public.join_team_with_code(ned_key, code_b, repeat('n', 100));
  assert joined ->> 'team_id' = team_b::text and joined ->> 'team_name' = '!!!'
     and (select team_id = team_b and char_length(display_name) = 80
          from public.team_members where id = (joined ->> 'member_id')::uuid),
    'FAILED: AC 2, team B''s code should join team B, under a name cut to 80 characters';

  -- Joining again just returns the membership.
  assert public.join_team_with_code(jo_key, lower(code_a), 'Someone Else')
         = jsonb_build_object('team_id', team_a, 'team_name', 'Scrum 1', 'member_id', jo, 'already_member', true),
    'FAILED: joining a team you''re on should return your membership';
  assert public.join_team_with_code(jo_key, code_a, null) ->> 'already_member' = 'true',
    'FAILED: joining a team you''re on shouldn''t need a name';
  assert (select count(*) from public.team_members where account_key = jo_key) = 1
     and (select display_name from public.team_members where id = jo) = 'Jo Park',
    'FAILED: joining again must not add or change the membership';

  -- The account now has the team, as a member.
  mine := public.get_my_teams(jo_key) -> 'teams';
  assert jsonb_array_length(mine) = 1 and mine -> 0 ->> 'team_id' = team_a::text
     and mine -> 0 ->> 'member_id' = jo::text and mine -> 0 ->> 'role' = 'member',
    format('FAILED: AC 2, the account should be on the team it joined, got %s', mine);
  jo_token := (mine -> 0 ->> 'member_token')::uuid;
  assert public.get_team_overview(jo, jo_token) -> 'me' = jsonb_build_object('id', jo, 'role', 'member'),
    'FAILED: AC 2, the new member should see the team';
  perform pg_temp.expect_error('a member who joined asks for the code',
    format('select public.get_team_invite(%L, %L)', jo, jo_token), 'Only a team admin or manager can invite people');

  -- ---- AC 3: blank, unknown, replaced and expired codes ------------
  members_before := (select count(*) from public.team_members);

  perform pg_temp.expect_error('an unknown code',
    pg_temp.join_sql(new_key, 'NOPE-AAAA-AAAA', 'New'), 'That code doesn''t match a team. Check it and try again');
  perform pg_temp.expect_error('a code with characters codes never use',
    pg_temp.join_sql(new_key, 'SCRUM1-0000-1111', 'New'), 'That code doesn''t match a team');
  perform pg_temp.expect_error('a code with a character too many',
    pg_temp.join_sql(new_key, code_a || 'A', 'New'), 'That code doesn''t match a team');
  perform pg_temp.expect_error('a code without its prefix',
    pg_temp.join_sql(new_key, right(code_a, 9), 'New'), 'That code doesn''t match a team');
  perform pg_temp.expect_error('a code twice over',
    pg_temp.join_sql(new_key, code_a || code_a, 'New'), 'That code doesn''t match a team');
  perform pg_temp.expect_error('a very long code',
    pg_temp.join_sql(new_key, repeat('A', 10000), 'New'), 'That code doesn''t match a team');

  perform pg_temp.expect_error('no code',
    pg_temp.join_sql(new_key, null, 'New'), 'Enter an invite code');
  perform pg_temp.expect_error('an empty code',
    pg_temp.join_sql(new_key, '', 'New'), 'Enter an invite code');
  perform pg_temp.expect_error('a code of only spaces and hyphens',
    pg_temp.join_sql(new_key, E' - \t- ', 'New'), 'Enter an invite code');

  perform pg_temp.expect_error('a replaced code',
    pg_temp.join_sql(new_key, old_code_a, 'New'), 'That code has been replaced. Ask a team admin for the new one');
  perform pg_temp.expect_error('a replaced code in lower case',
    pg_temp.join_sql(new_key, lower(old_code_a), 'New'), 'That code has been replaced');

  -- Team B's code expires at 03:00 UTC on April 14, which is
  -- still April 13 in the team's time zone.
  update public.team_invite_codes
  set created_at = '2026-04-07 03:00+00', expires_at = '2026-04-14 03:00+00'
  where code = code_b;
  perform pg_temp.expect_error('an expired code',
    pg_temp.join_sql(new_key, code_b, 'New'), 'This code expired on 13 April. Ask a team admin to send you a new one');

  -- Showing the invite makes a new code, and the old one still
  -- reads as expired, not replaced.
  invite_b := public.get_team_invite(bea, bea_token);
  assert invite_b ->> 'code' ~ ('^TEAM' || shape) and invite_b ->> 'code' <> code_b
     and (invite_b ->> 'created_at')::timestamptz = now(),
    format('FAILED: AC 1, a team whose code expired should get a new one, got %s', invite_b);
  perform pg_temp.expect_error('an expired code after a new one',
    pg_temp.join_sql(new_key, code_b, 'New'), 'This code expired on 13 April');
  update public.team_invite_codes
  set created_at = '2026-02-26 12:00+00', expires_at = '2026-03-05 20:00+00'
  where code = code_b;
  perform pg_temp.expect_error('an expired code on a single-digit day',
    pg_temp.join_sql(new_key, code_b, 'New'), 'This code expired on 5 March.');

  -- A code stops working at its expiry time exactly, and one
  -- revoked at that moment reads as expired, not replaced.
  update public.team_invite_codes
  set created_at = now() - interval '7 days', expires_at = now()
  where code = code_b;
  assert (select revoked_at = now() from public.team_invite_codes where code = code_b),
    'FAILED: the expired code should have been revoked by the new one';
  perform pg_temp.expect_error('a code expiring right now',
    pg_temp.join_sql(new_key, code_b, 'New'), 'This code expired on');

  -- A code that was replaced and has since expired says replaced.
  update public.team_invite_codes
  set created_at = '2026-04-01 12:00+00', expires_at = '2026-04-08 12:00+00', revoked_at = '2026-04-03 12:00+00'
  where code = old_code_a;
  perform pg_temp.expect_error('a replaced code that has expired',
    pg_temp.join_sql(new_key, old_code_a, 'New'), 'That code has been replaced');

  -- The account key comes first, then the code, then the name.
  perform pg_temp.expect_error('no account key',
    pg_temp.join_sql(null, code_a, 'New'), 'Sign in again to continue');
  perform pg_temp.expect_error('upper-case account key',
    pg_temp.join_sql(repeat('A', 64), code_a, 'New'), 'Sign in again to continue');
  perform pg_temp.expect_error('no account key and no code',
    pg_temp.join_sql('not a key', '', null), 'Sign in again to continue');
  perform pg_temp.expect_error('no code and no name',
    pg_temp.join_sql(new_key, ' ', null), 'Enter an invite code');
  perform pg_temp.expect_error('an unknown code and no name',
    pg_temp.join_sql(new_key, 'NOPE-AAAA-AAAA', null), 'That code doesn''t match a team');
  perform pg_temp.expect_error('a replaced code and no name',
    pg_temp.join_sql(new_key, old_code_a, null), 'That code has been replaced');
  perform pg_temp.expect_error('an expired code and no name',
    pg_temp.join_sql(new_key, code_b, null), 'This code expired on');
  perform pg_temp.expect_error('no name',
    pg_temp.join_sql(new_key, code_a, null), 'Add your name before joining a team');
  perform pg_temp.expect_error('a blank name',
    pg_temp.join_sql(new_key, code_a, E' \t\n'), 'Add your name before joining a team');
  -- Ned is on team B, but its old code has still expired.
  perform pg_temp.expect_error('an expired code from someone on the team',
    pg_temp.join_sql(ned_key, code_b, 'Ned'), 'This code expired on');

  assert (select count(*) from public.team_members) = members_before
     and not exists (select 1 from public.team_members where account_key = new_key),
    'FAILED: AC 3, a refused code must not add anyone to a team';

  -- ---- Joining counts towards the account's limits -----------------
  for i in 1..9 loop
    perform public.create_team(ray_key, 'Ray team ' || i, null, 'Ray');
  end loop;
  perform public.join_team_with_code(ray_key, code_a, 'Ray');
  perform pg_temp.expect_error('eleventh team in a day, by joining',
    pg_temp.join_sql(ray_key, code_c, 'Ray'), 'You''ve created or joined too many teams today. Try again tomorrow');
  perform pg_temp.expect_error('eleventh team in a day, by creating',
    format('select public.create_team(%L, %L, null, %L)', ray_key, 'Ray team 10', 'Ray'), 'too many teams today');
  perform pg_temp.expect_error('an expired code at the limit',
    pg_temp.join_sql(ray_key, code_b, 'Ray'), 'This code expired on');
  assert public.join_team_with_code(ray_key, code_a, 'Ray') ->> 'already_member' = 'true',
    'FAILED: joining a team you''re on should work at the limit';
  -- Memberships from before today don't count towards the day.
  update public.team_members set created_at = now() - interval '2 days' where account_key = ray_key;
  with old_teams as (
    insert into public.teams (name)
    select 'Ray old team ' || g from generate_series(1, 40) g
    returning id
  )
  insert into public.team_members (team_id, display_name, account_key, created_at)
  select id, 'Ray', ray_key, now() - interval '30 days' from old_teams;
  perform pg_temp.expect_error('fifty-first team, by joining',
    pg_temp.join_sql(ray_key, code_c, 'Ray'), 'You can be on at most 50 teams');
  assert (select count(*) from public.team_members where account_key = ray_key) = 50,
    'FAILED: the limits must not let the account join';

  -- Memberships made 23 hours 59 minutes ago still count
  -- towards the day; ones made 24 hours ago don't.
  with pat_teams as (
    insert into public.teams (name)
    select 'Pat team ' || g from generate_series(1, 10) g
    returning id
  )
  insert into public.team_members (team_id, display_name, account_key, created_at)
  select id, 'Pat', pat_key, now() - interval '23 hours 59 minutes' from pat_teams;
  perform pg_temp.expect_error('eleventh team in 24 hours, by joining',
    pg_temp.join_sql(pat_key, code_a, 'Pat'), 'You''ve created or joined too many teams today. Try again tomorrow');
  update public.team_members set created_at = now() - interval '24 hours' where account_key = pat_key;
  assert public.join_team_with_code(pat_key, code_a, 'Pat') ->> 'already_member' = 'false',
    'FAILED: memberships made 24 hours ago should no longer count towards the day';

  -- ---- A team has at most 200 members ------------------------------
  code_d := public.get_team_invite(dot, dot_token) ->> 'code';
  perform public.join_team_with_code(zed_key, code_d, 'Zed');
  assert (select count(*) from public.team_members where team_id = team_d) = 200,
    'FAILED: the 200th member should be able to join';
  -- Team D is now full and has had 50 new members today. Being
  -- full is what it says.
  assert (select count(*) from public.team_members
          where team_id = team_d and created_at > now() - interval '24 hours') = 50,
    'FAILED: team D should have had 50 new members today';
  perform pg_temp.expect_error('the 201st member',
    pg_temp.join_sql(quinn_key, code_d, 'Quinn'), 'This team is full');
  assert public.join_team_with_code(zed_key, code_d, null) ->> 'already_member' = 'true',
    'FAILED: joining a full team you''re on should return your membership';
  assert (select count(*) from public.team_members where team_id = team_d) = 200,
    'FAILED: a full team must not grow';

  -- ---- A team takes at most 50 new members a day -------------------
  -- Team G has had 50 today, so the next one is turned away,
  -- even with a code that works.
  code_g := public.get_team_invite(gil, gil_token) ->> 'code';
  perform pg_temp.expect_error('the 51st new member in a day',
    pg_temp.join_sql(una_key, code_g, 'Una'), 'This team has had a lot of new members today. Try again tomorrow');
  -- One who joined 23 hours 59 minutes ago still counts.
  update public.team_members set created_at = now() - interval '23 hours 59 minutes'
  where team_id = team_g and display_name = 'Newcomer 1';
  perform pg_temp.expect_error('the 51st new member in 24 hours',
    pg_temp.join_sql(una_key, code_g, 'Una'), 'a lot of new members today');
  assert (select count(*) from public.team_members where team_id = team_g) = 50
     and not exists (select 1 from public.team_members where account_key = una_key),
    'FAILED: a team that has had 50 new members today must not grow';
  -- One who joined 24 hours ago doesn't, and whoever joins
  -- then counts in their place.
  update public.team_members set created_at = now() - interval '24 hours'
  where team_id = team_g and display_name = 'Newcomer 1';
  assert public.join_team_with_code(una_key, code_g, 'Una') ->> 'already_member' = 'false',
    'FAILED: members who joined 24 hours ago should no longer count towards the day';
  perform pg_temp.expect_error('the 51st new member in a day, again',
    pg_temp.join_sql(vic_key, code_g, 'Vic'), 'a lot of new members today');
  assert (select count(*) from public.team_members where team_id = team_g) = 51
     and not exists (select 1 from public.team_members where account_key = vic_key),
    'FAILED: the team should take one new member, then no more today';

  -- ---- A new code that clashes with an old one tries again ---------
  -- A stand-in random part (rolled back with everything else)
  -- that always draws AAAA-AAAA.
  create or replace function public.pb19_random_part()
  returns text
  language sql
  as $stub$ select 'AAAA-AAAA' $stub$;

  assert public.regenerate_team_invite(bea, bea_token) ->> 'code' = 'TEAM-AAAA-AAAA',
    'FAILED: the stand-in random part should be used';
  perform pg_temp.expect_error('a new code that always clashes',
    format('select public.regenerate_team_invite(%L, %L)', bea, bea_token), 'Couldn''t make a new code. Try again');
  assert public.get_team_invite(bea, bea_token) ->> 'code' = 'TEAM-AAAA-AAAA',
    'FAILED: a failed new code must leave the old one working';
  -- Team E's codes start with TEAM too, and can't reuse B's.
  perform pg_temp.expect_error('another team''s code',
    format('select public.get_team_invite(%L, %L)', eve, eve_token), 'Couldn''t make a new code. Try again');
  assert not exists (select 1 from public.team_invite_codes where team_id = '90000000-0000-4000-8000-00000000000e'),
    'FAILED: a code must never belong to two teams';

  -- Clashes five times, then draws BBBB-BBBB on the sixth and
  -- last try.
  create or replace function public.pb19_random_part()
  returns text
  language sql
  as $stub$
    select case when nextval('pg_temp.pb19_draws') <= 5 then 'AAAA-AAAA' else 'BBBB-BBBB' end
  $stub$;

  assert public.regenerate_team_invite(bea, bea_token) ->> 'code' = 'TEAM-BBBB-BBBB'
     and currval('pg_temp.pb19_draws') = 6,
    'FAILED: a new code that clashes should try again, 6 times in all';
  assert (select array_agg(code) from public.team_invite_codes where team_id = team_b and revoked_at is null)
         = '{TEAM-BBBB-BBBB}',
    'FAILED: after a clash the team should have one live code';

  -- ---- The table checks codes ---------------------------------------
  perform pg_temp.expect_error('table refuses a lower-case code',
    format('insert into public.team_invite_codes (code, team_id, expires_at, revoked_at) values (%L, %L, now() + interval ''1 day'', now())',
      'scrum1-aaaa-aaaa', team_a), 'team_invite_codes_code_valid');
  perform pg_temp.expect_error('table refuses characters codes never use',
    format('insert into public.team_invite_codes (code, team_id, expires_at, revoked_at) values (%L, %L, now() + interval ''1 day'', now())',
      'SCRUM1-AAAA-AAI1', team_a), 'team_invite_codes_code_valid');
  perform pg_temp.expect_error('table refuses a prefix over 6 characters',
    format('insert into public.team_invite_codes (code, team_id, expires_at, revoked_at) values (%L, %L, now() + interval ''1 day'', now())',
      'SCRUMMY-AAAA-AAAA', team_a), 'team_invite_codes_code_valid');
  perform pg_temp.expect_error('table refuses a code without hyphens',
    format('insert into public.team_invite_codes (code, team_id, expires_at, revoked_at) values (%L, %L, now() + interval ''1 day'', now())',
      'SCRUM1AAAAAAAA', team_a), 'team_invite_codes_code_valid');
  perform pg_temp.expect_error('table refuses a code without a prefix',
    format('insert into public.team_invite_codes (code, team_id, expires_at, revoked_at) values (%L, %L, now() + interval ''1 day'', now())',
      '-AAAA-AAAA', team_a), 'team_invite_codes_code_valid');
  perform pg_temp.expect_error('table refuses a code that expires as it''s made',
    format('insert into public.team_invite_codes (code, team_id, expires_at, revoked_at) values (%L, %L, now(), now())',
      'SCRUM1-AAAA-AAAA', team_a), 'team_invite_codes_expiry_valid');
  perform pg_temp.expect_error('table refuses a second live code',
    format('insert into public.team_invite_codes (code, team_id, expires_at) values (%L, %L, now() + interval ''1 day'')',
      'SCRUM1-AAAA-AAAA', team_a), 'team_invite_codes_one_live_key');
  perform pg_temp.expect_error('table refuses a code twice',
    format('insert into public.team_invite_codes (code, team_id, expires_at, revoked_at) values (%L, %L, now() + interval ''1 day'', now())',
      code_c, team_a), 'duplicate key value');

  -- ---- The app's public key can call these, not the table -----------
  assert has_function_privilege('anon', 'public.get_team_invite(uuid, uuid)', 'execute')
     and has_function_privilege('anon', 'public.regenerate_team_invite(uuid, uuid)', 'execute')
     and has_function_privilege('anon', 'public.join_team_with_code(text, text, text)', 'execute')
     and has_function_privilege('authenticated', 'public.get_team_invite(uuid, uuid)', 'execute')
     and has_function_privilege('authenticated', 'public.regenerate_team_invite(uuid, uuid)', 'execute')
     and has_function_privilege('authenticated', 'public.join_team_with_code(text, text, text)', 'execute'),
    'FAILED: the app must be able to call the invite functions';
  assert not has_table_privilege('anon', 'public.team_invite_codes', 'select')
     and not has_table_privilege('anon', 'public.team_invite_codes', 'insert')
     and not has_table_privilege('anon', 'public.team_invite_codes', 'update')
     and not has_table_privilege('anon', 'public.team_invite_codes', 'delete')
     and not has_table_privilege('authenticated', 'public.team_invite_codes', 'select')
     and not has_table_privilege('authenticated', 'public.team_invite_codes', 'update')
     and (select relrowsecurity from pg_class where oid = 'public.team_invite_codes'::regclass),
    'FAILED: the app must not read or write the invite codes directly';
  assert not has_function_privilege('anon', 'public.pb19_code_prefix(text)', 'execute')
     and not has_function_privilege('anon', 'public.pb19_random_part()', 'execute')
     and not has_function_privilege('anon', 'public.pb19_new_code(uuid, uuid)', 'execute')
     and not has_function_privilege('authenticated', 'public.pb19_code_prefix(text)', 'execute')
     and not has_function_privilege('authenticated', 'public.pb19_random_part()', 'execute')
     and not has_function_privilege('authenticated', 'public.pb19_new_code(uuid, uuid)', 'execute'),
    'FAILED: the internal helpers must not be callable by the app';

  raise notice 'PB-19 team invite codes tests: all checks passed';
end;
$$;

rollback;
