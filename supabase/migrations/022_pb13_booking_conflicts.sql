-- =========================================================
-- SCHEDADDLE PB-13
-- Booking Limits and Buffers: existing conflicts
--
-- PB-09 already covers AC 1 (buffer), AC 2 (daily limit) and
-- AC 3 (booking window), and never offers a time that's
-- already booked. This adds AC 4: a slot that overlaps the
-- host's published shift or a busy time on their connected
-- calendar is not offered, and book_slot refuses it.
--
-- Calendar busy times: a guest opening the booking page can't
-- read the host's calendar (the host's calendar access lives
-- in the host's own session). So whenever the host opens
-- Availability with a connected calendar, the app saves their
-- busy times for the next 60 days here: start and end only,
-- never titles or details.
--
-- Each link has a switch, block_conflicts (on by default),
-- for the "Block slots that clash with a shift or a calendar
-- event" option on the New Booking Link form.
--
-- Same rules as 006 and 011: no direct table access; every
-- read and write goes through a security definer function;
-- member functions check the member token. Public functions
-- return busy times only.
--
-- Additive: one column, two tables, functions replaced in
-- place. Run after 021_pb24_team_defaults.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. PER-LINK SWITCH
-- =========================================================

alter table public.booking_links
add column if not exists block_conflicts boolean not null default true;


-- =========================================================
-- 2. CALENDAR BUSY TIMES
--
-- Replaced as a whole on every sync. member_calendar_sync
-- says when, and how far ahead it covers.
-- =========================================================

create table if not exists public.member_calendar_busy (
  id uuid primary key default gen_random_uuid(),

  member_id uuid not null
    references public.team_members(id)
    on delete cascade,

  starts_at timestamptz not null,
  ends_at timestamptz not null,

  constraint member_calendar_busy_times_valid
    check (ends_at > starts_at)
);

create index if not exists member_calendar_busy_member_idx
on public.member_calendar_busy (member_id, starts_at);

create table if not exists public.member_calendar_sync (
  member_id uuid primary key
    references public.team_members(id)
    on delete cascade,

  provider text not null,
  synced_at timestamptz not null default now(),
  synced_until timestamptz not null,

  constraint member_calendar_sync_provider_valid
    check (provider in ('google', 'microsoft-entra-id'))
);

alter table public.member_calendar_busy enable row level security;
alter table public.member_calendar_sync enable row level security;

revoke all on public.member_calendar_busy from anon, authenticated;
revoke all on public.member_calendar_sync from anon, authenticated;


-- =========================================================
-- 3. SAVE MY CALENDAR BUSY TIMES
--
-- Expects a JSON array of { "starts_at", "ends_at" } between
-- p_from and p_to (clipped to it). Replaces whatever was
-- saved before. Returns how many were saved.
-- =========================================================

create or replace function public.save_my_calendar_busy(
  p_member_id uuid,
  p_member_token uuid,
  p_provider text,
  p_from timestamptz,
  p_to timestamptz,
  p_busy jsonb
)
returns integer
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  if p_provider is null or p_provider not in ('google', 'microsoft-entra-id') then
    raise exception 'Invalid calendar';
  end if;

  if p_from is null or p_to is null or p_to <= p_from or p_to > p_from + interval '120 days' then
    raise exception 'Invalid calendar range';
  end if;

  if p_busy is null or jsonb_typeof(p_busy) <> 'array' or jsonb_array_length(p_busy) > 3000 then
    raise exception 'Invalid calendar busy times';
  end if;

  delete from public.member_calendar_busy where member_id = p_member_id;

  insert into public.member_calendar_busy (member_id, starts_at, ends_at)
  select p_member_id, greatest(b.starts_at, p_from), least(b.ends_at, p_to)
  from jsonb_to_recordset(p_busy) as b(starts_at timestamptz, ends_at timestamptz)
  where b.starts_at is not null
    and b.ends_at is not null
    and least(b.ends_at, p_to) > greatest(b.starts_at, p_from);

  get diagnostics v_count = row_count;

  insert into public.member_calendar_sync (member_id, provider, synced_at, synced_until)
  values (p_member_id, p_provider, now(), p_to)
  on conflict (member_id) do update
    set provider = excluded.provider,
        synced_at = excluded.synced_at,
        synced_until = excluded.synced_until;

  return v_count;
end;
$$;


-- =========================================================
-- 4. HOST CONFLICTS
--
-- Internal helper: the host's published shifts and saved
-- calendar busy times overlapping a range. Times only.
-- =========================================================

