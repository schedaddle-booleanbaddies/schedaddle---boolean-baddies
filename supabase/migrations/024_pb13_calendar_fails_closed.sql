-- =========================================================
-- SCHEDADDLE PB-13
-- Calendar conflicts fail closed past the last sync
--
-- PB-13 AC 4: a slot that overlaps a busy calendar event is
-- not offered. Booking pages can't read the host's calendar,
-- so 022 saves a snapshot of their busy times whenever the
-- host opens Availability, covering up to synced_until.
--
-- Nothing checked synced_until, so past the end of the
-- snapshot every slot looked free. A host who hadn't opened
-- Availability for a while had the later part of their
-- booking window offered with no calendar check at all.
--
-- Now, for a host who has synced a calendar, everything from
-- synced_until onwards counts as busy, so those slots are not
-- offered (get_booking_page) and can't be booked (book_slot):
-- both go through pb13_host_conflicts. The app syncs 95 days
-- ahead (more than the longest 90-day window), so a host who
-- opens Availability now and then loses nothing. Hosts who
-- never connected a calendar have no sync row and are
-- unaffected.
--
-- Replaces 022's pb13_host_conflicts in place: same signature,
-- still not callable by the app's key.
-- Run after 022_pb13_booking_conflicts.sql.
-- =========================================================

begin;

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
    and c.ends_at > p_from
  union all
  -- Past the end of the last sync the calendar is unknown, so
  -- treat it as busy rather than offering unchecked times.
  select greatest(sync.synced_until, p_from), p_to
  from public.member_calendar_sync sync
  where sync.member_id = p_member_id
    and sync.synced_until < p_to;
$$;

revoke all
on function public.pb13_host_conflicts(uuid, timestamptz, timestamptz)
from public, anon, authenticated;

commit;
