-- =========================================================
-- SCHEDADDLE PB-24
-- Team defaults: time zone, week start and shift length
--
-- Set once per team on Settings (Figma "Settings", Team
-- Defaults), and used by everything new made in that team:
--   * polls are created in the team's time zone (009 already
--     reads teams.time_zone) and Create Poll offers weeks that
--     start on the team's week start;
--   * the shift schedule's weeks start on the team's week
--     start, and Add Shift fills the end time from the
--     default shift length.
--
-- Who can change them: admins and managers, the people who
-- run the team's schedule (PB-18). Everyone on the team can
-- read them.
--
-- Same rules as 006 and 018: nobody touches the tables
-- directly, and every call checks a member token or the
-- team's manager token first.
--
-- Additive: two new columns on teams and three functions.
-- Run after 020_pb12_poll_slot_size.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. THE DEFAULTS
--
-- week_start is an ISO weekday, 1 = Monday ... 7 = Sunday,
-- matching PB-02's weekly windows. Monday keeps every
-- existing team's weeks as they were.
-- =========================================================

alter table public.teams
add column if not exists week_start smallint not null default 1;

alter table public.teams
add column if not exists default_shift_minutes smallint not null default 480;

alter table public.teams
drop constraint if exists teams_week_start_valid;

alter table public.teams
add constraint teams_week_start_valid
check (week_start between 1 and 7);

-- From 30 minutes to 12 hours, in 30-minute steps: the
-- choices Settings offers, and short of the 24-hour cap on
-- a shift (003).
alter table public.teams
drop constraint if exists teams_default_shift_minutes_valid;

alter table public.teams
add constraint teams_default_shift_minutes_valid
check (
  default_shift_minutes between 30 and 720
  and default_shift_minutes % 30 = 0
);


-- =========================================================
-- 2. ONE SHAPE FOR EVERY READ
--
-- Internal helper. Not granted to anyone.
-- =========================================================

create or replace function public.pb24_team_defaults(
  p_team_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'team_id', t.id,
    'team_name', t.name,
    'time_zone', t.time_zone,
    'week_start', t.week_start,
    'default_shift_minutes', t.default_shift_minutes
  )
  from public.teams t
  where t.id = p_team_id;
$$;

revoke all
on function public.pb24_team_defaults(uuid)
from public, anon, authenticated;


-- =========================================================
-- 3. READ THEM AS A MEMBER (AC 1, AC 3)
--
-- For Settings and Create Poll. can_edit says whether this
-- member may change them, so the page can show them
-- read-only to everyone else.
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
    || jsonb_build_object('can_edit', v_me.role in ('admin', 'manager'));
end;
$$;


-- =========================================================
-- 4. READ THEM FROM THE SCHEDULE (AC 2)
--
-- The schedule page is reached with the team's manager
-- token (003), not a member token.
-- =========================================================

create or replace function public.get_schedule_defaults(
  p_team_id uuid,
  p_manager_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);
  return public.pb24_team_defaults(p_team_id);
end;
$$;


-- =========================================================
-- 5. SAVE THEM (AC 1, AC 3)
--
-- Only an admin or a manager. Takes the same team lock as
-- set_member_role (018), and reads the role again once it
-- holds it, so someone just demoted can't get one last
-- change in. Returns the saved defaults.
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
begin
  v_me := public.pb18_member(p_member_id, p_member_token);

  perform 1
  from public.teams
  where id = v_me.team_id
  for update;

  select m.role
  into v_role
  from public.team_members m
  where m.id = v_me.id;

  if v_role is null or v_role not in ('admin', 'manager') then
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
-- 6. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_team_defaults(uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_schedule_defaults(uuid, uuid) from public, anon, authenticated;
revoke all on function public.save_team_defaults(uuid, uuid, text, integer, integer) from public, anon, authenticated;

grant execute on function public.get_team_defaults(uuid, uuid) to anon, authenticated;
grant execute on function public.get_schedule_defaults(uuid, uuid) to anon, authenticated;
grant execute on function public.save_team_defaults(uuid, uuid, text, integer, integer) to anon, authenticated;


commit;
