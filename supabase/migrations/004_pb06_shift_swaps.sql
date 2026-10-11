-- =========================================================
-- SCHEDADDLE PB-06
-- Shift Swap with Teammate and Manager Approval
--
-- A team member offers one of their shifts for a teammate's.
-- The teammate answers first, then the manager. The schedule
-- only changes when the manager approves, and then both
-- shifts change together.
--
-- Stand-in until login exists: each team member has a
-- private link carrying their member_token, the same way the
-- manager's link works in 003.
--
-- Also replaces assign_shift from 003: reassigning a shift
-- cancels any open swap it's in, because the swap was agreed
-- for the old assignment.
--
-- Same rules as 002 and 003: no direct table access.
-- =========================================================

begin;


-- =========================================================
-- 1. MEMBER LINKS
-- =========================================================

alter table public.team_members
add column if not exists member_token uuid
not null
default gen_random_uuid();

create unique index if not exists team_members_member_token_key
on public.team_members (member_token);

-- Lets swaps require both of their shifts to be on the
-- swap's team.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'shifts_team_id_id_key'
  ) then
    alter table public.shifts
    add constraint shifts_team_id_id_key unique (team_id, id);
  end if;
end;
$$;


-- =========================================================
-- 2. SWAP REQUESTS
-- =========================================================

create table if not exists public.shift_swaps (
  id uuid primary key default gen_random_uuid(),

  team_id uuid not null
    references public.teams(id)
    on delete cascade,

  -- Who asked, and the shift they're giving up.
  requester_id uuid not null,
  requester_shift_id uuid not null,

  -- Who they asked, and the shift they'd take.
  teammate_id uuid not null,
  teammate_shift_id uuid not null,

  reason text not null,

  status text not null default 'pending_teammate',
  teammate_responded_at timestamptz,
  manager_responded_at timestamptz,
  created_at timestamptz not null default now(),

  constraint shift_swaps_status_valid
    check (status in (
      'pending_teammate',
      'pending_manager',
      'approved',
      'declined',
      'cancelled'
    )),

  constraint shift_swaps_reason_not_blank
    check (length(trim(reason)) > 0),

  constraint shift_swaps_reason_length
    check (char_length(reason) <= 500),

  constraint shift_swaps_two_people
    check (requester_id <> teammate_id),

  constraint shift_swaps_two_shifts
    check (requester_shift_id <> teammate_shift_id),

  constraint shift_swaps_requester_on_team
    foreign key (team_id, requester_id)
    references public.team_members (team_id, id)
    on delete cascade,

  constraint shift_swaps_teammate_on_team
    foreign key (team_id, teammate_id)
    references public.team_members (team_id, id)
    on delete cascade,

  constraint shift_swaps_requester_shift_on_team
    foreign key (team_id, requester_shift_id)
    references public.shifts (team_id, id)
    on delete cascade,

  constraint shift_swaps_teammate_shift_on_team
    foreign key (team_id, teammate_shift_id)
    references public.shifts (team_id, id)
    on delete cascade
);

create index if not exists shift_swaps_team_id_status_idx
on public.shift_swaps (team_id, status);

alter table public.shift_swaps enable row level security;

revoke all on public.shift_swaps from anon, authenticated;


-- =========================================================
-- 3. MEMBER CHECK
--
-- Internal helper, like pb05_require_manager.
-- =========================================================

create or replace function public.pb06_member_from_token(
  p_member_token uuid
)
returns public.team_members
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_member public.team_members;
begin
  select *
  into v_member
  from public.team_members
  where member_token = p_member_token;

  if p_member_token is null or not found then
    raise exception 'Member not found';
  end if;

  return v_member;
end;
$$;

revoke all
on function public.pb06_member_from_token(uuid)
from public, anon, authenticated;


-- =========================================================
-- 4. SWAP AS JSON
--
-- Internal helper: one swap with both shifts, for the read
-- functions below. Never includes tokens.
-- =========================================================

