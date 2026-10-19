-- =========================================================
-- SCHEDADDLE SPRINT 1 GAP FIXES
-- PB-01 / PB-04 / PB-05
--
-- Three things the Sprint 1 acceptance criteria need that
-- the database didn't offer yet:
--   * PB-01: anyone can create a no-account event from the
--     landing page and get back its private organizer link.
--     Until now events only came from a seed.
--   * PB-05 / PB-06: a member's swap page checks swaps
--     against the team's real saved availability (006), the
--     same data the manager's schedule now reads. 006 only
--     let the manager read it.
--   * PB-04: an invited member sees their own link to each
--     open poll on the Availability Overview, so a sent poll
--     reaches them without the organizer copying links.
--
-- Depends on 004 (member tokens), 006 (saved availability)
-- and 007/008 (poll and event columns). Same rules as the
-- earlier migrations: nobody touches the tables directly,
-- every call checks its input first.
-- =========================================================

begin;


-- =========================================================
-- 1. CREATE A NO-ACCOUNT EVENT (PB-01)
--
-- Returns the event ID and its organizer token. The token is
-- the only way to the results page, so the app hands it to
-- the creator once and never shows it on the public page.
-- Capped at 31 days so one event can't ask for a huge grid.
-- =========================================================

create or replace function public.create_public_event(
  p_title text,
  p_start_date date,
  p_end_date date,
  p_day_start_hour integer,
  p_day_end_hour integer,
  p_slot_minutes integer,
  p_time_zone text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_event_id uuid;
  v_organizer_token uuid;
begin
  if p_title is null or trim(p_title) = '' then
    raise exception 'Event name cannot be blank';
  end if;

  if char_length(trim(p_title)) > 100 then
    raise exception 'Event name cannot be longer than 100 characters';
  end if;

  if p_start_date is null
    or p_end_date is null
    or p_end_date < p_start_date then
    raise exception 'Invalid event dates';
  end if;

  if p_end_date - p_start_date > 30 then
    raise exception 'An event can cover at most 31 days';
  end if;

  if p_day_start_hour is null
    or p_day_end_hour is null
    or p_day_start_hour < 0
    or p_day_end_hour > 24
    or p_day_end_hour <= p_day_start_hour then
    raise exception 'Invalid event hours';
  end if;

  if p_slot_minutes is null or p_slot_minutes not in (15, 30, 60) then
    raise exception 'Invalid slot size';
  end if;

  if p_time_zone is null
    or not exists (select 1 from pg_timezone_names where name = p_time_zone) then
    raise exception 'Invalid time zone';
  end if;

  insert into public.events (
    title,
    start_date,
    end_date,
    day_start_hour,
    day_end_hour,
    slot_minutes,
    time_zone
  )
  values (
    trim(p_title),
    p_start_date,
    p_end_date,
    p_day_start_hour,
    p_day_end_hour,
    p_slot_minutes,
    p_time_zone
  )
  returning id, organizer_token
  into v_event_id, v_organizer_token;

  return jsonb_build_object(
    'event_id', v_event_id,
    'organizer_token', v_organizer_token
  );
end;
$$;


-- =========================================================
-- 2. MY TEAM'S AVAILABILITY, FROM A MEMBER LINK (PB-05/06)
--
-- Same shape as 006's get_team_weekly_availability, for the
-- team the member token belongs to. The swap page needs both
-- people's hours to check a swap before it is sent.
-- =========================================================

create or replace function public.get_member_team_weekly_availability(
  p_member_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_me public.team_members;
begin
  v_me := public.pb06_member_from_token(p_member_token);

  return jsonb_build_object(
    'time_zone', (
      select t.time_zone
      from public.teams t
      where t.id = v_me.team_id
    ),

    'members', coalesce((
      select jsonb_object_agg(
        m.id,
        (
          select jsonb_agg(
            jsonb_build_object(
              'weekday', a.weekday,
              'start_minute', a.start_minute,
              'end_minute', a.end_minute
            )
            order by a.weekday, a.start_minute
          )
          from public.member_weekly_availability a
          where a.member_id = m.id
        )
      )
      from public.team_members m
      where m.team_id = v_me.team_id
    ), '{}'::jsonb)
  );
end;
$$;


-- =========================================================
-- 3. MY TEAM'S POLLS, WITH MY OWN INVITE LINK (PB-04)
--
-- 007's list, plus two fields for polls the caller was asked
-- to answer: their invite token and whether they have
-- answered. Other people's tokens are never returned.
-- =========================================================

create or replace function public.list_team_polls(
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
  v_team_id uuid;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  select team_id into v_team_id
  from public.team_members
  where id = p_member_id;

  return coalesce((
    select jsonb_agg(poll order by created_at desc)
    from (
      select
        e.created_at,
        jsonb_build_object(
          'id', e.id,
          'title', e.title,
          'start_date', e.start_date,
          'end_date', e.end_date,
          'closes_at', e.closes_at,
          'is_closed', public.pb04_poll_is_closed(e.id),
          'invited', (
            select count(*)
            from public.poll_invitees pi
            where pi.event_id = e.id
          ),
          'responded', (
            select count(*)
            from public.event_responses er
            where er.event_id = e.id
              and er.invitee_id is not null
          ),
          'organizer_token', case
            when e.created_by_member_id = p_member_id then e.organizer_token
          end,
          'my_invite_token', mine.invite_token,
          'i_responded', exists (
            select 1
            from public.event_responses er
            where er.invitee_id = mine.id
          )
        ) as poll
      from public.events e
      left join public.poll_invitees mine
        on mine.event_id = e.id
        and mine.member_id = p_member_id
      where e.kind = 'poll'
        and e.team_id = v_team_id
      order by e.created_at desc
      limit 20
    ) recent
  ), '[]'::jsonb);
end;
$$;


-- =========================================================
-- 4. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.create_public_event(text, date, date, integer, integer, integer, text) from public, anon, authenticated;
revoke all on function public.get_member_team_weekly_availability(uuid) from public, anon, authenticated;
revoke all on function public.list_team_polls(uuid, uuid) from public, anon, authenticated;

grant execute on function public.create_public_event(text, date, date, integer, integer, integer, text) to anon, authenticated;
grant execute on function public.get_member_team_weekly_availability(uuid) to anon, authenticated;
grant execute on function public.list_team_polls(uuid, uuid) to anon, authenticated;


commit;
