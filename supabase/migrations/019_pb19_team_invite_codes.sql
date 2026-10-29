-- =========================================================
-- SCHEDADDLE PB-19
-- Invite Members with a Team Code
--
-- A team has one invite code at a time, like
-- SCRUM1-A4F2-K9QM, and whoever enters it joins the team as
-- a member:
--
--   SCRUM1     the team's name in capitals, letters and
--              digits only, at most 6 (TEAM if that leaves
--              nothing)
--   A4F2-K9QM  8 random characters from the 32 that can't
--              be mistaken for each other (no I, O, 0 or 1),
--              so a code can't be guessed: 32^8 is about
--              10^12
--
-- Case, spaces and hyphens don't matter when joining. A
-- code works for 7 days. Showing a team's invite makes a
-- code if the team has none that works, and "Regenerate
-- Code" makes a new one: the old one stops working at once.
--
-- Admins and managers see and share the code; members ask
-- them for it. Members who never signed in, like the demo
-- seeds whose tokens are in the repo, get no code whatever
-- their role: every real admin or manager signed in to
-- create or join their team. Joining needs a signed-in
-- account (an account key, see 018) and counts towards the
-- same limits as creating a team. A team has at most 200
-- members, and at most 50 of them new in a day. A code that
-- doesn't match a team, has been replaced or has expired is
-- refused with a message saying which, and nobody joins.
-- There are no email invites yet: there is no email
-- service.
--
-- Same rules as 006: nobody touches the table directly, and
-- every read and write goes through a security definer
-- function that checks a member token or account key first.
--
-- Additive: one new table and three new functions.
-- Run after 018_pb18_team_roles.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. INVITE CODES
--
-- Every code a team has had. Replaced codes are kept, so
-- someone with an old one is told it was replaced, not that
-- it doesn't exist.
-- =========================================================

create table if not exists public.team_invite_codes (
  -- As shown, with its hyphens.
  code text primary key,

  team_id uuid not null
    references public.teams(id)
    on delete cascade,

  -- Who made it. Kept when they leave the team.
  created_by_member_id uuid
    references public.team_members(id)
    on delete set null,

  created_at timestamptz not null default now(),
  expires_at timestamptz not null,

  -- When a newer code replaced it.
  revoked_at timestamptz,

  constraint team_invite_codes_code_valid
    check (code ~ '^[A-Z0-9]{1,6}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$'),

  constraint team_invite_codes_expiry_valid
    check (expires_at > created_at)
);

-- Joining looks a code up without its hyphens.
create unique index if not exists team_invite_codes_compact_key
on public.team_invite_codes (replace(code, '-', ''));

-- One code per team at a time. One that expired still
-- counts until the next code revokes it.
create unique index if not exists team_invite_codes_one_live_key
on public.team_invite_codes (team_id)
where revoked_at is null;

-- For the limit in regenerate_team_invite.
create index if not exists team_invite_codes_team_id_created_at_idx
on public.team_invite_codes (team_id, created_at desc);


-- =========================================================
-- 2. NO DIRECT TABLE ACCESS
-- =========================================================

alter table public.team_invite_codes enable row level security;

revoke all on public.team_invite_codes from anon, authenticated;


-- =========================================================
-- 3. CODE PREFIX
--
-- Internal helper: the start of a team's codes, from its
-- name. 'Scrum 1' gives SCRUM1, 'Night Shift' gives NIGHTS,
-- and a name without letters or digits gives TEAM. Reads no
-- tables, so like pb17_clean it runs as the caller. Not
-- granted to anyone.
-- =========================================================

