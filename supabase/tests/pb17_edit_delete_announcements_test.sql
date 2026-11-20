-- =========================================================
-- SCHEDADDLE PB-17 database tests
-- Editing and deleting your own announcements
--
--   - the author can edit their post; it's marked edited and
--     keeps its place in the feed
--   - saving without a change doesn't mark it edited
--   - edits follow the posting rules (blank, lengths, second
--     language)
--   - nobody else can edit or delete it: not a manager on the
--     same team, not another team, not a wrong token
--   - the feed says which posts are the reader's own
--   - the author can delete their post
--   - the app's key can call the new functions
--
-- Run against a database with migrations 001-028 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb17_edit_delete_announcements_test.sql
--
-- Everything is rolled back at the end.
-- =========================================================

begin;

-- Team A: Ana and Ben (manager). Team B: Cal.
insert into public.teams (id, name)
values
  ('f2000000-0000-4000-8000-00000000000a', 'Edit team A'),
  ('f2000000-0000-4000-8000-00000000000b', 'Edit team B');

insert into public.team_members (id, team_id, display_name, role, member_token)
values
  ('f3000000-0000-4000-8000-000000000001', 'f2000000-0000-4000-8000-00000000000a', 'Ana', 'member', 'f3000000-0000-4000-8000-0000000000a1'),
  ('f3000000-0000-4000-8000-000000000002', 'f2000000-0000-4000-8000-00000000000a', 'Ben', 'manager', 'f3000000-0000-4000-8000-0000000000b2'),
  ('f3000000-0000-4000-8000-000000000003', 'f2000000-0000-4000-8000-00000000000b', 'Cal', 'admin', 'f3000000-0000-4000-8000-0000000000c3');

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

-- One post as a member sees it on their feed.
create function pg_temp.seen_by(member uuid, token uuid, post_id uuid)
returns jsonb
language sql
as $$
  select a
  from jsonb_array_elements(public.get_team_announcements(member, token) -> 'announcements') a
  where a ->> 'id' = post_id::text
$$;

do $$
declare
  ana constant uuid := 'f3000000-0000-4000-8000-000000000001';
  ana_token constant uuid := 'f3000000-0000-4000-8000-0000000000a1';
  ben constant uuid := 'f3000000-0000-4000-8000-000000000002';
  ben_token constant uuid := 'f3000000-0000-4000-8000-0000000000b2';
  cal constant uuid := 'f3000000-0000-4000-8000-000000000003';
  cal_token constant uuid := 'f3000000-0000-4000-8000-0000000000c3';
  older uuid;
  mine uuid;
  post jsonb;
  posted_at timestamptz;
