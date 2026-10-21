-- =========================================================
-- SCHEDADDLE PB-09
-- Booking links show who created them
--
-- Until login is connected to team members, everyone acts as
-- the stand-in member (current-user.ts), so every link said
-- "Riley Chen". Now a link remembers the name of the account
-- that was signed in when it was created (Google / Microsoft),
-- and its public address uses that first name:
--
--   signed in as Kimberly Martinez  → /book/kimberly/30min
--   nobody signed in                → /book/riley/30min
--
-- Links without a host name (all links made before this) keep
-- showing the member's own name.
--
-- Additive: one new column, functions replaced in place.
-- Run after 011_pb09_booking_links.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. HOST NAME
-- =========================================================

alter table public.booking_links
add column if not exists host_name text;

alter table public.booking_links
drop constraint if exists booking_links_host_name_valid;

alter table public.booking_links
add constraint booking_links_host_name_valid
check (host_name is null or length(trim(host_name)) between 1 and 100);


-- =========================================================
-- 2. HANDLE, PER HOST NAME
--
-- Internal helper. Links by the same member and host name
-- share a handle. Otherwise it's the host name's first word
-- (or the member's, without one) in lowercase, with -2, -3 ...
-- added if anyone else already uses it.
-- =========================================================

create or replace function public.pb09_handle_for(
  p_member_id uuid,
  p_host_name text
)
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_name text := nullif(trim(p_host_name), '');
  v_handle text;
  v_base text;
  v_n integer := 1;
begin
  select handle into v_handle
  from public.booking_links
  where member_id = p_member_id
    and host_name is not distinct from v_name
  order by created_at
  limit 1;

  if v_handle is not null then
    return v_handle;
  end if;

  select left(
    regexp_replace(lower(split_part(coalesce(v_name, trim(display_name)), ' ', 1)), '[^a-z0-9]', '', 'g'),
    30
  )
  into v_base
  from public.team_members
  where id = p_member_id;

  if v_base is null or v_base = '' then
    v_base := 'member';
  end if;

  v_handle := v_base;
  while exists (
    select 1
    from public.booking_links
    where handle = v_handle
      and not (member_id = p_member_id and host_name is not distinct from v_name)
  ) loop
    v_n := v_n + 1;
    v_handle := v_base || '-' || v_n;
  end loop;

  return v_handle;
end;
$$;

-- 011's one-argument version: a link with no host name.
create or replace function public.pb09_handle_for(p_member_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select public.pb09_handle_for(p_member_id, null);
$$;

revoke all on function public.pb09_handle_for(uuid) from public, anon, authenticated;
revoke all on function public.pb09_handle_for(uuid, text) from public, anon, authenticated;


-- =========================================================
-- 3. MY BOOKING LINKS
--
-- Now takes the signed-in name, so the handle it returns is
-- the one a new link would get. Replaces 011's version.
-- =========================================================

drop function if exists public.get_my_booking_links(uuid, uuid);

create or replace function public.get_my_booking_links(
  p_member_id uuid,
  p_member_token uuid,
  p_host_name text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tz text;
  v_week_start timestamptz;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  select t.time_zone into v_tz
  from public.team_members m
  join public.teams t on t.id = m.team_id
  where m.id = p_member_id;

  v_week_start := date_trunc('week', now() at time zone v_tz) at time zone v_tz;

  return jsonb_build_object(
    'handle', public.pb09_handle_for(p_member_id, p_host_name),

    'links', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', l.id,
          'handle', l.handle,
          'slug', l.slug,
          'name', l.name,
          'host_name', l.host_name,
          'duration_minutes', l.duration_minutes,
          'buffer_minutes', l.buffer_minutes,
          'max_per_day', l.max_per_day,
          'horizon_days', l.horizon_days,
          'booked_this_week', (
            select count(*)
            from public.bookings b
            where b.link_id = l.id
              and b.starts_at >= v_week_start
              and b.starts_at < v_week_start + interval '7 days'
          )
        )
        order by l.created_at
      )
      from public.booking_links l
      where l.member_id = p_member_id
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 4. CREATE A BOOKING LINK
--
-- Same as 011, plus the signed-in name. Replaces 011's
-- version so there's only one to call.
-- =========================================================

drop function if exists public.create_booking_link(uuid, uuid, text, text, integer, integer, integer, integer);

create or replace function public.create_booking_link(
  p_member_id uuid,
  p_member_token uuid,
  p_slug text,
  p_name text,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_max_per_day integer,
  p_horizon_days integer,
  p_host_name text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  v_handle text;
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_host_name text := nullif(trim(p_host_name), '');
  v_id uuid;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  if not exists (
    select 1
    from public.member_weekly_availability
    where member_id = p_member_id
  ) then
    raise exception 'Save your availability before creating a booking link';
  end if;

  if length(v_name) not between 1 and 80 then
    raise exception 'Link name must be 1 to 80 characters';
  end if;

  if v_host_name is not null and length(v_host_name) > 100 then
    raise exception 'Invalid booking link settings';
  end if;

  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(v_slug) > 40 then
    raise exception 'The address can only use lowercase letters, numbers and dashes';
  end if;

  if p_duration_minutes is null
    or p_duration_minutes not between 5 and 240
    or p_duration_minutes % 5 <> 0
    or p_buffer_minutes is null
    or p_buffer_minutes not between 0 and 120
    or (p_max_per_day is not null and p_max_per_day not between 1 and 50)
    or p_horizon_days is null
    or p_horizon_days not between 1 and 90 then
    raise exception 'Invalid booking link settings';
  end if;

  if (select count(*) from public.booking_links where member_id = p_member_id) >= 20 then
    raise exception 'You can have at most 20 booking links';
  end if;

  -- Two people picking a handle at once must not both get it.
  perform pg_advisory_xact_lock(hashtext('pb09_booking_link_handles'));

  v_handle := public.pb09_handle_for(p_member_id, v_host_name);

  if exists (
    select 1
    from public.booking_links
    where handle = v_handle
      and slug = v_slug
  ) then
    raise exception 'You already have a link at that address';
  end if;

  insert into public.booking_links (
    member_id, handle, slug, name, host_name,
    duration_minutes, buffer_minutes, max_per_day, horizon_days
  )
  values (
    p_member_id, v_handle, v_slug, v_name, v_host_name,
    p_duration_minutes, p_buffer_minutes, p_max_per_day, p_horizon_days
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'handle', v_handle, 'slug', v_slug);
end;
$$;


-- =========================================================
-- 5. PUBLIC PAGE AND CONFIRMATION SHOW THE HOST NAME
--
-- Same as 011 except the host's name: the link's host name
-- if it has one, otherwise the member's.
-- =========================================================

create or replace function public.get_booking_page(
  p_handle text,
  p_slug text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_link public.booking_links;
begin
  select * into v_link
  from public.booking_links
  where handle = lower(trim(p_handle))
    and slug = lower(trim(p_slug));

  if v_link.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'link', jsonb_build_object(
      'id', v_link.id,
      'handle', v_link.handle,
      'slug', v_link.slug,
      'name', v_link.name,
      'duration_minutes', v_link.duration_minutes,
      'buffer_minutes', v_link.buffer_minutes,
      'max_per_day', v_link.max_per_day,
      'horizon_days', v_link.horizon_days
    ),

    'host', (
      select jsonb_build_object('display_name', coalesce(v_link.host_name, m.display_name))
      from public.team_members m
      where m.id = v_link.member_id
    ),

    'time_zone', (
      select t.time_zone
      from public.team_members m
      join public.teams t on t.id = m.team_id
      where m.id = v_link.member_id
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
      where a.member_id = v_link.member_id
    ), '[]'::jsonb),

    'busy', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'starts_at', b.starts_at,
          'ends_at', b.ends_at,
          'same_link', b.link_id = v_link.id
        )
        order by b.starts_at
      )
      from public.bookings b
      join public.booking_links l on l.id = b.link_id
      where l.member_id = v_link.member_id
        and b.ends_at > now() - interval '1 day'
        and b.starts_at < now() + make_interval(days => v_link.horizon_days + 2)
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.get_booking_confirmation(
  p_booking_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'starts_at', b.starts_at,
    'ends_at', b.ends_at,
    'guest_name', b.guest_name,
    'link', jsonb_build_object(
      'name', l.name,
      'handle', l.handle,
      'slug', l.slug,
      'duration_minutes', l.duration_minutes
    ),
    'host', jsonb_build_object('display_name', coalesce(l.host_name, m.display_name)),
    'time_zone', t.time_zone
  )
  from public.bookings b
  join public.booking_links l on l.id = b.link_id
  join public.team_members m on m.id = l.member_id
  join public.teams t on t.id = m.team_id
  where b.id = p_booking_id;
$$;


-- =========================================================
-- 6. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_my_booking_links(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.create_booking_link(uuid, uuid, text, text, integer, integer, integer, integer, text) from public, anon, authenticated;
revoke all on function public.get_booking_page(text, text) from public, anon, authenticated;
revoke all on function public.get_booking_confirmation(uuid) from public, anon, authenticated;

grant execute on function public.get_my_booking_links(uuid, uuid, text) to anon, authenticated;
grant execute on function public.create_booking_link(uuid, uuid, text, text, integer, integer, integer, integer, text) to anon, authenticated;
grant execute on function public.get_booking_page(text, text) to anon, authenticated;
grant execute on function public.get_booking_confirmation(uuid) to anon, authenticated;


commit;
