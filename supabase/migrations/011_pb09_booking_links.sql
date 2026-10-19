-- =========================================================
-- SCHEDADDLE PB-09
-- Public 1:1 Booking Links
--
-- A member creates a booking link from their saved weekly
-- availability (PB-02). Anyone with the link can pick a free
-- slot and book it without an account.
--
--   AC 1  create_booking_link   needs saved availability
--   AC 2  get_booking_page      public: hours + busy times
--   AC 3  book_slot             public: reserves the slot
--
-- Same rules as 002, 003 and 006: nobody touches the tables
-- directly. Every read and write goes through a security
-- definer function. Member functions check the member token
-- with pb02_require_member (006). Public functions only
-- ever return busy times, never another guest's details.
--
-- Run after 010_sprint1_gap_fixes.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. BOOKING LINKS
--
-- The public address is /book/<handle>/<slug>. The handle
-- comes from the member's first name and is the same for
-- all of their links; the slug names the link.
-- =========================================================

create table if not exists public.booking_links (
  id uuid primary key default gen_random_uuid(),

  member_id uuid not null
    references public.team_members(id)
    on delete cascade,

  handle text not null,
  slug text not null,
  name text not null,

  duration_minutes smallint not null,
  -- Kept free after (and before) every booking.
  buffer_minutes smallint not null default 0,
  -- Null means no daily limit.
  max_per_day smallint,
  -- How far ahead a slot can be booked.
  horizon_days smallint not null default 30,

  created_at timestamptz not null default now(),

  constraint booking_links_address_key unique (handle, slug),

  constraint booking_links_handle_valid
    check (handle ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(handle) <= 40),

  constraint booking_links_slug_valid
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 40),

  constraint booking_links_name_valid
    check (length(trim(name)) between 1 and 80),

  constraint booking_links_duration_valid
    check (duration_minutes between 5 and 240 and duration_minutes % 5 = 0),

  constraint booking_links_buffer_valid
    check (buffer_minutes between 0 and 120),

  constraint booking_links_max_per_day_valid
    check (max_per_day is null or max_per_day between 1 and 50),

  constraint booking_links_horizon_valid
    check (horizon_days between 1 and 90)
);

create index if not exists booking_links_member_idx
on public.booking_links (member_id);


-- =========================================================
-- 2. BOOKINGS
-- =========================================================

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),

  link_id uuid not null
    references public.booking_links(id)
    on delete cascade,

  starts_at timestamptz not null,
  ends_at timestamptz not null,

  guest_name text not null,
  guest_email text not null,

  created_at timestamptz not null default now(),

  constraint bookings_times_valid
    check (ends_at > starts_at),

  constraint bookings_guest_name_valid
    check (length(trim(guest_name)) between 1 and 100),

  constraint bookings_guest_email_valid
    check (
      length(guest_email) <= 254
      and guest_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    )
);

create index if not exists bookings_link_starts_idx
on public.bookings (link_id, starts_at);


-- =========================================================
-- 3. NO DIRECT TABLE ACCESS
-- =========================================================

alter table public.booking_links enable row level security;
alter table public.bookings enable row level security;

revoke all on public.booking_links from anon, authenticated;
revoke all on public.bookings from anon, authenticated;


-- =========================================================
-- 4. HANDLE
--
-- Internal helper. A member keeps the handle of their first
-- link. Otherwise it's their first name in lowercase, with
-- -2, -3 ... added if another member already uses it.
-- =========================================================

create or replace function public.pb09_handle_for(p_member_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_handle text;
  v_base text;
  v_n integer := 1;
begin
  select handle into v_handle
  from public.booking_links
  where member_id = p_member_id
  order by created_at
  limit 1;

  if v_handle is not null then
    return v_handle;
  end if;

  select left(regexp_replace(lower(split_part(trim(display_name), ' ', 1)), '[^a-z0-9]', '', 'g'), 30)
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
      and member_id <> p_member_id
  ) loop
    v_n := v_n + 1;
    v_handle := v_base || '-' || v_n;
  end loop;

  return v_handle;
end;
$$;

revoke all
on function public.pb09_handle_for(uuid)
from public, anon, authenticated;