begin
  older := public.post_team_announcement(ana, ana_token, null, 'Older post', null);
  update public.team_announcements set created_at = now() - interval '1 day' where id = older;
  mine := public.post_team_announcement(ana, ana_token, 'Standup', 'Moved to 9:15', null);
  select created_at into posted_at from public.team_announcements where id = mine;

  -- ---- The feed says whose posts are whose ------------------------
  post := pg_temp.seen_by(ana, ana_token, mine);
  assert (post ->> 'mine')::boolean and post ->> 'edited_at' is null,
    format('FAILED: Ana''s own new post should be mine and not edited, got %s', post);
  assert not (pg_temp.seen_by(ben, ben_token, mine) ->> 'mine')::boolean,
    'FAILED: Ana''s post must not be Ben''s';

  -- ---- Saving without a change doesn't mark it edited -----------
  perform public.edit_team_announcement(ana, ana_token, mine, ' Standup ', E'Moved to 9:15\n');
  assert pg_temp.seen_by(ana, ana_token, mine) ->> 'edited_at' is null,
    'FAILED: saving the same text should not mark the post edited';

  -- ---- The author edits -----------------------------------------
  perform public.edit_team_announcement(ana, ana_token, mine, '  ', '  Moved to 9:30  ', 'ES', ' Cambia a 9:30 ');
  post := pg_temp.seen_by(ben, ben_token, mine);
  assert post ->> 'title' is null and post ->> 'body' = 'Moved to 9:30'
     and post ->> 'second_language' = 'es' and post ->> 'second_body' = 'Cambia a 9:30'
     and post ->> 'edited_at' is not null,
    format('FAILED: the edit should be saved, cleaned and marked edited, got %s', post);
  assert (post ->> 'created_at')::timestamptz = posted_at,
    'FAILED: editing must not change when it was posted';
  assert (
    select (a ->> 'id')::uuid
    from jsonb_array_elements(public.get_team_announcements(ana, ana_token) -> 'announcements') a
    limit 1
  ) = mine,
    'FAILED: an edited post keeps its place in the feed';

  -- Turning the second language off again.
  perform public.edit_team_announcement(ana, ana_token, mine, null, 'Moved to 9:30');
  post := pg_temp.seen_by(ana, ana_token, mine);
  assert post ->> 'second_language' is null and post ->> 'second_body' is null,
    format('FAILED: the second language should be removable, got %s', post);

  -- ---- Edits follow the posting rules -----------------------------
  perform pg_temp.expect_error('blank edit',
    format('select public.edit_team_announcement(%L, %L, %L, null, %L)', ana, ana_token, mine, E' \n '), 'Write a message before posting');
  perform pg_temp.expect_error('edit over 2000 characters',
    format('select public.edit_team_announcement(%L, %L, %L, null, %L)', ana, ana_token, mine, repeat('x', 2001)), 'up to 2000 characters');
  perform pg_temp.expect_error('title over 120 characters',
    format('select public.edit_team_announcement(%L, %L, %L, %L, %L)', ana, ana_token, mine, repeat('x', 121), 'Hi'), 'up to 120 characters');
  perform pg_temp.expect_error('language without a message',
    format('select public.edit_team_announcement(%L, %L, %L, null, %L, %L, null)', ana, ana_token, mine, 'Hi', 'es'), 'turn the second language off');
  perform pg_temp.expect_error('language not on the list',
    format('select public.edit_team_announcement(%L, %L, %L, null, %L, %L, %L)', ana, ana_token, mine, 'Hi', 'de', 'Hallo'), 'Choose a language from the list');

  -- ---- Nobody else can edit or delete it --------------------------
  perform pg_temp.expect_error('manager edits someone else''s post',
    format('select public.edit_team_announcement(%L, %L, %L, null, %L)', ben, ben_token, mine, 'Hijacked'), 'only edit your own');
  perform pg_temp.expect_error('admin on another team edits it',
    format('select public.edit_team_announcement(%L, %L, %L, null, %L)', cal, cal_token, mine, 'Hijacked'), 'only edit your own');
  perform pg_temp.expect_error('edit with someone else''s token',
    format('select public.edit_team_announcement(%L, %L, %L, null, %L)', ana, ben_token, mine, 'Hijacked'), 'Member not found');
  perform pg_temp.expect_error('edit a post that doesn''t exist',
    format('select public.edit_team_announcement(%L, %L, %L, null, %L)', ana, ana_token, gen_random_uuid(), 'Hi'), 'only edit your own');
  perform pg_temp.expect_error('manager deletes someone else''s post',
    format('select public.delete_team_announcement(%L, %L, %L)', ben, ben_token, mine), 'only delete your own');
  perform pg_temp.expect_error('admin on another team deletes it',
    format('select public.delete_team_announcement(%L, %L, %L)', cal, cal_token, mine), 'only delete your own');
  perform pg_temp.expect_error('delete with someone else''s token',
    format('select public.delete_team_announcement(%L, %L, %L)', ana, cal_token, mine), 'Member not found');
  assert pg_temp.seen_by(ana, ana_token, mine) ->> 'body' = 'Moved to 9:30',
    'FAILED: refused edits and deletes must leave the post as it was';

  -- ---- The author deletes -----------------------------------------
  perform public.delete_team_announcement(ana, ana_token, mine);
  assert pg_temp.seen_by(ana, ana_token, mine) is null,
    'FAILED: a deleted post should leave the feed';
  assert pg_temp.seen_by(ana, ana_token, older) is not null,
    'FAILED: deleting one post must leave the others';
  perform pg_temp.expect_error('delete it twice',
    format('select public.delete_team_announcement(%L, %L, %L)', ana, ana_token, mine), 'only delete your own');

  -- ---- The app's public key can call these ------------------------
  assert has_function_privilege('anon', 'public.edit_team_announcement(uuid, uuid, uuid, text, text, text, text)', 'execute')
     and has_function_privilege('anon', 'public.delete_team_announcement(uuid, uuid, uuid)', 'execute'),
    'FAILED: the app must be able to call the edit and delete functions';
  assert not has_table_privilege('anon', 'public.team_announcements', 'update')
     and not has_table_privilege('anon', 'public.team_announcements', 'delete'),
    'FAILED: the app must not change the table directly';

  raise notice 'PB-17 edit and delete announcements tests: all checks passed';
end;
$$;

rollback;
