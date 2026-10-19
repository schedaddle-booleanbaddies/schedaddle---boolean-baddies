-- =========================================================
-- SCHEDADDLE PB-02
-- Availability Saved Once, Reused Everywhere
--
-- Each team member keeps one weekly pattern of the hours
-- they are free. Polls (PB-04), the shift schedule (PB-05)
-- and booking links (PB-09) read it instead of asking again.
--
-- Times are minutes after local midnight in the team's
-- time_zone (teams.time_zone, from 003), so 9:00 AM stays
-- 9:00 AM across daylight saving changes.
--
-- Stand-in until login exists: a member proves who they are
-- with a private member_token, the same way PB-05's manager
-- link uses teams.manager_token. Once login lands, these
-- functions check the caller instead.
--
-- Same rules as 002 and 003: nobody touches the tables
-- directly. Every read and write goes through a security
-- definer function that checks a token first.
--
-- Run after 003_pb05_shift_scheduling.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. MEMBER TOKEN
--
-- Added to PB-05's team_members. Additive only: existing
-- rows get a random token.
-- =========================================================

alter table public.team_members
add column if not exists member_token uuid
not null
default gen_random_uuid();

create unique index if not exists team_members_member_token_key
on public.team_members (member_token);


-- =========================================================
-- 2. WEEKLY AVAILABILITY
--
-- One row per free window. A member with no rows has not
-- saved any availability yet.
-- =========================================================

create table if not exists public.member_weekly_availability (
  id uuid primary key default gen_random_uuid(),

  member_id uuid not null
    references public.team_members(id)
    on delete cascade,

  -- ISO weekday: 1 = Monday ... 7 = Sunday.
  weekday smallint not null,

  -- Minutes after local midnight. end_minute may be 1440,
  -- meaning midnight at the end of the day.
  start_minute smallint not null,
  end_minute smallint not null,

  updated_at timestamptz not null default now(),

  constraint member_weekly_availability_weekday_valid
    check (weekday between 1 and 7),

  constraint member_weekly_availability_start_valid
    check (start_minute between 0 and 1439),

  constraint member_weekly_availability_end_valid
    check (end_minute > start_minute and end_minute <= 1440)
);

create index if not exists member_weekly_availability_member_idx
on public.member_weekly_availability (member_id, weekday, start_minute);


-- =========================================================
-- 3. NO DIRECT TABLE ACCESS
-- =========================================================

alter table public.member_weekly_availability enable row level security;

revoke all on public.member_weekly_availability from anon, authenticated;


-- =========================================================
-- 4. MEMBER CHECK
--
-- Internal helper. Not granted to anyone: the functions
-- below run as the owner and call it themselves.
-- =========================================================

create or replace function public.pb02_require_member(
  p_member_id uuid,
  p_member_token uuid
)
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_member_id is null
    or p_member_token is null
    or not exists (
      select 1
      from public.team_members
      where id = p_member_id
        and member_token = p_member_token
    ) then
    -- Same message for a wrong member and a wrong token, so
    -- the error can't be used to discover member IDs.
    raise exception 'Member not found';
  end if;
end;
$$;

revoke all
on function public.pb02_require_member(uuid, uuid)
from public, anon, authenticated;


-- =========================================================
-- 5. READ MY AVAILABILITY
--
-- Returns the member, their team and their windows as one
-- JSON object. Never returns a token.
-- =========================================================

create or replace function public.get_my_availability(
  p_member_id uuid,
  p_member_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  return jsonb_build_object(
    'member', (
      select jsonb_build_object(
        'id', m.id,
        'display_name', m.display_name,
        'title', m.title
      )
      from public.team_members m
      where m.id = p_member_id
    ),

    'team', (
      select jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'time_zone', t.time_zone
      )
      from public.team_members m
      join public.teams t on t.id = m.team_id
      where m.id = p_member_id
    ),

    'windows', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'weekday', a.weekday,
          'start_minute', a.start_minute,
          'end_minute', a.end_minute
        )
        order by a.weekday, a.start_minute
      )
      from public.member_weekly_availability a
      where a.member_id = p_member_id
    ), '[]'::jsonb),

    'updated_at', (
      select max(a.updated_at)
      from public.member_weekly_availability a
      where a.member_id = p_member_id
    )
  );
end;
$$;


