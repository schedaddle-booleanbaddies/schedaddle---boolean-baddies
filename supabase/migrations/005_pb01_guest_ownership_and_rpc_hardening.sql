-- =========================================================
-- SCHEDADDLE PB-01 / PB-03
-- Guest ownership and public RPC hardening
--
-- Migration numbering is coordinated with PB-05 (003) and PB-06 (004).
-- Apply after those migrations when they are present in the shared project.
-- =========================================================

begin;

-- A guest submission token is separate from the organizer token.
-- It is returned only to the guest who created the response and
-- is required for later availability submissions.
alter table public.event_responses
add column if not exists guest_submission_token uuid
not null
default gen_random_uuid();

-- Existing responses keep their rows and availability ranges. A guest page
-- opened before this migration will not have the new token, so it must start
-- a new response before adding additional ranges.

create unique index if not exists event_responses_guest_submission_token_key
on public.event_responses (guest_submission_token);

-- Explicitly remove access to the old ownership-blind public functions.
revoke all
on function public.submit_guest_response(uuid, text)
from public, anon, authenticated;

revoke all
on function public.submit_availability_range(uuid, timestamptz, timestamptz)
from public, anon, authenticated;

-- Keep security-definer functions on a controlled search path.
alter function public.get_public_event(uuid)
set search_path = pg_catalog, public;

alter function public.get_event_responses(uuid, uuid)
set search_path = pg_catalog, public;

-- =========================================================
-- SECURE GUEST RESPONSE CREATION
-- =========================================================

create or replace function public.submit_guest_response_secure(
  p_event_id uuid,
  p_guest_name text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  new_response_id uuid;
  new_guest_submission_token uuid;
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

  -- Serialize the per-event count check so concurrent requests cannot
  -- bypass the response cap.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_event_id::text, 0)
  );

  if (
    select count(*)
    from public.event_responses
    where event_id = p_event_id
  ) >= 500 then
    raise exception 'This event has reached its response limit';
  end if;

  insert into public.event_responses (
    event_id,
    guest_name
  )
  values (
    p_event_id,
    trim(p_guest_name)
  )
  returning id, guest_submission_token
  into new_response_id, new_guest_submission_token;

  return pg_catalog.jsonb_build_object(
    'response_id', new_response_id,
    'guest_submission_token', new_guest_submission_token
  );
end;
$$;

revoke all
on function public.submit_guest_response_secure(uuid, text)
from public, anon, authenticated;

grant execute
on function public.submit_guest_response_secure(uuid, text)
to anon, authenticated;

-- =========================================================
-- SECURE AVAILABILITY SUBMISSION
-- =========================================================

create or replace function public.submit_availability_range_secure(
  p_response_id uuid,
  p_guest_submission_token uuid,
  p_start_time timestamptz,
  p_end_time timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_start_date date;
  v_end_date date;
  v_event_start timestamptz;
  v_event_end_exclusive timestamptz;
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

  -- Ownership is checked with the guest token, not just the response UUID.
  select
    e.start_date,
    e.end_date
  into
    v_start_date,
    v_end_date
  from public.event_responses er
  join public.events e
    on e.id = er.event_id
  where er.id = p_response_id
    and er.guest_submission_token = p_guest_submission_token;

  if not found then
    raise exception 'Invalid guest submission credentials';
  end if;

  -- PB-01 currently uses UTC as its explicit canonical timezone. A future
  -- event-timezone migration can replace these boundaries with the event's
  -- IANA timezone without relying on the database session timezone.
  v_event_start := v_start_date::timestamp at time zone 'UTC';
  v_event_end_exclusive := (v_end_date + 1)::timestamp at time zone 'UTC';

  if p_start_time < v_event_start
    or p_end_time > v_event_end_exclusive then
    raise exception 'Time range is outside the event dates';
  end if;

  -- Serialize the per-response count check so concurrent requests cannot
  -- bypass the 50-range limit.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_response_id::text, 0)
  );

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
on function public.submit_availability_range_secure(
  uuid,
  uuid,
  timestamptz,
  timestamptz
)
from public, anon, authenticated;

grant execute
on function public.submit_availability_range_secure(
  uuid,
  uuid,
  timestamptz,
  timestamptz
)
to anon, authenticated;

-- Make the grants on the existing organizer function explicit while keeping
-- the organizer access flow unchanged.
revoke all
on function public.get_event_responses(uuid, uuid)
from public, anon, authenticated;

grant execute
on function public.get_event_responses(uuid, uuid)
to anon, authenticated;

commit;
