-- =========================================================
-- SCHEDADDLE PB-18 / PB-19
-- Remove a team member; demotions cancel the invite code
--
-- There was no way to take someone off a team. With invite
-- codes (PB-19), anyone who got hold of a code could join, and
-- an admin could do nothing about it.
--
-- 1. remove_team_member: an admin removes another member.
--    - Only admins who signed in (not the shared demo teams'
--      stand-in members), under the same team lock as role
--      changes, so two admins can't race each other.
--    - Not yourself, and never the last admin.
--    - Removing an admin or manager also gives the team a new
--      manager link and cancels the live invite code, since
--      they could see both.
--    What goes with the member (existing foreign keys): their
--    saved availability, calendar busy times, poll invitations,
--    swap requests, and their booking links with the bookings
--    made on them. Their shifts stay on the schedule as open
--    shifts; their announcements stay, shown as a former member.
--
-- 2. set_member_role: demoting an admin or manager to member
--    now cancels the team's live invite code too (018 already
--    gave the team a new manager link).
--
-- Run after 026_pb13_booking_privacy_and_limits.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. REMOVE A MEMBER
-- =========================================================

create or replace function public.remove_team_member(
  p_member_id uuid,
  p_member_token uuid,
  p_target_member_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_me public.team_members;
  v_my_role text;
  v_my_account text;
  v_target_role text;
begin
  v_me := public.pb18_member(p_member_id, p_member_token);

  -- The same lock as set_member_role: one role change or
  -- removal per team at a time.
  perform 1
  from public.teams
  where id = v_me.team_id
  for update;

  -- Read again now that the lock is held.
  select m.role, m.account_key
  into v_my_role, v_my_account
  from public.team_members m
  where m.id = v_me.id;

  -- The demo teams' stand-in members never signed in and their
  -- tokens are public, so they can't remove anyone. Same
  -- message, so it gives nothing away.
  if v_my_role is distinct from 'admin' or v_my_account is null then
    raise exception 'Only a team admin can remove members';
  end if;

  if p_target_member_id = v_me.id then
    raise exception 'You can''t remove yourself';
  end if;

  select m.role
  into v_target_role
  from public.team_members m
  where m.id = p_target_member_id
    and m.team_id = v_me.team_id;

  if p_target_member_id is null or not found then
    raise exception 'Member is not on this team';
  end if;

  if v_target_role = 'admin' and (
    select count(*)
    from public.team_members
    where team_id = v_me.team_id
      and role = 'admin'
  ) < 2 then
    raise exception 'A team needs at least one admin. Make someone else an admin first';
  end if;

  if v_target_role in ('admin', 'manager') then
    update public.teams
    set manager_token = gen_random_uuid()
    where id = v_me.team_id;

    update public.team_invite_codes
    set revoked_at = now()
    where team_id = v_me.team_id
      and revoked_at is null;
  end if;

  delete from public.team_members
  where id = p_target_member_id;
end;
$$;


-- =========================================================
-- 2. ROLE CHANGES (018's version, plus cancelling the code)
-- =========================================================

create or replace function public.set_member_role(
  p_member_id uuid,
  p_member_token uuid,
  p_target_member_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_me public.team_members;
  v_my_role text;
  v_old_role text;
begin
  v_me := public.pb18_member(p_member_id, p_member_token);

  -- One role change per team at a time, so two admins can't
  -- demote each other at once and leave the team with none.
  -- Anything else that changes roles or removes members
  -- should take the same lock.
  perform 1
  from public.teams
  where id = v_me.team_id
  for update;

  -- Read again now that the lock is held: an admin who was
  -- just demoted must not get one last change in.
  select m.role
  into v_my_role
  from public.team_members m
  where m.id = v_me.id;

  if v_my_role is distinct from 'admin' then
    raise exception 'Only a team admin can change roles';
  end if;

  if p_role is null or p_role not in ('admin', 'manager', 'member') then
    raise exception 'Choose admin, manager or member';
  end if;

  select m.role
  into v_old_role
  from public.team_members m
  where m.id = p_target_member_id
    and m.team_id = v_me.team_id;

  if p_target_member_id is null or not found then
    raise exception 'Member is not on this team';
  end if;

  if v_old_role = p_role then
    return;
  end if;

  if v_old_role = 'admin' and (
    select count(*)
    from public.team_members
    where team_id = v_me.team_id
      and role = 'admin'
  ) < 2 then
    raise exception 'A team needs at least one admin. Make someone else an admin first';
  end if;

  update public.team_members
  set role = p_role
  where id = p_target_member_id;

  if v_old_role in ('admin', 'manager') and p_role = 'member' then
    update public.teams
    set manager_token = gen_random_uuid()
    where id = v_me.team_id;

    -- They could see the team's invite code; stop it working.
    -- An admin or manager gets a new one by opening Invite Members.
    update public.team_invite_codes
    set revoked_at = now()
    where team_id = v_me.team_id
      and revoked_at is null;
  end if;
end;
$$;


-- =========================================================
-- 3. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.remove_team_member(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.remove_team_member(uuid, uuid, uuid) to anon, authenticated;

revoke all on function public.set_member_role(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.set_member_role(uuid, uuid, uuid, text) to anon, authenticated;


commit;
