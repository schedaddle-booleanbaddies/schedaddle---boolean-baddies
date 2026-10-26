-- =========================================================
-- SCHEDADDLE PB-15
-- Week at a Glance
--
-- My Week shows a member's week from one place: their
-- Schedaddle shifts, the bookings people made on their
-- booking links (PB-09), and their own calendar's events
-- (PB-07, fetched by the app, not stored here).
--
-- get_my_week returns the first two for a time range:
--   - shifts assigned to the member that overlap it, only
--     once published (drafts aren't real to the team yet,
--     as in PB-06);
--   - bookings on any of the member's links that overlap it.
--
-- Same rules as 006: a member proves who they are with their
-- member_token, and every read goes through a security
-- definer function that checks it first. Guests' emails stay
-- private: only their names are returned.
--
-- Additive: one new function.
-- Run after 012_pb09_link_host_name.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. MY WEEK
--
-- The range may be up to 15 days, so the app can ask for a
-- week with a day's margin either side for time zones.
-- =========================================================

create or replace function public.get_my_week(
  p_member_id uuid,
  p_member_token uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  if p_from is null
    or p_to is null
    or p_to <= p_from
    or p_to - p_from > interval '15 days' then
    raise exception 'Invalid week';
  end if;

  return jsonb_build_object(
    'team', (
      select jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'time_zone', t.time_zone
      )
      from public.team_members m
      join public.teams t on t.id = m.team_id
      where m.id = p_member_id
    ),

    'shifts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'position', s.position,
          'starts_at', s.starts_at,
          'ends_at', s.ends_at
        )
        order by s.starts_at, s.position
      )
      from public.shifts s
      where s.member_id = p_member_id
        and s.published_at is not null
        and s.starts_at < p_to
        and s.ends_at > p_from
    ), '[]'::jsonb),

    'bookings', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', b.id,
          'starts_at', b.starts_at,
          'ends_at', b.ends_at,
          'guest_name', b.guest_name,
          'link_name', l.name
        )
        order by b.starts_at
      )
      from public.bookings b
      join public.booking_links l on l.id = b.link_id
      where l.member_id = p_member_id
        and b.starts_at < p_to
        and b.ends_at > p_from
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 2. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_my_week(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;

grant execute on function public.get_my_week(uuid, uuid, timestamptz, timestamptz) to anon, authenticated;


commit;