-- =========================================================
-- 6. SAVE MY AVAILABILITY
--
-- Replaces the member's whole pattern in one transaction,
-- so a save never leaves half the old pattern behind.
-- Expects a JSON array of
--   { "weekday": 1-7, "start_minute": 0-1439,
--     "end_minute": 1-1440 }
-- An empty array clears it. Returns how many were saved.
-- =========================================================

create or replace function public.save_my_availability(
  p_member_id uuid,
  p_member_token uuid,
  p_windows jsonb
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_window jsonb;
  v_weekday numeric;
  v_start numeric;
  v_end numeric;
  saved_count integer;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  if p_windows is null or jsonb_typeof(p_windows) <> 'array' then
    raise exception 'Invalid availability window';
  end if;

  if jsonb_array_length(p_windows) > 50 then
    raise exception 'Too many availability windows';
  end if;

  for v_window in
    select value from jsonb_array_elements(p_windows)
  loop
    if jsonb_typeof(v_window) <> 'object'
      or jsonb_typeof(v_window -> 'weekday') is distinct from 'number'
      or jsonb_typeof(v_window -> 'start_minute') is distinct from 'number'
      or jsonb_typeof(v_window -> 'end_minute') is distinct from 'number' then
      raise exception 'Invalid availability window';
    end if;

    v_weekday := (v_window ->> 'weekday')::numeric;
    v_start := (v_window ->> 'start_minute')::numeric;
    v_end := (v_window ->> 'end_minute')::numeric;

    if v_weekday <> trunc(v_weekday)
      or v_start <> trunc(v_start)
      or v_end <> trunc(v_end)
      or v_weekday not between 1 and 7
      or v_start not between 0 and 1439
      or v_end <= v_start
      or v_end > 1440 then
      raise exception 'Invalid availability window';
    end if;
  end loop;

  if exists (
    with windows as (
      select
        (value ->> 'weekday')::numeric::smallint as weekday,
        (value ->> 'start_minute')::numeric::smallint as start_minute,
        (value ->> 'end_minute')::numeric::smallint as end_minute,
        ordinality
      from jsonb_array_elements(p_windows) with ordinality
    )
    select 1
    from windows a
    join windows b
      on a.weekday = b.weekday
      and a.ordinality < b.ordinality
      and a.start_minute < b.end_minute
      and b.start_minute < a.end_minute
  ) then
    raise exception 'Availability windows overlap';
  end if;

  -- Two saves at once from the same member would otherwise
  -- interleave their delete and insert.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_member_id::text, 0)
  );

  delete from public.member_weekly_availability
  where member_id = p_member_id;

  insert into public.member_weekly_availability (
    member_id,
    weekday,
    start_minute,
    end_minute
  )
  select
    p_member_id,
    (value ->> 'weekday')::numeric::smallint,
    (value ->> 'start_minute')::numeric::smallint,
    (value ->> 'end_minute')::numeric::smallint
  from jsonb_array_elements(p_windows);

  get diagnostics saved_count = row_count;
  return saved_count;
end;
$$;


-- =========================================================
-- 7. READ A TEAM'S AVAILABILITY
--
-- For the manager's shift schedule (PB-05). Returns
--   { "<member id>": [windows] | null, ... }
-- with null for anyone who hasn't saved availability, plus
-- the team's time zone. Checks the PB-05 manager token.
-- =========================================================

create or replace function public.get_team_weekly_availability(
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

  return jsonb_build_object(
    'time_zone', (
      select t.time_zone
      from public.teams t
      where t.id = p_team_id
    ),

    'members', coalesce((
      select jsonb_object_agg(
        m.id,
        (
          select jsonb_agg(
            jsonb_build_object(
              'weekday', a.weekday,
              'start_minute', a.start_minute,
              'end_minute', a.end_minute
            )
            order by a.weekday, a.start_minute
          )
          from public.member_weekly_availability a
          where a.member_id = m.id
        )
      )
      from public.team_members m
      where m.team_id = p_team_id
    ), '{}'::jsonb)
  );
end;
$$;


-- =========================================================
-- 8. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_my_availability(uuid, uuid) from public, anon, authenticated;
revoke all on function public.save_my_availability(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.get_team_weekly_availability(uuid, uuid) from public, anon, authenticated;

grant execute on function public.get_my_availability(uuid, uuid) to anon, authenticated;
grant execute on function public.save_my_availability(uuid, uuid, jsonb) to anon, authenticated;
grant execute on function public.get_team_weekly_availability(uuid, uuid) to anon, authenticated;


commit;
