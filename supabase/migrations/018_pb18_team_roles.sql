-- =========================================================
-- SCHEDADDLE PB-18
-- Team Roles and Permissions
--
-- People who sign in can create teams, and each member of a
-- team has one of three roles:
--
--   admin    everything a manager can do, and changes
--            members' roles. Whoever creates a team is its
--            admin, and a team always keeps at least one.
--   manager  builds and publishes the schedule and approves
--            swaps (PB-05, PB-06).
--   member   sees the team and posts announcements (PB-17),
--            like everyone else.
--
-- There is no users table. A signed-in person is linked to
-- their memberships by an account key: an HMAC of their
-- Google / Microsoft account ID that only the app's server
-- can work out, because it needs AUTH_SECRET (see
-- schedaddle/src/lib/auth/account-key.ts). Like a member
-- token, whoever holds the key acts as that account, so no
-- function ever returns one. Members added without signing
-- in, like the demo seeds, have no key.
--
-- The schedule functions (003, 004) still check the team's
-- manager_token. get_schedule_link hands it only to admins
-- and managers, and it changes whenever someone loses those
-- powers, so a link they kept stops working.
--
-- get_member_links (004) now leaves out members who have
-- signed in. They open their own swap page, so a manager no
-- longer needs, or gets, their private link.
--
-- Same rules as 006: nobody touches the tables directly, and
-- every read and write goes through a security definer
-- function that checks a member token or account key first.
--
-- Additive: two new columns, a wider role check, five new
-- functions, and get_member_links replaced in place.
-- Run after 017_pb16_pending_responses.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. ROLES
--
-- 003 only knew manager and member.
-- =========================================================

alter table public.team_members
drop constraint if exists team_members_role_valid;

alter table public.team_members
add constraint team_members_role_valid
check (role in ('admin', 'manager', 'member'));


-- =========================================================
-- 2. ACCOUNT LINK
--
-- The signed-in account a membership belongs to, or null.
-- An account is on a team at most once.
-- =========================================================

alter table public.team_members
add column if not exists account_key text;

alter table public.team_members
drop constraint if exists team_members_account_key_valid;

alter table public.team_members
add constraint team_members_account_key_valid
check (account_key is null or account_key ~ '^[0-9a-f]{64}$');

create unique index if not exists team_members_team_id_account_key_key
on public.team_members (team_id, account_key)
where account_key is not null;

create index if not exists team_members_account_key_idx
on public.team_members (account_key)
where account_key is not null;


-- =========================================================
-- 3. TEAM DESCRIPTION
--
-- Optional, shown under the team's name. Whitespace of any
-- kind isn't a description (see 015).
-- =========================================================

alter table public.teams
add column if not exists description text;

alter table public.teams
drop constraint if exists teams_description_valid;

alter table public.teams
add constraint teams_description_valid
check (
  description is null
  or (description ~ '[^[:space:]]' and char_length(description) <= 280)
);


-- =========================================================
-- 4. MEMBER CHECK
--
-- Internal helper, like pb02_require_member, that also
-- returns the member's row. Not granted to anyone.
-- =========================================================

create or replace function public.pb18_member(
  p_member_id uuid,
  p_member_token uuid
)
returns public.team_members
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_member public.team_members;
begin
  select *
  into v_member
  from public.team_members
  where id = p_member_id
    and member_token = p_member_token;

  -- Same message for a wrong member and a wrong token, so
  -- the error can't be used to discover member IDs.
  if p_member_id is null or p_member_token is null or not found then
    raise exception 'Member not found';
  end if;

  return v_member;
end;
$$;

revoke all
on function public.pb18_member(uuid, uuid)
from public, anon, authenticated;


