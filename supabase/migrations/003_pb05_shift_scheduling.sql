-- =========================================================
-- SCHEDADDLE PB-05
-- Assign Shifts Against Submitted Availability
--
-- Teams, their members, shifts, and who is assigned to each.
--
-- Two stand-ins until login exists:
--   * The manager reaches the schedule through a private link
--     carrying the team's manager_token, the same way PB-01's
--     organizer results link works. Once login lands, these
--     functions check the caller's role instead.
--   * teams and team_members are the smallest slice of PB-18
--     (teams with roles) that PB-05 needs. PB-18 extends them.
--
-- Same rules as 002: nobody touches the tables directly.
-- Every read and write goes through a security definer
-- function that checks the manager token first.
--
-- Availability isn't in the database yet (PB-02), so the app
-- checks shifts against it and refuses to publish while
-- conflicts remain. publish_shifts can't check it here.
-- =========================================================

begin;


-- =========================================================
-- 1. TEAMS
-- =========================================================

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,

  -- Shift times are entered and shown in this zone. PB-24
  -- (team defaults) adds the setting to change it.
  time_zone text not null default 'America/Los_Angeles',

  manager_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),

  constraint teams_name_not_blank
    check (length(trim(name)) > 0),

  constraint teams_name_length
    check (char_length(name) <= 80)
);

create unique index if not exists teams_manager_token_key
on public.teams (manager_token);


-- =========================================================
-- 2. TEAM MEMBERS
-- =========================================================

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),

  team_id uuid not null
    references public.teams(id)
    on delete cascade,

  display_name text not null,

  -- What they do on the team, e.g. "RN" or "Front Desk".
  title text,

  role text not null default 'member',
  created_at timestamptz not null default now(),

  constraint team_members_name_not_blank
    check (length(trim(display_name)) > 0),

  constraint team_members_role_valid
    check (role in ('manager', 'member')),

  -- Lets shifts require their member to be on the same team.
  constraint team_members_team_id_id_key
    unique (team_id, id)
);


-- =========================================================
-- 3. SHIFTS
--
-- One person per shift. Two people on the front desk at the
-- same time are two shifts, which keeps swaps (PB-06) simple.
-- =========================================================

create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),

  team_id uuid not null
    references public.teams(id)
    on delete cascade,

  -- What the shift covers, e.g. "Front Desk".
  position text not null,

  starts_at timestamptz not null,
  ends_at timestamptz not null,

  -- Null while the shift is open.
  member_id uuid,

  -- Null while the shift is a draft. Any change to a published
  -- shift clears it, so the conflict check runs again before
  -- the change goes out.
  published_at timestamptz,

  created_at timestamptz not null default now(),

  constraint shifts_valid_time_range
    check (ends_at > starts_at),

  constraint shifts_max_length
    check (ends_at - starts_at <= interval '24 hours'),

  constraint shifts_position_not_blank
    check (length(trim(position)) > 0),

  constraint shifts_position_length
    check (char_length(position) <= 60),

  constraint shifts_member_on_team
    foreign key (team_id, member_id)
    references public.team_members (team_id, id)
    on delete set null (member_id)
);

create index if not exists shifts_team_id_starts_at_idx
on public.shifts (team_id, starts_at);


-- =========================================================
-- 4. NO DIRECT TABLE ACCESS
-- =========================================================

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.shifts enable row level security;

revoke all on public.teams from anon, authenticated;
revoke all on public.team_members from anon, authenticated;
revoke all on public.shifts from anon, authenticated;


-- =========================================================
-- 5. MANAGER CHECK
--
-- Internal helper. Not granted to anyone: the functions
-- below run as the owner and call it themselves. Revoked
-- from anon and authenticated by name, because Supabase's
-- default privileges grant them every new function.
-- =========================================================

create or replace function public.pb05_require_manager(
  p_team_id uuid,
  p_manager_token uuid
)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_team_id is null
    or p_manager_token is null
    or not exists (
      select 1
      from public.teams
      where id = p_team_id
        and manager_token = p_manager_token
    ) then
    -- Same message for a wrong team and a wrong token, so
    -- the error can't be used to discover team IDs.
    raise exception 'Team not found';
  end if;
end;
$$;

revoke all
on function public.pb05_require_manager(uuid, uuid)
from public, anon, authenticated;


-- =========================================================
-- 6. READ A TEAM'S SCHEDULE
--
-- Returns the team, its members and the shifts that overlap
-- [p_from, p_to), as one JSON object. Never returns the token.
-- =========================================================

