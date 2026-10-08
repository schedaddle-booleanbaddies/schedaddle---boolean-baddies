-- =========================================================
-- SCHEDADDLE PB-01
-- Security Hardening
--
-- Guests no longer touch tables directly. Every public read
-- and write goes through a security definer function that
-- validates input and returns only safe columns.
--
-- Fixes:
--   * organizer_token was readable by anyone through the
--     "Public can view scheduling events" policy
--   * all events could be listed, defeating unguessable links
--   * anon could insert any availability range or response
-- =========================================================

begin;


-- =========================================================
-- 1. EVENTS: REMOVE DIRECT TABLE ACCESS
-- =========================================================

drop policy if exists
  "Public can view scheduling events"
on public.events;

revoke all
on public.events
from anon, authenticated;


-- =========================================================
-- 2. GUEST TABLES: REMOVE DIRECT INSERTS
-- =========================================================

drop policy if exists
  "Guests can submit event responses"
on public.event_responses;

drop policy if exists
  "Guests can submit availability ranges"
on public.availability_ranges;

revoke all
on public.event_responses
from anon, authenticated;

revoke all
on public.availability_ranges
from anon, authenticated;


-- =========================================================
-- 3. PUBLIC EVENT READ FUNCTION
--
-- Returns one event's public details by ID. Never returns
-- the organizer token, and cannot list events.
-- =========================================================

create or replace function public.get_public_event(
  p_event_id uuid
)
returns table (
  id uuid,
  title text,
  start_date date,
  end_date date
)
language sql
stable
security definer
set search_path = public
as $$
  select
    e.id,
    e.title,
    e.start_date,
    e.end_date
  from public.events e
  where e.id = p_event_id;
$$;

revoke all
on function public.get_public_event(uuid)
from public;

grant execute
on function public.get_public_event(uuid)
to anon, authenticated;


-- =========================================================
-- 4. SECURE GUEST RESPONSE FUNCTION (NAME LENGTH CAP)
--
-- Same as 001, plus a 100 character limit on guest names.
-- =========================================================

create or replace function public.submit_guest_response(
  p_event_id uuid,
  p_guest_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_response_id uuid;
begin
  if p_guest_name is null or trim(p_guest_name) = '' then
    raise exception 'Guest name cannot be blank';
  end if;

  if char_length(trim(p_guest_name)) > 100 then
    raise exception 'Guest name cannot be longer than 100 characters';
  end if;

  if not exists (
    select 1
    from public.events
    where id = p_event_id
  ) then
    raise exception 'Event does not exist';
  end if;

  insert into public.event_responses (
    event_id,
    guest_name
  )
  values (
    p_event_id,
    trim(p_guest_name)
  )
  returning id into new_response_id;

  return new_response_id;
end;
$$;


-- =========================================================
-- 5. SECURE AVAILABILITY FUNCTION
--
-- Adds one availability range to an existing response.
-- Rejects ranges outside the event dates, ranges longer
-- than a day, and more than 50 ranges per response.
-- =========================================================

create or replace function public.submit_availability_range(
  p_response_id uuid,
  p_start_time timestamptz,
  p_end_time timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start_date date;
  v_end_date date;
  new_range_id uuid;
begin
  if p_start_time is null
    or p_end_time is null
    or p_end_time <= p_start_time then
    raise exception 'Invalid time range';
  end if;

  if p_end_time - p_start_time > interval '24 hours' then
    raise exception 'Time range cannot be longer than 24 hours';
  end if;

  select
    e.start_date,
    e.end_date
  into
    v_start_date,
    v_end_date
  from public.event_responses er
  join public.events e
    on e.id = er.event_id
  where er.id = p_response_id;

  if not found then
    raise exception 'Response does not exist';
  end if;

  -- One day of slack on each side: guests submit times in
  -- their local time zone, but event dates are plain dates.
  if p_start_time < (v_start_date - 1)::timestamptz
    or p_end_time > (v_end_date + 2)::timestamptz then
    raise exception 'Time range is outside the event dates';
  end if;

  if (
    select count(*)
    from public.availability_ranges
    where response_id = p_response_id
  ) >= 50 then
    raise exception 'Too many availability ranges';
  end if;

  insert into public.availability_ranges (
    response_id,
    start_time,
    end_time
  )
  values (
    p_response_id,
    p_start_time,
    p_end_time
  )
  returning id into new_range_id;

  return new_range_id;
end;
$$;

revoke all
on function public.submit_availability_range(uuid, timestamptz, timestamptz)
from public;

grant execute
on function public.submit_availability_range(uuid, timestamptz, timestamptz)
to anon;


commit;