create or replace function public.pb13_host_conflicts(
  p_member_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select s.starts_at, s.ends_at
  from public.shifts s
  where s.member_id = p_member_id
    and s.published_at is not null
    and s.starts_at < p_to
    and s.ends_at > p_from
  union all
  select c.starts_at, c.ends_at
  from public.member_calendar_busy c
  where c.member_id = p_member_id
    and c.starts_at < p_to
    and c.ends_at > p_from;
$$;

revoke all
on function public.pb13_host_conflicts(uuid, timestamptz, timestamptz)
from public, anon, authenticated;


-- =========================================================
-- 5. MY BOOKING LINKS
--
-- 012's version plus each link's switch and when the
-- calendar was last synced.
-- =========================================================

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

    'calendar_synced_at', (
      select synced_at
      from public.member_calendar_sync
      where member_id = p_member_id
    ),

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
          'block_conflicts', l.block_conflicts,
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
-- 6. CREATE A BOOKING LINK
--
-- 012's version plus the switch. Replaces it, so there's
-- only one to call.
-- =========================================================

drop function if exists public.create_booking_link(uuid, uuid, text, text, integer, integer, integer, integer, text);

create or replace function public.create_booking_link(
  p_member_id uuid,
  p_member_token uuid,
  p_slug text,
  p_name text,
  p_duration_minutes integer,
  p_buffer_minutes integer,
  p_max_per_day integer,
  p_horizon_days integer,
  p_host_name text default null,
  p_block_conflicts boolean default true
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
    duration_minutes, buffer_minutes, max_per_day, horizon_days, block_conflicts
  )
  values (
    p_member_id, v_handle, v_slug, v_name, v_host_name,
    p_duration_minutes, p_buffer_minutes, p_max_per_day, p_horizon_days, coalesce(p_block_conflicts, true)
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'handle', v_handle, 'slug', v_slug);
end;
$$;


-- =========================================================
-- 7. PUBLIC BOOKING PAGE (AC 4)
--
-- 012's version; busy now also has the host's shifts and
-- calendar busy times when the link blocks conflicts. They
-- count as other commitments (same_link false), so the
-- buffer applies around them too.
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
begin
  select * into v_link
  from public.booking_links
  where handle = lower(trim(p_handle))
    and slug = lower(trim(p_slug));

  if v_link.id is null then
    return null;
  end if;

  v_to := now() + make_interval(days => v_link.horizon_days + 2);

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
          'starts_at', busy.starts_at,
          'ends_at', busy.ends_at,
          'same_link', busy.same_link
        )
        order by busy.starts_at
      )
      from (
        select b.starts_at, b.ends_at, b.link_id = v_link.id as same_link
        from public.bookings b
        join public.booking_links l on l.id = b.link_id
        where l.member_id = v_link.member_id
          and b.ends_at > v_from
          and b.starts_at < v_to
        union all
        select c.starts_at, c.ends_at, false
        from public.pb13_host_conflicts(v_link.member_id, v_from, v_to) c
        where v_link.block_conflicts
      ) busy
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 8. BOOK A SLOT (AC 4)
--
-- 011's version plus one more check: when the link blocks
-- conflicts, the slot (with its buffer) can't overlap the
-- host's shifts or calendar busy times.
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

  insert into public.bookings (link_id, starts_at, ends_at, guest_name, guest_email)
  values (v_link.id, p_starts_at, v_ends_at, v_name, v_email)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'starts_at', p_starts_at, 'ends_at', v_ends_at);
end;
$$;


-- =========================================================
-- 9. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.save_my_calendar_busy(uuid, uuid, text, timestamptz, timestamptz, jsonb) from public, anon, authenticated;
revoke all on function public.get_my_booking_links(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.create_booking_link(uuid, uuid, text, text, integer, integer, integer, integer, text, boolean) from public, anon, authenticated;
revoke all on function public.get_booking_page(text, text) from public, anon, authenticated;
revoke all on function public.book_slot(text, text, timestamptz, text, text) from public, anon, authenticated;

grant execute on function public.save_my_calendar_busy(uuid, uuid, text, timestamptz, timestamptz, jsonb) to anon, authenticated;
grant execute on function public.get_my_booking_links(uuid, uuid, text) to anon, authenticated;
grant execute on function public.create_booking_link(uuid, uuid, text, text, integer, integer, integer, integer, text, boolean) to anon, authenticated;
grant execute on function public.get_booking_page(text, text) to anon, authenticated;
grant execute on function public.book_slot(text, text, timestamptz, text, text) to anon, authenticated;


commit;
