-- =========================================================
-- SCHEDADDLE PB-01
-- Public Scheduling Link + Guest Availability
-- =========================================================

-- =========================================================
-- 1. EVENTS
-- =========================================================

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),

  constraint events_valid_date_range
    check (end_date >= start_date)
);

alter table public.events
add column if not exists organizer_token uuid
not null
default gen_random_uuid();

create unique index if not exists events_organizer_token_key
on public.events (organizer_token);


-- =========================================================
-- 2. EVENT RESPONSES
-- =========================================================

create table if not exists public.event_responses (
  id uuid primary key default gen_random_uuid(),

  event_id uuid not null
    references public.events(id)
    on delete cascade,

  guest_name text not null,

  created_at timestamptz not null default now(),

  constraint event_responses_guest_name_not_blank
    check (length(trim(guest_name)) > 0)
);


-- =========================================================
-- 3. AVAILABILITY RANGES
-- =========================================================

create table if not exists public.availability_ranges (
  id uuid primary key default gen_random_uuid(),

  response_id uuid not null
    references public.event_responses(id)
    on delete cascade,

  start_time timestamptz not null,
  end_time timestamptz not null,

  constraint availability_ranges_valid_time
    check (end_time > start_time)
);


-- =========================================================
-- 4. ROW LEVEL SECURITY
-- =========================================================

alter table public.events
enable row level security;

alter table public.event_responses
enable row level security;

alter table public.availability_ranges
enable row level security;


-- =========================================================
-- 5. PUBLIC EVENT READ ACCESS
-- =========================================================

drop policy if exists
  "Public can view scheduling events"
on public.events;

create policy
  "Public can view scheduling events"
on public.events
for select
to anon
using (true);


-- =========================================================
-- 6. PUBLIC GUEST RESPONSE INSERT
-- =========================================================

drop policy if exists
  "Guests can submit event responses"
on public.event_responses;

create policy
  "Guests can submit event responses"
on public.event_responses
for insert
to anon
with check (true);


-- =========================================================
-- 7. PUBLIC AVAILABILITY INSERT
-- =========================================================

drop policy if exists
  "Guests can submit availability ranges"
on public.availability_ranges;

create policy
  "Guests can submit availability ranges"
on public.availability_ranges
for insert
to anon
with check (true);


-- =========================================================
-- 8. SECURE GUEST RESPONSE FUNCTION
--
-- Inserts a guest response and returns only the newly
-- generated response UUID.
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
  if trim(p_guest_name) = '' then
    raise exception 'Guest name cannot be blank';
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

revoke all
on function public.submit_guest_response(uuid, text)
from public;

grant execute
on function public.submit_guest_response(uuid, text)
to anon;


-- =========================================================
-- 9. SECURE ORGANIZER RESULTS FUNCTION
--
-- Requires both the event UUID and its private organizer
-- token before returning guest responses.
-- =========================================================

create or replace function public.get_event_responses(
  p_event_id uuid,
  p_organizer_token uuid
)
returns table (
  response_id uuid,
  guest_name text,
  start_time timestamptz,
  end_time timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.events
    where id = p_event_id
      and organizer_token = p_organizer_token
  ) then
    raise exception 'Invalid organizer access';
  end if;

  return query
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
end;
$$;

revoke all
on function public.get_event_responses(uuid, uuid)
from public;

grant execute
on function public.get_event_responses(uuid, uuid)
to anon;

grant execute
on function public.get_event_responses(uuid, uuid)
to authenticated;