-- =========================================================
-- 5. ACCOUNT CHECK
--
-- Internal helper: returns the account key if it looks like
-- one. The database can't tell a real key from a made-up
-- one (only the app's server can), but a made-up key only
-- ever reaches the teams made with it. Reads no tables, so
-- like pb17_clean it runs as the caller. Not granted to
-- anyone.
-- =========================================================

create or replace function public.pb18_require_account(
  p_account_key text
)
returns text
language plpgsql
immutable
set search_path = pg_catalog
as $$
begin
  if p_account_key is null or p_account_key !~ '^[0-9a-f]{64}$' then
    raise exception 'Sign in again to continue';
  end if;

  return p_account_key;
end;
$$;

revoke all
on function public.pb18_require_account(text)
from public, anon, authenticated;


-- =========================================================
-- 6. CREATE A TEAM (AC 1)
--
-- The signed-in account becomes the new team's admin, under
-- p_display_name (the app sends the account's name). Returns
--   { "team_id": uuid, "member_id": uuid }
--
-- Limits each account to 10 new memberships a day and 50 in
-- all. They count memberships, so joining a team (PB-19)
-- counts too. They hold for everyone who signs in through
-- the app, whose server works out the key; like 010's
-- create_public_event, they can't stop a script that calls
-- this directly with made-up keys (see section 5).
-- =========================================================

create or replace function public.create_team(
  p_account_key text,
  p_name text,
  p_description text default null,
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_key text;
  v_name text := public.pb17_clean(p_name);
  v_description text := public.pb17_clean(p_description);
  v_display_name text := public.pb17_clean(p_display_name);
  v_team_id uuid;
  v_member_id uuid;
begin
  v_key := public.pb18_require_account(p_account_key);

  if v_name is null then
    raise exception 'Give the team a name';
  end if;

  if char_length(v_name) > 80 then
    raise exception 'Team names can be up to 80 characters';
  end if;

  if char_length(v_description) > 280 then
    raise exception 'Descriptions can be up to 280 characters';
  end if;

  if v_display_name is null then
    raise exception 'Add your name before creating a team';
  end if;

  if char_length(v_display_name) > 80 then
    v_display_name := left(v_display_name, 80);
  end if;

  -- Two creates at once from the same account would otherwise
  -- both pass the counts below.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('pb18:' || v_key, 0)
  );

  if (
    select count(*)
    from public.team_members
    where account_key = v_key
      and created_at > now() - interval '24 hours'
  ) >= 10 then
    raise exception 'You''ve created or joined too many teams today. Try again tomorrow';
  end if;

  if (
    select count(*)
    from public.team_members
    where account_key = v_key
  ) >= 50 then
    raise exception 'You can be on at most 50 teams';
  end if;

  insert into public.teams (
    name,
    description
  )
  values (
    v_name,
    v_description
  )
  returning id into v_team_id;

  insert into public.team_members (
    team_id,
    display_name,
    role,
    account_key
  )
  values (
    v_team_id,
    v_display_name,
    'admin',
    v_key
  )
  returning id into v_member_id;

  return jsonb_build_object(
    'team_id', v_team_id,
    'member_id', v_member_id
  );
end;
$$;


-- =========================================================
-- 7. MY TEAMS
--
-- Every team the account is on, most recently joined first.
-- Returns each membership's member token, but only to the
-- holder of that account's key: the app's server, acting
-- for the signed-in user. The server then uses the token
-- like any other member would.
-- =========================================================

create or replace function public.get_my_teams(
  p_account_key text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_key text;
begin
  v_key := public.pb18_require_account(p_account_key);

  return jsonb_build_object(
    'teams', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'team_id', t.id,
          'team_name', t.name,
          'member_id', m.id,
          'member_token', m.member_token,
          'role', m.role,
          'title', m.title,
          'display_name', m.display_name,
          'joined_at', m.created_at
        )
        order by m.created_at desc, t.name, m.id
      )
      from public.team_members m
      join public.teams t on t.id = m.team_id
      where m.account_key = v_key
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 8. A TEAM'S OVERVIEW (AC 2)
--
-- The member's team, their role, and everyone on the team
-- with their role: admins, then managers, then members.
-- signed_in says whether a member has linked an account.
-- Never returns a token or an account key.
-- =========================================================

create or replace function public.get_team_overview(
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

  return jsonb_build_object(
    'team', (
      select jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'description', t.description,
        'time_zone', t.time_zone,
        'created_at', t.created_at
      )
      from public.teams t
      where t.id = v_me.team_id
    ),

    'me', jsonb_build_object(
      'id', v_me.id,
      'role', v_me.role
    ),

    'members', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'display_name', m.display_name,
          'title', m.title,
          'role', m.role,
          'is_me', m.id = v_me.id,
          'signed_in', m.account_key is not null,
          'joined_at', m.created_at
        )
        order by
          case m.role when 'admin' then 0 when 'manager' then 1 else 2 end,
          m.display_name,
          m.id
      )
      from public.team_members m
      where m.team_id = v_me.team_id
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 9. CHANGE A MEMBER'S ROLE (AC 3)
--
-- Only an admin can, and never so that the team is left
-- without an admin (an admin stepping down included).
-- Taking manager powers away from someone (admin or manager
-- to member) gives the team a new manager_token, so a
-- schedule link they kept stops working. Changing a member
-- to the role they already have does nothing.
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
  end if;
end;
$$;


-- =========================================================
-- 10. OPEN THE SCHEDULE (AC 3)
--
-- Hands the team's manager_token to its admins and managers,
-- so the app can open the PB-05 schedule for them. Returns
--   { "team_id": uuid, "manager_token": uuid }
-- =========================================================

create or replace function public.get_schedule_link(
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

  if v_me.role not in ('admin', 'manager') then
    raise exception 'Only a team admin or manager can open the schedule';
  end if;

  return (
    select jsonb_build_object(
      'team_id', t.id,
      'manager_token', t.manager_token
    )
    from public.teams t
    where t.id = v_me.team_id
  );
end;
$$;


-- =========================================================
-- 11. MEMBER LINKS FOR THE MANAGER
--
-- Same as 004, but only for members who haven't signed in.
-- A signed-in member's token is theirs alone: handing it to
-- the manager would let the manager act as them.
-- =========================================================

create or replace function public.get_member_links(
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
      and m.account_key is null
  ), '[]'::jsonb);
end;
$$;


-- =========================================================
-- 12. WHO CAN CALL WHAT
--
-- get_member_links keeps its grants from 004.
-- =========================================================

revoke all on function public.create_team(text, text, text, text) from public, anon, authenticated;
revoke all on function public.get_my_teams(text) from public, anon, authenticated;
revoke all on function public.get_team_overview(uuid, uuid) from public, anon, authenticated;
revoke all on function public.set_member_role(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.get_schedule_link(uuid, uuid) from public, anon, authenticated;

grant execute on function public.create_team(text, text, text, text) to anon, authenticated;
grant execute on function public.get_my_teams(text) to anon, authenticated;
grant execute on function public.get_team_overview(uuid, uuid) to anon, authenticated;
grant execute on function public.set_member_role(uuid, uuid, uuid, text) to anon, authenticated;
grant execute on function public.get_schedule_link(uuid, uuid) to anon, authenticated;


commit;