-- =========================================================
-- 5. MY BOOKING LINKS
--
-- The member's links for the Availability page, with how
-- many are booked this week (in the team's time zone), and
-- the handle a new link would use. Never returns guests.
-- =========================================================

create or replace function public.get_my_booking_links(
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
    'handle', public.pb09_handle_for(p_member_id),

    'links', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', l.id,
          'handle', l.handle,
          'slug', l.slug,
          'name', l.name,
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
-- 6. CREATE A BOOKING LINK (AC 1)
--
-- Needs saved availability: the link offers those hours.
-- Returns the new link's address.
-- =========================================================

create or replace function public.create_booking_link(
  p_member_id uuid,
  p_member_token uuid,
  p_slug text,
  p_name text,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_max_per_day integer,
  p_horizon_days integer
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

  -- Two members picking a handle at once must not both get it.
  perform pg_advisory_xact_lock(hashtext('pb09_booking_link_handles'));

  v_handle := public.pb09_handle_for(p_member_id);

  if exists (
    select 1
    from public.booking_links
    where handle = v_handle
      and slug = v_slug
  ) then
    raise exception 'You already have a link at that address';
  end if;

  insert into public.booking_links (
    member_id, handle, slug, name,
    duration_minutes, buffer_minutes, max_per_day, horizon_days
  )
  values (
    p_member_id, v_handle, v_slug, v_name,
    p_duration_minutes, p_buffer_minutes, p_max_per_day, p_horizon_days
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'handle', v_handle, 'slug', v_slug);
end;
$$;


-- =========================================================
-- 7. PUBLIC BOOKING PAGE (AC 2)
--
-- Everything the page needs to work out free slots: the
-- link's rules, the host's weekly hours and time zone, and
-- the host's busy times (across all their links). Busy
-- times carry no guest details. Null if no such link.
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
      select jsonb_build_object('display_name', m.display_name)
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


-- =========================================================
-- 8. BOOK A SLOT (AC 3)
--
-- Re-checks everything the page checked, because anyone can
-- call this directly: the slot is in the future and within
-- the horizon, lines up with the host's weekly hours, keeps
-- the buffer around the host's other bookings, and stays
-- under the daily limit. One booking per host at a time, so
-- two guests can't take the same slot.
-- =========================================================

create or replace function public.book_slot(
  p_handle text,
  p_slug text,
  p_starts_at timestamptz,
  p_guest_name text,
  p_guest_email text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  v_link public.booking_links;
  v_tz text;
  v_ends_at timestamptz;
  v_buffer interval;
  v_local timestamp;
  v_end_local timestamp;
  v_day date;
  v_start_minute integer;
  v_end_minute integer;
  v_name text := trim(coalesce(p_guest_name, ''));
  v_email text := lower(trim(coalesce(p_guest_email, '')));
  v_id uuid;
begin
  select * into v_link
  from public.booking_links
  where handle = lower(trim(p_handle))
    and slug = lower(trim(p_slug));

  if v_link.id is null then
    raise exception 'Booking link not found';
  end if;

  if length(v_name) not between 1 and 100 then
    raise exception 'Enter your name';
  end if;

  if length(v_email) > 254
    or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Enter a valid email address';
  end if;

  -- One booking at a time per host.
  perform pg_advisory_xact_lock(hashtext(v_link.member_id::text));

  select t.time_zone into v_tz
  from public.team_members m
  join public.teams t on t.id = m.team_id
  where m.id = v_link.member_id;

  v_ends_at := p_starts_at + make_interval(mins => v_link.duration_minutes);
  v_buffer := make_interval(mins => v_link.buffer_minutes);

  if p_starts_at is null
    or p_starts_at <= now()
    or p_starts_at > now() + make_interval(days => v_link.horizon_days) then
    raise exception 'That time is no longer available';
  end if;

  -- The slot in the host's local time.
  v_local := p_starts_at at time zone v_tz;
  v_end_local := v_ends_at at time zone v_tz;
  v_day := v_local::date;
  v_start_minute := extract(hour from v_local)::integer * 60 + extract(minute from v_local)::integer;

  if v_end_local::date = v_day then
    v_end_minute := extract(hour from v_end_local)::integer * 60 + extract(minute from v_end_local)::integer;
  elsif v_end_local::date = v_day + 1 and v_end_local::time = time '00:00' then
    v_end_minute := 1440;
  else
    raise exception 'That time is no longer available';
  end if;

  -- Slots start at the beginning of a window, then every
  -- length + buffer minutes, exactly as the page lists them.
  if extract(second from v_local) <> 0
    or not exists (
      select 1
      from public.member_weekly_availability a
      where a.member_id = v_link.member_id
        and a.weekday = extract(isodow from v_local)::integer
        and a.start_minute <= v_start_minute
        and v_end_minute <= a.end_minute
        and (v_start_minute - a.start_minute)
          % (v_link.duration_minutes + v_link.buffer_minutes) = 0
    ) then
    raise exception 'That time is no longer available';
  end if;

  if exists (
    select 1
    from public.bookings b
    join public.booking_links l on l.id = b.link_id
    where l.member_id = v_link.member_id
      and b.starts_at < v_ends_at + v_buffer
      and b.ends_at + v_buffer > p_starts_at
  ) then
    raise exception 'That time is no longer available';
  end if;

  if v_link.max_per_day is not null and (
    select count(*)
    from public.bookings b
    where b.link_id = v_link.id
      and (b.starts_at at time zone v_tz)::date = v_day
  ) >= v_link.max_per_day then
    raise exception 'That time is no longer available';
  end if;

  insert into public.bookings (link_id, starts_at, ends_at, guest_name, guest_email)
  values (v_link.id, p_starts_at, v_ends_at, v_name, v_email)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'starts_at', p_starts_at, 'ends_at', v_ends_at);
end;
$$;


-- =========================================================
-- 9. CONFIRMATION
--
-- What the confirmation page shows. The booking id is a
-- random uuid only the guest is given. Never returns the
-- guest's email.
-- =========================================================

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
    'host', jsonb_build_object('display_name', m.display_name),
    'time_zone', t.time_zone
  )
  from public.bookings b
  join public.booking_links l on l.id = b.link_id
  join public.team_members m on m.id = l.member_id
  join public.teams t on t.id = m.team_id
  where b.id = p_booking_id;
$$;


-- =========================================================
-- 10. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_my_booking_links(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_booking_link(uuid, uuid, text, text, integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.get_booking_page(text, text) from public, anon, authenticated;
revoke all on function public.book_slot(text, text, timestamptz, text, text) from public, anon, authenticated;
revoke all on function public.get_booking_confirmation(uuid) from public, anon, authenticated;

grant execute on function public.get_my_booking_links(uuid, uuid) to anon, authenticated;
grant execute on function public.create_booking_link(uuid, uuid, text, text, integer, integer, integer, integer) to anon, authenticated;
grant execute on function public.get_booking_page(text, text) to anon, authenticated;
grant execute on function public.book_slot(text, text, timestamptz, text, text) to anon, authenticated;
grant execute on function public.get_booking_confirmation(uuid) to anon, authenticated;


commit;
