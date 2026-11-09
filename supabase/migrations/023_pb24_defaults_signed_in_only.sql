-- =========================================================
-- SCHEDADDLE PB-24
-- Only signed-in admins and managers change team defaults
--
-- The shared demo teams' members never signed in, and their
-- tokens are in the repo's seeds (the stand-in user, and the
-- private links in pb06_demo_member_links.sql). So anyone
-- could act as a demo manager and change a demo team's time
-- zone, week start or shift length for every visitor, by
-- calling save_team_defaults directly.
--
-- PB-19 already refuses those members for invite codes
-- (019, account_key is null). This does the same here:
--   - save_team_defaults refuses a member with no account;
--   - get_team_defaults reports can_edit = false for them,
--     so Settings shows the values read-only.
-- Real admins and managers signed in to create or join their
-- team, so they're unaffected.
--
-- Both functions are replaced in place; same signatures and
-- grants as 021. Run after 021_pb24_team_defaults.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. READ: can_edit only for signed-in admins and managers
-- =========================================================

create or replace function public.get_team_defaults(
  p_member_id uuid,
  p_member_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_me public.team_members;
begin
  v_me := public.pb18_member(p_member_id, p_member_token);

  return public.pb24_team_defaults(v_me.team_id)
    || jsonb_build_object(
      'can_edit',
      v_me.role in ('admin', 'manager') and v_me.account_key is not null
    );
end;
$$;


-- =========================================================
-- 2. SAVE: refuse members who never signed in
-- =========================================================

create or replace function public.save_team_defaults(
  p_member_id uuid,
  p_member_token uuid,
  p_time_zone text,
  p_week_start integer,
  p_default_shift_minutes integer
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_me public.team_members;
  v_role text;
  v_account_key text;
begin
  v_me := public.pb18_member(p_member_id, p_member_token);

  perform 1
  from public.teams
  where id = v_me.team_id
  for update;

  select m.role, m.account_key
  into v_role, v_account_key
  from public.team_members m
  where m.id = v_me.id;

  -- Same message for both, so it gives nothing away.
  if v_role is null or v_role not in ('admin', 'manager') or v_account_key is null then
    raise exception 'Only a team admin or manager can change team defaults';
  end if;

  if p_time_zone is null
    or not exists (select 1 from pg_timezone_names where name = p_time_zone) then
    raise exception 'Invalid time zone';
  end if;

  if p_week_start is null or p_week_start not between 1 and 7 then
    raise exception 'Invalid week start';
  end if;

  if p_default_shift_minutes is null
    or p_default_shift_minutes not between 30 and 720
    or p_default_shift_minutes % 30 <> 0 then
    raise exception 'Invalid shift length';
  end if;

  update public.teams
  set
    time_zone = p_time_zone,
    week_start = p_week_start,
    default_shift_minutes = p_default_shift_minutes
  where id = v_me.team_id;

  return public.pb24_team_defaults(v_me.team_id)
    || jsonb_build_object('can_edit', true);
end;
$$;


-- =========================================================
-- 3. WHO CAN CALL WHAT (unchanged from 021)
-- =========================================================

revoke all on function public.get_team_defaults(uuid, uuid) from public, anon, authenticated;
revoke all on function public.save_team_defaults(uuid, uuid, text, integer, integer) from public, anon, authenticated;

grant execute on function public.get_team_defaults(uuid, uuid) to anon, authenticated;
grant execute on function public.save_team_defaults(uuid, uuid, text, integer, integer) to anon, authenticated;


commit;