create or replace function public.get_team_schedule(
  p_team_id uuid,
  p_manager_token uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);

  if p_from is null
    or p_to is null
    or p_to <= p_from
    or p_to - p_from > interval '31 days' then
    raise exception 'Invalid schedule range';
  end if;

  return jsonb_build_object(
    'team', (
      select jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'time_zone', t.time_zone
      )
      from public.teams t
      where t.id = p_team_id
    ),

    'members', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'display_name', m.display_name,
          'title', m.title,
          'role', m.role
        )
        order by m.role = 'manager' desc, m.display_name
      )
      from public.team_members m
      where m.team_id = p_team_id
    ), '[]'::jsonb),

    'shifts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'position', s.position,
          'starts_at', s.starts_at,
          'ends_at', s.ends_at,
          'member_id', s.member_id,
          'published_at', s.published_at
        )
        order by s.starts_at, s.position
      )
      from public.shifts s
      where s.team_id = p_team_id
        and s.starts_at < p_to
        and s.ends_at > p_from
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 7. CREATE A SHIFT
--
-- Optionally assigned straight away. Caps a team at 300
-- shifts in any one week so the table can't be flooded.
-- =========================================================

create or replace function public.create_shift(
  p_team_id uuid,
  p_manager_token uuid,
  p_position text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_member_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_shift_id uuid;
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);

  if p_position is null or trim(p_position) = '' then
    raise exception 'Position cannot be blank';
  end if;

  if char_length(trim(p_position)) > 60 then
    raise exception 'Position cannot be longer than 60 characters';
  end if;

  if p_starts_at is null
    or p_ends_at is null
    or p_ends_at <= p_starts_at then
    raise exception 'Invalid time range';
  end if;

  if p_ends_at - p_starts_at > interval '24 hours' then
    raise exception 'A shift cannot be longer than 24 hours';
  end if;

  if p_member_id is not null and not exists (
    select 1
    from public.team_members
    where id = p_member_id
      and team_id = p_team_id
  ) then
    raise exception 'Member is not on this team';
  end if;

  if (
    select count(*)
    from public.shifts
    where team_id = p_team_id
      and starts_at >= p_starts_at - interval '7 days'
      and starts_at < p_starts_at + interval '7 days'
  ) >= 300 then
    raise exception 'Too many shifts this week';
  end if;

  insert into public.shifts (
    team_id,
    position,
    starts_at,
    ends_at,
    member_id
  )
  values (
    p_team_id,
    trim(p_position),
    p_starts_at,
    p_ends_at,
    p_member_id
  )
  returning id into new_shift_id;

  return new_shift_id;
end;
$$;


-- =========================================================
-- 8. ASSIGN OR UNASSIGN A SHIFT
--
-- Pass a null member to open the shift up again. Puts a
-- published shift back into draft.
-- =========================================================

create or replace function public.assign_shift(
  p_team_id uuid,
  p_manager_token uuid,
  p_shift_id uuid,
  p_member_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);

  if p_member_id is not null and not exists (
    select 1
    from public.team_members
    where id = p_member_id
      and team_id = p_team_id
  ) then
    raise exception 'Member is not on this team';
  end if;

  update public.shifts
  set
    member_id = p_member_id,
    published_at = null
  where id = p_shift_id
    and team_id = p_team_id;

  if not found then
    raise exception 'Shift not found';
  end if;
end;
$$;


-- =========================================================
-- 9. DELETE A SHIFT
-- =========================================================

create or replace function public.delete_shift(
  p_team_id uuid,
  p_manager_token uuid,
  p_shift_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);

  delete from public.shifts
  where id = p_shift_id
    and team_id = p_team_id;

  if not found then
    raise exception 'Shift not found';
  end if;
end;
$$;


-- =========================================================
-- 10. PUBLISH SHIFTS
--
-- Publishes every draft shift starting in [p_from, p_to) and
-- returns how many changed. The app runs the availability
-- check first; see the note at the top.
-- =========================================================

create or replace function public.publish_shifts(
  p_team_id uuid,
  p_manager_token uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  published_count integer;
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);

  if p_from is null
    or p_to is null
    or p_to <= p_from
    or p_to - p_from > interval '31 days' then
    raise exception 'Invalid schedule range';
  end if;

  update public.shifts
  set published_at = now()
  where team_id = p_team_id
    and starts_at >= p_from
    and starts_at < p_to
    and published_at is null;

  get diagnostics published_count = row_count;
  return published_count;
end;
$$;


-- =========================================================
-- 11. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_team_schedule(uuid, uuid, timestamptz, timestamptz) from public;
revoke all on function public.create_shift(uuid, uuid, text, timestamptz, timestamptz, uuid) from public;
revoke all on function public.assign_shift(uuid, uuid, uuid, uuid) from public;
revoke all on function public.delete_shift(uuid, uuid, uuid) from public;
revoke all on function public.publish_shifts(uuid, uuid, timestamptz, timestamptz) from public;

grant execute on function public.get_team_schedule(uuid, uuid, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.create_shift(uuid, uuid, text, timestamptz, timestamptz, uuid) to anon, authenticated;
grant execute on function public.assign_shift(uuid, uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.delete_shift(uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.publish_shifts(uuid, uuid, timestamptz, timestamptz) to anon, authenticated;


commit;
