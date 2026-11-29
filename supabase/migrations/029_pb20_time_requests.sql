-- =========================================================
-- SCHEDADDLE PB-20
-- Request a preferred time when none are available
--
-- When a booking link is fully booked, the visitor used to
-- hit a dead end, and the host never knew they had tried.
-- Now the page takes a request instead (Figma 509:2, "Ask for
-- a time instead"): a name, an email and a preferred time in
-- their own words. It reaches the host as a pending item on
-- Availability -> Booking Links until they mark it handled.
--
--   AC 1  request_preferred_time   public: no account needed
--   AC 2  get_my_time_requests     only the link's host
--   AC 3  resolve_time_request     the host marks it handled
--
-- Same rules as 011 and 026: nobody touches the table
-- directly, the public function never returns anyone's
-- details, and it is limited so a script can't flood a host:
-- at most 10 requests per link per hour, and 2 per email per
-- host per day.
--
-- Additive: one new table and three new functions.
-- Run after 028_pb17_edit_delete_announcements.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. TIME REQUESTS
-- =========================================================

create table if not exists public.booking_time_requests (
  id uuid primary key default gen_random_uuid(),

  link_id uuid not null
    references public.booking_links(id)
    on delete cascade,

  guest_name text not null,
  guest_email text not null,
  -- In the visitor's words, e.g. "Any morning next week".
  preferred text not null,

  -- The real clock, not the transaction's start, so requests
  -- sent together still list newest first.
  created_at timestamptz not null default clock_timestamp(),
  -- Set when the host marks it handled; null while pending.
  handled_at timestamptz,

  constraint booking_time_requests_guest_name_valid
    check (length(trim(guest_name)) between 1 and 100),

  constraint booking_time_requests_guest_email_valid
    check (
      length(guest_email) <= 254
      and guest_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    ),

  constraint booking_time_requests_preferred_valid
    check (length(trim(preferred)) between 1 and 500)
);

create index if not exists booking_time_requests_link_idx
on public.booking_time_requests (link_id, created_at);

alter table public.booking_time_requests enable row level security;

revoke all on public.booking_time_requests from anon, authenticated;


-- =========================================================
-- 2. ASK FOR A TIME (AC 1)
--
-- Public, like book_slot: anyone with the link. Returns only
-- the new request's ID.
-- =========================================================

create or replace function public.request_preferred_time(
  p_handle text,
  p_slug text,
  p_guest_name text,
  p_guest_email text,
  p_preferred text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_link public.booking_links;
  v_name text := trim(coalesce(p_guest_name, ''));
  v_email text := lower(trim(coalesce(p_guest_email, '')));
  v_preferred text := trim(coalesce(p_preferred, ''));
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

  if length(v_preferred) not between 1 and 500 then
    raise exception 'Say when suits you, in up to 500 characters';
  end if;

  -- One request at a time per link, so the limits can't be
  -- raced past by sending many at once.
  perform 1 from public.booking_links where id = v_link.id for update;

  if (
    select count(*)
    from public.booking_time_requests r
    where r.link_id = v_link.id
      and r.created_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception 'This link is getting a lot of requests right now. Try again later';
  end if;

  if (
    select count(*)
    from public.booking_time_requests r
    join public.booking_links l on l.id = r.link_id
    where l.member_id = v_link.member_id
      and r.guest_email = v_email
      and r.created_at > now() - interval '1 day'
  ) >= 2 then
    raise exception 'You already sent this host a request today';
  end if;

  insert into public.booking_time_requests (link_id, guest_name, guest_email, preferred)
  values (v_link.id, v_name, v_email, v_preferred)
  returning id into v_id;

  return jsonb_build_object('id', v_id);
end;
$$;


-- =========================================================
-- 3. THE HOST'S PENDING REQUESTS (AC 2)
--
-- Across all of the member's links, newest first. Only the
-- host: the member token is checked, and only requests on
-- their own links come back.
-- =========================================================

create or replace function public.get_my_time_requests(
  p_member_id uuid,
  p_member_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'link_id', l.id,
        'link_name', l.name,
        'guest_name', r.guest_name,
        'guest_email', r.guest_email,
        'preferred', r.preferred,
        'created_at', r.created_at
      )
      order by r.created_at desc, r.id desc
    )
    from public.booking_time_requests r
    join public.booking_links l on l.id = r.link_id
    where l.member_id = p_member_id
      and r.handled_at is null
  ), '[]'::jsonb);
end;
$$;


-- =========================================================
-- 4. MARK ONE HANDLED (AC 3)
--
-- The same message whether it doesn't exist or isn't on the
-- member's links, so nobody can probe for other requests.
-- Marking it again is harmless.
-- =========================================================

create or replace function public.resolve_time_request(
  p_member_id uuid,
  p_member_token uuid,
  p_request_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  update public.booking_time_requests r
  set handled_at = coalesce(r.handled_at, now())
  from public.booking_links l
  where r.id = p_request_id
    and l.id = r.link_id
    and l.member_id = p_member_id;

  if not found then
    raise exception 'Request not found';
  end if;
end;
$$;


-- =========================================================
-- 5. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.request_preferred_time(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.get_my_time_requests(uuid, uuid) from public, anon, authenticated;
revoke all on function public.resolve_time_request(uuid, uuid, uuid) from public, anon, authenticated;

grant execute on function public.request_preferred_time(text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_my_time_requests(uuid, uuid) to anon, authenticated;
grant execute on function public.resolve_time_request(uuid, uuid, uuid) to anon, authenticated;


commit;