create or replace function public.pb06_swap_json(
  p_swap public.shift_swaps
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p_swap.id,
    'status', p_swap.status,
    'reason', p_swap.reason,
    'requester_id', p_swap.requester_id,
    'teammate_id', p_swap.teammate_id,
    'created_at', p_swap.created_at,
    'teammate_responded_at', p_swap.teammate_responded_at,
    'manager_responded_at', p_swap.manager_responded_at,
    'requester_shift', (
      select jsonb_build_object(
        'id', s.id, 'position', s.position,
        'starts_at', s.starts_at, 'ends_at', s.ends_at,
        'member_id', s.member_id, 'published_at', s.published_at
      )
      from public.shifts s
      where s.id = p_swap.requester_shift_id
    ),
    'teammate_shift', (
      select jsonb_build_object(
        'id', s.id, 'position', s.position,
        'starts_at', s.starts_at, 'ends_at', s.ends_at,
        'member_id', s.member_id, 'published_at', s.published_at
      )
      from public.shifts s
      where s.id = p_swap.teammate_shift_id
    )
  );
$$;

revoke all
on function public.pb06_swap_json(public.shift_swaps)
from public, anon, authenticated;


-- =========================================================
-- 5. A MEMBER'S SWAP PAGE
--
-- The member, their team, the published shifts overlapping
-- [p_from, p_to), the swaps they're part of (open ones, and
-- ones decided in the last 30 days), and which shifts are
-- tied up in anyone's open swap. Drafts stay hidden: only
-- the published schedule is real to the team.
-- =========================================================

