-- =========================================================
-- SCHEDADDLE PB-01 / PB-03
-- Event page to match the Figma (Event Page - First Visit,
-- Event Page - Invitee)
--
-- Three changes the design needs:
--   * Events have hours, a slot size and a time zone. The grid
--     shows 8:00 AM - 6:00 PM Pacific Time, not whole UTC days,
--     in 30-minute slots so 11:30 can be marked (PB-12).
--   * Anyone with the event link sees everyone's availability,
--     the best time and who has added times. Until now only
--     the organizer link could. Names and times are shared;
--     the organizer token and guest tokens never are.
--   * Guests paint their times and they save as they go, so
--     the page replaces a guest's whole set of ranges at once,
--     and guests can change their name.
--
-- Numbered 008 because PB-02 (006) and PB-04 (007) landed
-- first. It doesn't depend on either, and was applied to the
-- shared database under its earlier name, 006_pb01_event_page.
-- Same rules as 002 and 005: nobody touches the tables
-- directly, every call checks its input first.
-- =========================================================

begin;


-- =========================================================
-- 1. EVENT HOURS, SLOT SIZE AND TIME ZONE
--
-- Hours and zone default to the Figma's, so existing events
-- get a working grid without being edited. Slots default to
-- 30 minutes; 15 and 60 are the other PB-12 choices.
-- =========================================================

alter table public.events
add column if not exists day_start_hour smallint not null default 8;

alter table public.events
add column if not exists day_end_hour smallint not null default 18;

alter table public.events
add column if not exists slot_minutes smallint not null default 30;

alter table public.events
add column if not exists time_zone text not null default 'America/Los_Angeles';

alter table public.events
drop constraint if exists events_valid_slot_minutes;

alter table public.events
add constraint events_valid_slot_minutes
  check (slot_minutes in (15, 30, 60));

alter table public.events
drop constraint if exists events_valid_day_hours;

alter table public.events
add constraint events_valid_day_hours
  check (
    day_start_hour >= 0
    and day_end_hour <= 24
    and day_end_hour > day_start_hour
  );


-- =========================================================
-- 2. PUBLIC EVENT READ, NOW WITH HOURS, SLOTS AND ZONE
--
-- The return type changes, so the function is dropped and
-- recreated rather than replaced. Still never returns the
-- organizer token and still can't list events.
-- =========================================================

drop function if exists public.get_public_event(uuid);

