-- =========================================================
-- SCHEDADDLE PB-17 database tests
-- Team announcements
--
-- Checks the rules that live in SQL, which the TypeScript
-- tests can't reach:
--
--   AC 1  a member posts to their own team's feed
--   AC 2  the feed is newest first
--   AC 4  blank or whitespace-only messages are refused, by
--         the function and by the table (tabs and line
--         breaks included)
--   - teams never see each other's announcements
--   - a member ID with someone else's token is refused
--   - title and message length limits
--   - second language: both or neither, from the list, and
--     the table refuses half-filled rows even when written
--     directly (the CHECK can't come out NULL)
--   - at most 5 posts per member in 10 minutes
--   - the app's key can call the functions, not the table
--
-- Run against a database with migrations 001-015 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb17_team_announcements_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- Team A: Ana, Ben (manager) and Dee. Team B: Cal.
insert into public.teams (id, name)
values
  ('f0000000-0000-4000-8000-00000000000a', 'Announcements team A'),
  ('f0000000-0000-4000-8000-00000000000b', 'Announcements team B');

insert into public.team_members (id, team_id, display_name, role, member_token)
values
  ('f1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-00000000000a', 'Ana', 'member', 'f1000000-0000-4000-8000-0000000000a1'),
  ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-00000000000a', 'Ben', 'manager', 'f1000000-0000-4000-8000-0000000000b2'),
  ('f1000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-00000000000b', 'Cal', 'member', 'f1000000-0000-4000-8000-0000000000c3'),
  ('f1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-00000000000a', 'Dee', 'member', 'f1000000-0000-4000-8000-0000000000d4');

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

-- The bodies on a member's feed, newest first.
create function pg_temp.feed(member uuid, token uuid, max integer default null)
returns text[]
language sql
as $$
  select coalesce(array_agg(a ->> 'body' order by ord), '{}')
  from jsonb_array_elements(public.get_team_announcements(member, token, max) -> 'announcements')
    with ordinality as x(a, ord)
$$;

-- One post on a member's feed, found by its message. Posts made
-- in this transaction share a timestamp, so their order is only
-- tie-broken; the ordering check below sets times explicitly.
create function pg_temp.post_with(member uuid, token uuid, message text)
returns jsonb
language sql
as $$
  select a
  from jsonb_array_elements(public.get_team_announcements(member, token) -> 'announcements') a
  where a ->> 'body' = message
$$;

do $$
declare
  team_a constant uuid := 'f0000000-0000-4000-8000-00000000000a';
  ana constant uuid := 'f1000000-0000-4000-8000-000000000001';
  ana_token constant uuid := 'f1000000-0000-4000-8000-0000000000a1';
  ben constant uuid := 'f1000000-0000-4000-8000-000000000002';
  ben_token constant uuid := 'f1000000-0000-4000-8000-0000000000b2';
  cal constant uuid := 'f1000000-0000-4000-8000-000000000003';
  cal_token constant uuid := 'f1000000-0000-4000-8000-0000000000c3';
  dee constant uuid := 'f1000000-0000-4000-8000-000000000004';
  dee_token constant uuid := 'f1000000-0000-4000-8000-0000000000d4';
  post jsonb;
  i integer;
begin
  -- ---- Empty feed ------------------------------------------------
  assert pg_temp.feed(ana, ana_token) = '{}',
    'FAILED: a new team has no announcements';

  -- ---- AC 1: post, with the author shown ------------------------
  perform public.post_team_announcement(ana, ana_token, '  Standup  ', '  Moved to 9:15  ', null);
  perform public.post_team_announcement(ben, ben_token, null, 'Poll is out', 'Benjamin Signed-In');
  post := pg_temp.post_with(ana, ana_token, 'Moved to 9:15');
  assert post ->> 'title' = 'Standup' and post ->> 'body' = 'Moved to 9:15'
     and post ->> 'author_name' = 'Ana' and post ->> 'author_role' = 'member',
    format('FAILED: post should be trimmed and show the member''s name, got %s', post);
  post := pg_temp.post_with(ana, ana_token, 'Poll is out');
  assert post ->> 'author_name' = 'Benjamin Signed-In' and post ->> 'author_role' = 'manager'
     and post ->> 'title' is null,
    format('FAILED: post should show the signed-in name and role, got %s', post);
  assert not (post ? 'member_id') and not (post ? 'team_id') and not (post::text like '%token%'),
    'FAILED: the feed must not return member IDs or tokens';

  -- ---- Teams never see each other's posts ------------------------
  perform public.post_team_announcement(cal, cal_token, null, 'Team B only', null);
  assert pg_temp.feed(cal, cal_token) = '{"Team B only"}',
    'FAILED: team B should only see its own post';
  assert not ('Team B only' = any (pg_temp.feed(ana, ana_token))),
    'FAILED: team A must not see team B''s post';

  -- ---- Someone else's token is refused ---------------------------
  perform pg_temp.expect_error('read with another member''s token',
    format('select public.get_team_announcements(%L, %L)', ana, cal_token), 'Member not found');
  perform pg_temp.expect_error('post with another member''s token',
    format('select public.post_team_announcement(%L, %L, null, %L, null)', ana, cal_token, 'x'), 'Member not found');

  -- ---- AC 4: blank messages, and length limits -------------------
  perform pg_temp.expect_error('blank message',
    format('select public.post_team_announcement(%L, %L, %L, %L, null)', ben, ben_token, 'A title', ''), 'Write a message before posting');
  perform pg_temp.expect_error('whitespace-only message',
    format('select public.post_team_announcement(%L, %L, null, %L, null)', ben, ben_token, E' \n\t '), 'Write a message before posting');
  perform pg_temp.expect_error('null message',
    format('select public.post_team_announcement(%L, %L, null, null, null)', ben, ben_token), 'Write a message before posting');
  perform pg_temp.expect_error('table refuses a whitespace-only message',
    format('insert into public.team_announcements (team_id, body) values (%L, %L)', team_a, E'\t\n'),
    'team_announcements_text_not_blank');
  perform public.post_team_announcement(ben, ben_token, E' \t ', 'Blank title is dropped', null);
  assert pg_temp.post_with(ana, ana_token, 'Blank title is dropped') ->> 'title' is null,
    'FAILED: a whitespace-only title should be saved as no title';
  perform pg_temp.expect_error('message over 2000 characters',
    format('select public.post_team_announcement(%L, %L, null, %L, null)', ben, ben_token, repeat('x', 2001)), 'up to 2000 characters');
  perform pg_temp.expect_error('title over 120 characters',
    format('select public.post_team_announcement(%L, %L, %L, %L, null)', ben, ben_token, repeat('x', 121), 'Hi'), 'up to 120 characters');

  -- ---- Second language --------------------------------------------
  perform public.post_team_announcement(ben, ben_token, null, 'Standup moved', null, 'ES', '  La reunión cambia  ');
  post := pg_temp.post_with(ana, ana_token, 'Standup moved');
  assert post ->> 'second_language' = 'es' and post ->> 'second_body' = 'La reunión cambia',
    format('FAILED: second language should be saved lower-case and trimmed, got %s', post);
  perform pg_temp.expect_error('language without a message',
    format('select public.post_team_announcement(%L, %L, null, %L, null, %L, %L)', ben, ben_token, 'Hi', 'es', '  '), 'turn the second language off');
  perform pg_temp.expect_error('message without a language',
    format('select public.post_team_announcement(%L, %L, null, %L, null, null, %L)', ben, ben_token, 'Hi', 'Hola'), 'turn the second language off');
  perform pg_temp.expect_error('language not on the list',
    format('select public.post_team_announcement(%L, %L, null, %L, null, %L, %L)', ana, ana_token, 'Hi', 'de', 'Hallo'), 'Choose a language from the list');
  -- Straight into the table: the CHECK itself must refuse half-filled rows.
  perform pg_temp.expect_error('table refuses a language without a message',
    format('insert into public.team_announcements (team_id, body, second_language, second_body) values (%L, %L, %L, null)', team_a, 'x', 'es'),
    'team_announcements_second_language_valid');
  perform pg_temp.expect_error('table refuses a message without a language',
    format('insert into public.team_announcements (team_id, body, second_language, second_body) values (%L, %L, null, %L)', team_a, 'x', 'Hola'),
    'team_announcements_second_language_valid');

  -- ---- AC 2: newest first, and the Dashboard's limit -------------
  insert into public.team_announcements (team_id, member_id, body, created_at)
  values
    (team_a, ana, 'Old', now() - interval '3 days'),
    (team_a, ana, 'Newer', now() - interval '1 day'),
    (team_a, ana, 'Oldest', now() - interval '9 days');
  assert (pg_temp.feed(ana, ana_token))[array_length(pg_temp.feed(ana, ana_token), 1) - 2:] = '{"Newer","Old","Oldest"}',
    format('FAILED: older posts should come last, newest first, got %s', pg_temp.feed(ana, ana_token));
  assert array_length(pg_temp.feed(ana, ana_token, 2), 1) = 2,
    'FAILED: a limit of 2 should return the two newest posts';

  -- ---- At most 5 posts per member in 10 minutes ------------------
  for i in 1..5 loop
    perform public.post_team_announcement(dee, dee_token, null, 'Post ' || i, null);
  end loop;
  perform pg_temp.expect_error('sixth post in 10 minutes',
    format('select public.post_team_announcement(%L, %L, null, %L, null)', dee, dee_token, 'Post 6'), 'posting too quickly');
  -- Another member on the same team isn't held back by Dee.
  perform public.post_team_announcement(ana, ana_token, null, 'Ana is fine', null);

  -- ---- The app's public key can call these, not the table --------
  assert has_function_privilege('anon', 'public.get_team_announcements(uuid, uuid, integer)', 'execute')
     and has_function_privilege('anon', 'public.post_team_announcement(uuid, uuid, text, text, text, text, text)', 'execute'),
    'FAILED: the app must be able to call the announcement functions';
  assert not has_table_privilege('anon', 'public.team_announcements', 'select')
     and not has_table_privilege('anon', 'public.team_announcements', 'insert'),
    'FAILED: the app must not read or write the table directly';
  assert (select relrowsecurity from pg_class where oid = 'public.team_announcements'::regclass),
    'FAILED: row level security must be on';

  raise notice 'PB-17 team announcements tests: all checks passed';
end;
$$;

rollback;