create or replace function public.get_member_swaps(
  p_member_token uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_me public.team_members;
begin
  v_me := public.pb06_member_from_token(p_member_token);

  if p_from is null
    or p_to is null
    or p_to <= p_from
    or p_to - p_from > interval '31 days' then
    raise exception 'Invalid schedule range';
  end if;

  return jsonb_build_object(
    'me', jsonb_build_object(
      'id', v_me.id,
      'display_name', v_me.display_name,
      'title', v_me.title,
      'role', v_me.role
    ),

    'team', (
      select jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'time_zone', t.time_zone
      )
      from public.teams t
      where t.id = v_me.team_id
    ),

    'members', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'display_name', m.display_name,
          'title', m.title,
          'role', m.role
        )
        order by m.id <> v_me.id, m.role = 'manager', m.display_name
      )
      from public.team_members m
      where m.team_id = v_me.team_id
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
      where s.team_id = v_me.team_id
        and s.published_at is not null
        and s.starts_at < p_to
        and s.ends_at > p_from
    ), '[]'::jsonb),

    'swaps', coalesce((
      select jsonb_agg(public.pb06_swap_json(w) order by w.created_at desc)
      from public.shift_swaps w
      where w.team_id = v_me.team_id
        and v_me.id in (w.requester_id, w.teammate_id)
        and (
          w.status in ('pending_teammate', 'pending_manager')
          or w.created_at > now() - interval '30 days'
        )
    ), '[]'::jsonb),

    'shifts_in_open_swaps', coalesce((
      select jsonb_agg(distinct shift_id)
      from (
        select w.requester_shift_id as shift_id
        from public.shift_swaps w
        where w.team_id = v_me.team_id
          and w.status in ('pending_teammate', 'pending_manager')
        union
        select w.teammate_shift_id
        from public.shift_swaps w
        where w.team_id = v_me.team_id
          and w.status in ('pending_teammate', 'pending_manager')
      ) open_shifts
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 6. REQUEST A SWAP (AC 1)
--
-- Both shifts must be published, in the future, and not in
-- another open swap. The request starts out waiting for the
-- teammate. Caps each member at 20 open requests.
-- =========================================================

create or replace function public.request_swap(
  p_member_token uuid,
  p_my_shift_id uuid,
  p_their_shift_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me public.team_members;
  v_mine public.shifts;
  v_theirs public.shifts;
  new_swap_id uuid;
begin
  v_me := public.pb06_member_from_token(p_member_token);

  if p_reason is null or trim(p_reason) = '' then
    raise exception 'Give a reason for the swap';
  end if;

  if char_length(trim(p_reason)) > 500 then
    raise exception 'Reason cannot be longer than 500 characters';
  end if;

  -- Locked so two requests can't claim the same shift at once.
  select * into v_mine
  from public.shifts
  where id = p_my_shift_id
    and team_id = v_me.team_id
  for update;

  if not found or v_mine.member_id is distinct from v_me.id then
    raise exception 'That shift is not yours';
  end if;

  select * into v_theirs
  from public.shifts
  where id = p_their_shift_id
    and team_id = v_me.team_id
  for update;

  if not found or v_theirs.member_id is null or v_theirs.member_id = v_me.id then
    raise exception 'Pick a teammate''s shift';
  end if;

  if v_mine.published_at is null or v_theirs.published_at is null then
    raise exception 'Only published shifts can be swapped';
  end if;

  if v_mine.starts_at <= now() or v_theirs.starts_at <= now() then
    raise exception 'That shift has already started';
  end if;

  if exists (
    select 1
    from public.shift_swaps
    where status in ('pending_teammate', 'pending_manager')
      and (
        requester_shift_id in (v_mine.id, v_theirs.id)
        or teammate_shift_id in (v_mine.id, v_theirs.id)
      )
  ) then
    raise exception 'One of those shifts is already in a swap request';
  end if;

  if (
    select count(*)
    from public.shift_swaps
    where requester_id = v_me.id
      and status in ('pending_teammate', 'pending_manager')
  ) >= 20 then
    raise exception 'Too many open swap requests';
  end if;

  insert into public.shift_swaps (
    team_id,
    requester_id,
    requester_shift_id,
    teammate_id,
    teammate_shift_id,
    reason
  )
  values (
    v_me.team_id,
    v_me.id,
    v_mine.id,
    v_theirs.member_id,
    v_theirs.id,
    trim(p_reason)
  )
  returning id into new_swap_id;

  return new_swap_id;
end;
$$;


-- =========================================================
-- 7. TEAMMATE ANSWERS (AC 2)
--
-- Records the teammate's answer. The schedule does not
-- change here: an approved request moves on to the manager.
-- Returns the swap's new status.
-- =========================================================

create or replace function public.answer_swap(
  p_member_token uuid,
  p_swap_id uuid,
  p_approve boolean
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me public.team_members;
  v_status text;
begin
  v_me := public.pb06_member_from_token(p_member_token);

  if p_approve is null then
    raise exception 'Say yes or no';
  end if;

  update public.shift_swaps
  set
    status = case when p_approve then 'pending_manager' else 'declined' end,
    teammate_responded_at = now()
  where id = p_swap_id
    and teammate_id = v_me.id
    and status = 'pending_teammate'
  returning status into v_status;

  if not found then
    raise exception 'This swap request is no longer waiting for you';
  end if;

  return v_status;
end;
$$;


-- =========================================================
-- 8. REQUESTER CANCELS
-- =========================================================

create or replace function public.cancel_swap(
  p_member_token uuid,
  p_swap_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me public.team_members;
begin
  v_me := public.pb06_member_from_token(p_member_token);

  update public.shift_swaps
  set status = 'cancelled'
  where id = p_swap_id
    and requester_id = v_me.id
    and status in ('pending_teammate', 'pending_manager');

  if not found then
    raise exception 'This swap request can no longer be cancelled';
  end if;
end;
$$;


-- =========================================================
-- 9. THE MANAGER'S VIEW OF SWAPS
--
-- Open swaps, and ones decided in the last 14 days.
-- =========================================================

create or replace function public.get_team_swaps(
  p_team_id uuid,
  p_manager_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);

  return coalesce((
    select jsonb_agg(public.pb06_swap_json(w) order by w.created_at desc)
    from public.shift_swaps w
    where w.team_id = p_team_id
      and (
        w.status in ('pending_teammate', 'pending_manager')
        or w.created_at > now() - interval '14 days'
      )
  ), '[]'::jsonb);
end;
$$;


-- =========================================================
-- 10. MEMBER LINKS FOR THE MANAGER
--
-- Until login exists, the manager hands out each member's
-- private link. Only the manager's token can read them.
-- =========================================================

create or replace function public.get_member_links(
  p_team_id uuid,
  p_manager_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'member_id', m.id,
        'display_name', m.display_name,
        'member_token', m.member_token
      )
      order by m.display_name
    )
    from public.team_members m
    where m.team_id = p_team_id
  ), '[]'::jsonb);
end;
$$;


-- =========================================================
-- 11. MANAGER DECIDES (AC 3, AC 4)
--
-- Approving needs the teammate's yes first, and swaps the
-- people on both shifts in one statement. The shifts stay
-- published: the manager's approval is what lets the change
-- go out. The manager can decline at any open stage.
-- =========================================================

create or replace function public.decide_swap(
  p_team_id uuid,
  p_manager_token uuid,
  p_swap_id uuid,
  p_approve boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_swap public.shift_swaps;
begin
  perform public.pb05_require_manager(p_team_id, p_manager_token);

  if p_approve is null then
    raise exception 'Say yes or no';
  end if;

  select * into v_swap
  from public.shift_swaps
  where id = p_swap_id
    and team_id = p_team_id
  for update;

  if not found or v_swap.status not in ('pending_teammate', 'pending_manager') then
    raise exception 'This swap request is no longer open';
  end if;

  if not p_approve then
    update public.shift_swaps
    set status = 'declined', manager_responded_at = now()
    where id = v_swap.id;
    return;
  end if;

  if v_swap.status <> 'pending_manager' then
    raise exception 'The teammate has not approved this swap yet';
  end if;

  -- Lock both shifts, then make sure the same two people
  -- still hold them. assign_shift cancels swaps whose shifts
  -- change hands, so this only fails if something got past it.
  perform 1
  from public.shifts
  where id in (v_swap.requester_shift_id, v_swap.teammate_shift_id)
  for update;

  if (
    select count(*)
    from public.shifts
    where (id = v_swap.requester_shift_id and member_id = v_swap.requester_id)
       or (id = v_swap.teammate_shift_id and member_id = v_swap.teammate_id)
  ) <> 2 then
    raise exception 'These shifts have changed since the swap was requested';
  end if;

  update public.shifts
  set member_id = case
    when id = v_swap.requester_shift_id then v_swap.teammate_id
    else v_swap.requester_id
  end
  where id in (v_swap.requester_shift_id, v_swap.teammate_shift_id);

  update public.shift_swaps
  set status = 'approved', manager_responded_at = now()
  where id = v_swap.id;
end;
$$;


-- =========================================================
-- 12. ASSIGN_SHIFT, NOW CANCELLING STALE SWAPS
--
-- Same as 003, plus: if the shift changes hands, any open
-- swap it's in is cancelled.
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
declare
  v_previous uuid;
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

  select member_id into v_previous
  from public.shifts
  where id = p_shift_id
    and team_id = p_team_id
  for update;

  if not found then
    raise exception 'Shift not found';
  end if;

  update public.shifts
  set
    member_id = p_member_id,
    published_at = null
  where id = p_shift_id;

  if v_previous is distinct from p_member_id then
    update public.shift_swaps
    set status = 'cancelled'
    where status in ('pending_teammate', 'pending_manager')
      and p_shift_id in (requester_shift_id, teammate_shift_id);
  end if;
end;
$$;


-- =========================================================
-- 13. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_member_swaps(uuid, timestamptz, timestamptz) from public;
revoke all on function public.request_swap(uuid, uuid, uuid, text) from public;
revoke all on function public.answer_swap(uuid, uuid, boolean) from public;
revoke all on function public.cancel_swap(uuid, uuid) from public;
revoke all on function public.get_team_swaps(uuid, uuid) from public;
revoke all on function public.get_member_links(uuid, uuid) from public;
revoke all on function public.decide_swap(uuid, uuid, uuid, boolean) from public;

grant execute on function public.get_member_swaps(uuid, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.request_swap(uuid, uuid, uuid, text) to anon, authenticated;
grant execute on function public.answer_swap(uuid, uuid, boolean) to anon, authenticated;
grant execute on function public.cancel_swap(uuid, uuid) to anon, authenticated;
grant execute on function public.get_team_swaps(uuid, uuid) to anon, authenticated;
grant execute on function public.get_member_links(uuid, uuid) to anon, authenticated;
grant execute on function public.decide_swap(uuid, uuid, uuid, boolean) to anon, authenticated;


commit;