create function public.get_public_event(
  p_event_id uuid
)
returns table (
  id uuid,
  title text,
  start_date date,
  end_date date,
  day_start_hour smallint,
  day_end_hour smallint,
  slot_minutes smallint,
  time_zone text
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    e.id,
    e.title,
    e.start_date,
    e.end_date,
    e.day_start_hour,
    e.day_end_hour,
    e.slot_minutes,
    e.time_zone
  from public.events e
  where e.id = p_event_id;
$$;

revoke all
on function public.get_public_event(uuid)
from public, anon, authenticated;

grant execute
on function public.get_public_event(uuid)
to anon, authenticated;


-- =========================================================
-- 3. EVERYONE'S AVAILABILITY, FOR ANYONE WITH THE LINK
--
-- One row per range, plus one row with null times for a
-- guest who has a name but no times yet. response_id lets
-- the page find the viewer's own rows; on its own it can't
-- be used to write, since writes need the guest token.
-- =========================================================

create or replace function public.get_public_event_availability(
  p_event_id uuid
)
returns table (
  response_id uuid,
  guest_name text,
  start_time timestamptz,
  end_time timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    er.id,
    er.guest_name,
    ar.start_time,
    ar.end_time
  from public.event_responses er
  left join public.availability_ranges ar
    on ar.response_id = er.id
  where er.event_id = p_event_id
  order by er.created_at, ar.start_time;
$$;

revoke all
on function public.get_public_event_availability(uuid)
from public, anon, authenticated;

grant execute
on function public.get_public_event_availability(uuid)
to anon, authenticated;


-- =========================================================
-- 4. SAVE A GUEST'S AVAILABILITY
--
-- Replaces every range on the response with p_ranges, a JSON
-- array of {"start_time", "end_time"}. An empty array clears
-- them. Each range must be at most 24 hours, inside the event
-- dates in the event's time zone, and not overlap another.
-- Returns how many ranges were saved.
-- =========================================================

create or replace function public.save_guest_availability(
  p_response_id uuid,
  p_guest_submission_token uuid,
  p_ranges jsonb
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_start_date date;
  v_end_date date;
  v_time_zone text;
  v_event_start timestamptz;
  v_event_end_exclusive timestamptz;
  v_range record;
  v_count integer;
begin
  if p_ranges is null or jsonb_typeof(p_ranges) <> 'array' then
    raise exception 'Ranges must be a list';
  end if;

  if jsonb_array_length(p_ranges) > 50 then
    raise exception 'Too many availability ranges';
  end if;

  select
    e.start_date,
    e.end_date,
    e.time_zone
  into
    v_start_date,
    v_end_date,
    v_time_zone
  from public.event_responses er
  join public.events e
    on e.id = er.event_id
  where er.id = p_response_id
    and er.guest_submission_token = p_guest_submission_token;

  if not found then
    raise exception 'Invalid guest submission credentials';
  end if;

  v_event_start := v_start_date::timestamp at time zone v_time_zone;
  v_event_end_exclusive := (v_end_date + 1)::timestamp at time zone v_time_zone;

  for v_range in
    select
      (r ->> 'start_time')::timestamptz as start_time,
      (r ->> 'end_time')::timestamptz as end_time
    from jsonb_array_elements(p_ranges) r
  loop
    if v_range.start_time is null
      or v_range.end_time is null
      or v_range.end_time <= v_range.start_time then
      raise exception 'Invalid time range';
    end if;

    if v_range.end_time - v_range.start_time > interval '24 hours' then
      raise exception 'Time range cannot be longer than 24 hours';
    end if;

    if v_range.start_time < v_event_start
      or v_range.end_time > v_event_end_exclusive then
      raise exception 'Time range is outside the event dates';
    end if;
  end loop;

  -- Half-open ranges: 9-12 and 12-3 touch but don't overlap.
  if exists (
    select 1
    from jsonb_array_elements(p_ranges) with ordinality a(r, n)
    join jsonb_array_elements(p_ranges) with ordinality b(r, n)
      on a.n < b.n
     and (a.r ->> 'start_time')::timestamptz < (b.r ->> 'end_time')::timestamptz
     and (b.r ->> 'start_time')::timestamptz < (a.r ->> 'end_time')::timestamptz
  ) then
    raise exception 'Time ranges cannot overlap';
  end if;

  -- Two saves from the same guest can't interleave.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_response_id::text, 0)
  );

  delete from public.availability_ranges
  where response_id = p_response_id;

  insert into public.availability_ranges (
    response_id,
    start_time,
    end_time
  )
  select
    p_response_id,
    (r ->> 'start_time')::timestamptz,
    (r ->> 'end_time')::timestamptz
  from jsonb_array_elements(p_ranges) r;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all
on function public.save_guest_availability(uuid, uuid, jsonb)
from public, anon, authenticated;

grant execute
on function public.save_guest_availability(uuid, uuid, jsonb)
to anon, authenticated;


-- =========================================================
-- 5. CHANGE A GUEST'S NAME
--
-- "Change it any time - it is a label, not an account."
-- =========================================================

create or replace function public.rename_guest_response(
  p_response_id uuid,
  p_guest_submission_token uuid,
  p_guest_name text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_guest_name is null or trim(p_guest_name) = '' then
    raise exception 'Guest name cannot be blank';
  end if;

  if char_length(trim(p_guest_name)) > 100 then
    raise exception 'Guest name cannot be longer than 100 characters';
  end if;

  update public.event_responses
  set guest_name = trim(p_guest_name)
  where id = p_response_id
    and guest_submission_token = p_guest_submission_token;

  if not found then
    raise exception 'Invalid guest submission credentials';
  end if;
end;
$$;

revoke all
on function public.rename_guest_response(uuid, uuid, text)
from public, anon, authenticated;

grant execute
on function public.rename_guest_response(uuid, uuid, text)
to anon, authenticated;


commit;