create or replace function public.pb19_code_prefix(p_name text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select coalesce(
    nullif(left(regexp_replace(upper(p_name), '[^A-Z0-9]', '', 'g'), 6), ''),
    'TEAM'
  )
$$;

revoke all
on function public.pb19_code_prefix(text)
from public, anon, authenticated;


-- =========================================================
-- 4. RANDOM PART
--
-- Internal helper: the 8 random characters, as XXXX-XXXX.
-- gen_random_uuid() draws from the server's cryptographic
-- random source, so no extension is needed. Bytes 0-5, 7
-- and 9 of a new UUID are wholly random (the others carry
-- its version and variant), and 256 is a multiple of 32, so
-- each character is equally likely. Reads no tables, so it
-- runs as the caller. Not granted to anyone.
-- =========================================================

create or replace function public.pb19_random_part()
returns text
language plpgsql
volatile
set search_path = pg_catalog
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_chars text := '';
  v_position integer;
begin
  foreach v_position in array array[0, 1, 2, 3, 4, 5, 7, 9] loop
    v_chars := v_chars || substr(v_alphabet, get_byte(v_bytes, v_position) % 32 + 1, 1);
  end loop;

  return left(v_chars, 4) || '-' || right(v_chars, 4);
end;
$$;

revoke all
on function public.pb19_random_part()
from public, anon, authenticated;


-- =========================================================
-- 5. NEW CODE
--
-- Internal helper: replaces the team's code with a new one
-- that works for 7 days, and returns it. The caller holds
-- the team's row lock. A new code matching an old one is
-- about a one in 10^12 chance, so it simply tries again, up
-- to 5 times. Not granted to anyone.
-- =========================================================

create or replace function public.pb19_new_code(
  p_team_id uuid,
  p_member_id uuid
)
returns public.team_invite_codes
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_prefix text;
  v_code public.team_invite_codes;
  v_constraint text;
begin
  select public.pb19_code_prefix(t.name)
  into v_prefix
  from public.teams t
  where t.id = p_team_id;

  -- A code that has already expired is revoked after its
  -- expiry, so it still reads as expired, not replaced.
  update public.team_invite_codes
  set revoked_at = now()
  where team_id = p_team_id
    and revoked_at is null;

  for v_try in 0..5 loop
    begin
      insert into public.team_invite_codes (
        code,
        team_id,
        created_by_member_id,
        expires_at
      )
      values (
        v_prefix || '-' || public.pb19_random_part(),
        p_team_id,
        p_member_id,
        now() + interval '7 days'
      )
      returning * into v_code;

      return v_code;
    exception
      when unique_violation then
        get stacked diagnostics v_constraint = constraint_name;

        -- Only a clash with another code is worth a retry.
        if v_constraint not in ('team_invite_codes_pkey', 'team_invite_codes_compact_key') then
          raise;
        end if;
    end;
  end loop;

  raise exception 'Couldn''t make a new code. Try again';
end;
$$;

revoke all
on function public.pb19_new_code(uuid, uuid)
from public, anon, authenticated;


-- =========================================================
-- 6. THE TEAM'S CODE (AC 1)
--
-- For the team's admins and managers who have signed in:
-- its code, made now if it has none that works. Returns
--   { "code": text, "expires_at": timestamptz,
--     "created_at": timestamptz, "team_name": text,
--     "time_zone": text }
-- =========================================================

create or replace function public.get_team_invite(
  p_member_id uuid,
  p_member_token uuid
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
  v_code public.team_invite_codes;
begin
  v_me := public.pb18_member(p_member_id, p_member_token);

  -- The lock set_member_role takes, so this doesn't overlap a
  -- role change, and two first views at once make one code.
  perform 1
  from public.teams
  where id = v_me.team_id
  for update;

  -- Read again now that the lock is held: a manager who was
  -- just made a member gets no code.
  select m.role, m.account_key
  into v_role, v_account_key
  from public.team_members m
  where m.id = v_me.id;

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'Only a team admin or manager can invite people';
  end if;

  -- Members who never signed in, like the shared demo seeds,
  -- can't hand out codes: the seeds' tokens are in the repo,
  -- so anyone could act as them. Every real admin or manager
  -- signed in to create or join their team. Same message as
  -- above, so it gives nothing away.
  if v_account_key is null then
    raise exception 'Only a team admin or manager can invite people';
  end if;

  select *
  into v_code
  from public.team_invite_codes
  where team_id = v_me.team_id
    and revoked_at is null
    and expires_at > now();

  if not found then
    v_code := public.pb19_new_code(v_me.team_id, v_me.id);
  end if;

  return (
    select jsonb_build_object(
      'code', v_code.code,
      'expires_at', v_code.expires_at,
      'created_at', v_code.created_at,
      'team_name', t.name,
      'time_zone', t.time_zone
    )
    from public.teams t
    where t.id = v_me.team_id
  );
end;
$$;


-- =========================================================
-- 7. NEW CODE ON REQUEST
--
-- "Regenerate Code": replaces the team's code, so the old
-- one stops working at once, and returns the new one like
-- get_team_invite, to the same admins and managers. At most
-- 20 codes per team a day, whoever makes them.
-- =========================================================

create or replace function public.regenerate_team_invite(
  p_member_id uuid,
  p_member_token uuid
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
  v_code public.team_invite_codes;
begin
  v_me := public.pb18_member(p_member_id, p_member_token);

  -- Same lock and checks as get_team_invite.
  perform 1
  from public.teams
  where id = v_me.team_id
  for update;

  select m.role, m.account_key
  into v_role, v_account_key
  from public.team_members m
  where m.id = v_me.id;

  if v_role is null or v_role not in ('admin', 'manager') then
    raise exception 'Only a team admin or manager can invite people';
  end if;

  if v_account_key is null then
    raise exception 'Only a team admin or manager can invite people';
  end if;

  if (
    select count(*)
    from public.team_invite_codes
    where team_id = v_me.team_id
      and created_at > now() - interval '24 hours'
  ) >= 20 then
    raise exception 'You''ve made too many new codes today. Try again tomorrow';
  end if;

  v_code := public.pb19_new_code(v_me.team_id, v_me.id);

  return (
    select jsonb_build_object(
      'code', v_code.code,
      'expires_at', v_code.expires_at,
      'created_at', v_code.created_at,
      'team_name', t.name,
      'time_zone', t.time_zone
    )
    from public.teams t
    where t.id = v_me.team_id
  );
end;
$$;


-- =========================================================
-- 8. JOIN WITH A CODE (AC 2, AC 3)
--
-- The signed-in account joins the code's team as a member,
-- under p_display_name (the app sends the account's name).
-- Returns
--   { "team_id": uuid, "team_name": text,
--     "member_id": uuid, "already_member": boolean }
-- An account already on the team gets its membership back,
-- with already_member true, and nothing changes.
--
-- A code that doesn't match a team, has been replaced or
-- has expired is refused, saying which (AC 3). Joining
-- counts towards create_team's limits for the account, and
-- a team has at most 200 members, at most 50 of them new in
-- a day.
-- =========================================================

create or replace function public.join_team_with_code(
  p_account_key text,
  p_code text,
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_key text;
  -- Case, spaces and hyphens don't matter.
  v_compact text := upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
  v_display_name text := public.pb17_clean(p_display_name);
  v_code public.team_invite_codes;
  v_team public.teams;
  v_member_id uuid;
begin
  v_key := public.pb18_require_account(p_account_key);

  if v_compact is null or v_compact = '' then
    raise exception 'Enter an invite code';
  end if;

  -- No code is longer than 14 characters without hyphens.
  select *
  into v_code
  from public.team_invite_codes c
  where replace(c.code, '-', '') = v_compact
    and char_length(v_compact) <= 20;

  if not found then
    raise exception 'That code doesn''t match a team. Check it and try again';
  end if;

  -- One join or new team per account at a time, as in
  -- create_team, then one change per team at a time, as in
  -- set_member_role. Both are taken before the checks below,
  -- so a double click can't add the account twice and two
  -- joins at once can't both pass the counts.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('pb18:' || v_key, 0)
  );

  select *
  into v_team
  from public.teams
  where id = v_code.team_id
  for update;

  -- Read the code again now that the locks are held: if a
  -- new code replaced it meanwhile, it no longer works.
  select *
  into v_code
  from public.team_invite_codes
  where code = v_code.code;

  -- Gone if the team was deleted meanwhile.
  if not found then
    raise exception 'That code doesn''t match a team. Check it and try again';
  end if;

  if v_code.revoked_at is not null and v_code.revoked_at < v_code.expires_at then
    raise exception 'That code has been replaced. Ask a team admin for the new one';
  end if;

  if v_code.expires_at <= now() then
    raise exception 'This code expired on %. Ask a team admin to send you a new one',
      to_char(v_code.expires_at at time zone v_team.time_zone, 'FMDD FMMonth');
  end if;

  select m.id
  into v_member_id
  from public.team_members m
  where m.team_id = v_team.id
    and m.account_key = v_key;

  if found then
    return jsonb_build_object(
      'team_id', v_team.id,
      'team_name', v_team.name,
      'member_id', v_member_id,
      'already_member', true
    );
  end if;

  if v_display_name is null then
    raise exception 'Add your name before joining a team';
  end if;

  if char_length(v_display_name) > 80 then
    v_display_name := left(v_display_name, 80);
  end if;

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

  if (
    select count(*)
    from public.team_members
    where team_id = v_team.id
  ) >= 200 then
    raise exception 'This team is full';
  end if;

  -- Anyone holding a live code could otherwise call this
  -- directly with made-up account keys (see 018, section 5)
  -- and fill the team to 200. This keeps that to 50 a day,
  -- until an admin regenerates the code. It comes after the
  -- check above, so a team that is full says so.
  if (
    select count(*)
    from public.team_members
    where team_id = v_team.id
      and created_at > now() - interval '24 hours'
  ) >= 50 then
    raise exception 'This team has had a lot of new members today. Try again tomorrow';
  end if;

  insert into public.team_members (
    team_id,
    display_name,
    role,
    account_key
  )
  values (
    v_team.id,
    v_display_name,
    'member',
    v_key
  )
  returning id into v_member_id;

  return jsonb_build_object(
    'team_id', v_team.id,
    'team_name', v_team.name,
    'member_id', v_member_id,
    'already_member', false
  );
end;
$$;


-- =========================================================
-- 9. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_team_invite(uuid, uuid) from public, anon, authenticated;
revoke all on function public.regenerate_team_invite(uuid, uuid) from public, anon, authenticated;
revoke all on function public.join_team_with_code(text, text, text) from public, anon, authenticated;

grant execute on function public.get_team_invite(uuid, uuid) to anon, authenticated;
grant execute on function public.regenerate_team_invite(uuid, uuid) to anon, authenticated;
grant execute on function public.join_team_with_code(text, text, text) to anon, authenticated;


commit;
