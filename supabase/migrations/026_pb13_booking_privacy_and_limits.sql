-- =========================================================
-- SCHEDADDLE PB-13 / PB-09
-- Public booking pages: less to see, harder to flood
--
-- Booking pages are public: anyone with the link (and the
-- app's publishable key, which ships in the browser) can call
-- get_booking_page and book_slot directly. Two problems:
--
-- 1. get_booking_page returned every busy time the host had
--    from yesterday to the end of the booking window: their
--    published shifts, connected-calendar busy times and
--    bookings on their other links, at any hour. Anyone could
--    rebuild the host's work and personal schedule from it.
--    Now only this link's own bookings come back as they are
--    (the daily limit counts them); everything else is cut to
--    the hours the link offers, widened by the buffer. That is
--    all the slot calculation needs, and no more than the page
--    itself shows by leaving those times out.
--
-- 2. book_slot had no limits, so a script could fill a link
--    with made-up bookings. Now at most 10 new bookings per
--    link per hour, and 3 per guest email per host per day.
--
-- Both functions are replaced in place (022's versions plus
-- these changes); same signatures and grants. The app also
-- limits booking attempts per visitor.
-- Run after 025_pb18_rotate_exposed_tokens.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. PUBLIC BOOKING PAGE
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
  v_from timestamptz := now() - interval '1 day';
  v_to timestamptz;
  v_tz text;
begin
  select * into v_link
  from public.booking_links
  where handle = lower(trim(p_handle))
    and slug = lower(trim(p_slug));

  if v_link.id is null then
    return null;
  end if;

  v_to := now() + make_interval(days => v_link.horizon_days + 2);

  select t.time_zone into v_tz
  from public.team_members m
  join public.teams t on t.id = m.team_id
  where m.id = v_link.member_id;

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
      with
      -- The host's offered hours on each day the page shows, widened
      -- by the buffer: the only times a busy block can affect a slot.
      offered as (
        select tstzrange(
          ((d::date + make_interval(mins => a.start_minute)) at time zone v_tz)
            - make_interval(mins => v_link.buffer_minutes),
          ((d::date + make_interval(mins => a.end_minute)) at time zone v_tz)
            + make_interval(mins => v_link.buffer_minutes)
        ) as hours
        from generate_series(
          (v_from at time zone v_tz)::date,
          (v_to at time zone v_tz)::date,
          interval '1 day'
        ) d
        join public.member_weekly_availability a
          on a.member_id = v_link.member_id
          and a.weekday = extract(isodow from d)::integer
      ),
      -- Everything else the host is busy with: bookings on their other
      -- links, and (when the link checks) shifts and calendar busy times.
      other_busy as (
        select tstzrange(b.starts_at, b.ends_at) as span
        from public.bookings b
        join public.booking_links l on l.id = b.link_id
        where l.member_id = v_link.member_id
          and b.link_id <> v_link.id
          and b.ends_at > v_from
          and b.starts_at < v_to
        union all
        select tstzrange(c.starts_at, c.ends_at)
        from public.pb13_host_conflicts(v_link.member_id, v_from, v_to) c
        where v_link.block_conflicts
      ),
      busy as (
        -- This link's own bookings, as they are: the daily limit counts them.
        select b.starts_at, b.ends_at, true as same_link
        from public.bookings b
        where b.link_id = v_link.id
          and b.ends_at > v_from
          and b.starts_at < v_to
        union
        -- The rest, only where it overlaps the offered hours.
        select lower(o.span * h.hours), upper(o.span * h.hours), false
        from other_busy o
        join offered h on o.span && h.hours
      )
      select jsonb_agg(
        jsonb_build_object(
          'starts_at', busy.starts_at,
          'ends_at', busy.ends_at,
          'same_link', busy.same_link
        )
        order by busy.starts_at
      )
      from busy
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 2. BOOK A SLOT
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

  -- AC 4: the host's shifts and calendar busy times.
  if v_link.block_conflicts and exists (
    select 1
    from public.pb13_host_conflicts(v_link.member_id, p_starts_at - v_buffer, v_ends_at + v_buffer)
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

  -- Abuse limits: anyone can book without an account, so a script
  -- could otherwise fill every free slot with made-up names.
  if (
    select count(*)
    from public.bookings b
    where b.link_id = v_link.id
      and b.created_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception 'This link is getting a lot of bookings right now. Try again later';
  end if;

  if (
    select count(*)
    from public.bookings b
    join public.booking_links l on l.id = b.link_id
    where l.member_id = v_link.member_id
      and b.guest_email = v_email
      and b.created_at > now() - interval '1 day'
  ) >= 3 then
    raise exception 'You already have several bookings with this host today';
  end if;

  insert into public.bookings (link_id, starts_at, ends_at, guest_name, guest_email)
  values (v_link.id, p_starts_at, v_ends_at, v_name, v_email)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'starts_at', p_starts_at, 'ends_at', v_ends_at);
end;
$$;

-- =========================================================
-- 3. WHO CAN CALL WHAT (unchanged from 022)
-- =========================================================

revoke all on function public.get_booking_page(text, text) from public, anon, authenticated;
revoke all on function public.book_slot(text, text, timestamptz, text, text) from public, anon, authenticated;

grant execute on function public.get_booking_page(text, text) to anon, authenticated;
grant execute on function public.book_slot(text, text, timestamptz, text, text) to anon, authenticated;


commit;
