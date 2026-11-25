-- =========================================================
-- SCHEDADDLE PB-14 database tests
-- Dashboard layout
--
-- Checks the rules that live in SQL, which the TypeScript
-- tests can't reach:
--
--   - a member reads and saves only their own layout
--   - a member ID with someone else's token is refused
--   - malformed layouts are refused and nothing is saved
--   - null (Reset to default) clears the saved layout
--   - only the id and visible keys are stored
--   - the app's key can call the functions, not the table
--
-- Run against a database with migrations 001-013 applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pb14_dashboard_layout_test.sql
--
-- Everything happens inside one transaction that is rolled
-- back at the end, so it leaves no data behind. A failure
-- stops with an error naming the check that failed.
-- =========================================================

begin;

-- Two teams, one member each.
insert into public.teams (id, name)
values
  ('d0000000-0000-4000-8000-000000000001', 'Layout test team'),
  ('d0000000-0000-4000-8000-000000000002', 'Other test team');

insert into public.team_members (id, team_id, display_name, member_token)
values
  ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'Ana', 'd1000000-0000-4000-8000-0000000000a1'),
  ('d1000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'Ben', 'd1000000-0000-4000-8000-0000000000b2');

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
  ana constant uuid := 'd1000000-0000-4000-8000-000000000001';
  ana_token constant uuid := 'd1000000-0000-4000-8000-0000000000a1';
  ben constant uuid := 'd1000000-0000-4000-8000-000000000002';
  ben_token constant uuid := 'd1000000-0000-4000-8000-0000000000b2';
  saved jsonb;
begin
  -- ---- Never customized: null, so the app shows its default --
  assert public.get_my_dashboard_layout(ana, ana_token) is null,
    'FAILED: a new member has no saved layout';

  -- ---- Save and read back (AC 1, AC 2, AC 3) ------------------
  perform public.save_my_dashboard_layout(ana, ana_token,
    '[{"id":"pending","visible":true},{"id":"stats","visible":false,"colour":"red"}]');
  saved := public.get_my_dashboard_layout(ana, ana_token);
  assert saved = '[{"id":"pending","visible":true},{"id":"stats","visible":false}]'::jsonb,
    format('FAILED: saved layout should keep order and visibility, and drop extra keys, got %s', saved);

  -- ---- Another member is untouched -----------------------------
  assert public.get_my_dashboard_layout(ben, ben_token) is null,
    'FAILED: saving one member''s layout must not change another''s';

  -- ---- Someone else's token is refused, both ways -------------
  perform pg_temp.expect_error('read with another member''s token',
    format('select public.get_my_dashboard_layout(%L, %L)', ana, ben_token), 'Member not found');
  perform pg_temp.expect_error('save with another member''s token',
    format('select public.save_my_dashboard_layout(%L, %L, %L)', ana, ben_token, '[]'), 'Member not found');

  -- ---- Malformed layouts are refused ---------------------------
  perform pg_temp.expect_error('not an array',
    format('select public.save_my_dashboard_layout(%L, %L, %L)', ana, ana_token, '{"id":"stats"}'), 'Invalid dashboard layout');
  perform pg_temp.expect_error('repeated card',
    format('select public.save_my_dashboard_layout(%L, %L, %L)', ana, ana_token,
      '[{"id":"stats","visible":true},{"id":"stats","visible":false}]'), 'Invalid dashboard layout');
  perform pg_temp.expect_error('visible is not a boolean',
    format('select public.save_my_dashboard_layout(%L, %L, %L)', ana, ana_token, '[{"id":"stats","visible":"yes"}]'), 'Invalid dashboard layout');
  perform pg_temp.expect_error('bad card id',
    format('select public.save_my_dashboard_layout(%L, %L, %L)', ana, ana_token, '[{"id":"Stats; drop","visible":true}]'), 'Invalid dashboard layout');
  perform pg_temp.expect_error('too many cards',
    format('select public.save_my_dashboard_layout(%L, %L, %L)', ana, ana_token,
      (select jsonb_agg(jsonb_build_object('id', 'card-' || chr(97 + g), 'visible', true)) from generate_series(0, 20) g)),
    'Invalid dashboard layout');
  assert public.get_my_dashboard_layout(ana, ana_token) = saved,
    'FAILED: a refused save must leave the saved layout as it was';

  -- ---- Reset to default ----------------------------------------
  perform public.save_my_dashboard_layout(ana, ana_token, null);
  assert public.get_my_dashboard_layout(ana, ana_token) is null,
    'FAILED: saving null should reset to the default layout';

  -- ---- The app's public key can call these, not the table ------
  assert has_function_privilege('anon', 'public.get_my_dashboard_layout(uuid, uuid)', 'execute')
     and has_function_privilege('anon', 'public.save_my_dashboard_layout(uuid, uuid, jsonb)', 'execute'),
    'FAILED: the app must be able to call the layout functions';
  assert not has_table_privilege('anon', 'public.team_members', 'update')
     and not has_table_privilege('anon', 'public.team_members', 'select'),
    'FAILED: the app must not read or change team_members directly';

  raise notice 'PB-14 dashboard layout tests: all checks passed';
end;
$$;

rollback;
