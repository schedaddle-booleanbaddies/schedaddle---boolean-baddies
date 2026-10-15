-- =========================================================
-- SCHEDADDLE PB-01 / PB-04 / PB-12
-- Polls use the event hours from 008, plus what the Figma's
-- poll screens need
--
-- 007 gave polls their own hours (earliest_minute,
-- latest_minute) and read the time zone from the team. 008
-- gave every event hours, a slot size and a time zone. Two
-- sets of hours for one event is one too many, so polls now
-- use 008's columns and 007's are dropped:
--   * existing polls are copied across, rounded out to whole
--     hours, with the team's time zone;
--   * create_poll takes start and end hours (Figma "Create
--     Poll" offers whole hours) and stores the team's zone on
--     the event;
--   * every poll function reads the event's hours and zone.
--
-- For the Figma screens:
--   * poll_invitees.is_required, set on Create Poll and from
--     Results. Required people count double towards the best
--     time ("weighted more heavily in the result").
--   * get_poll_for_invitee also returns how many have
--     answered and who is still waiting, for "Availability
--     submitted" ("5 of 6 ... as soon as Marcus replies").
--   * get_poll_results_for_invitee: the heat map for someone
--     who was asked, behind their own invite link ("View
--     Results"). Names and times only, never tokens.
--   * set_poll_invitee_required, for Results.
--   * save_weekly_from_invite: "Repeat Weekly" on Add
--     Availability saves the answer as the person's PB-02
--     weekly hours. The invite link is personal, so it stands
--     in for their member token until login exists.
--
-- Apply after 008. create_poll's signature changes, so the
-- app must be on the matching code once this is applied.
-- =========================================================

begin;


-- =========================================================
-- 1. COPY POLL HOURS ACROSS, THEN DROP 007'S COLUMNS
-- =========================================================

update public.events e
set
  day_start_hour = floor(e.earliest_minute / 60.0),
  day_end_hour = least(24, ceil(e.latest_minute / 60.0)),
  time_zone = t.time_zone
from public.teams t
where e.kind = 'poll'
  and t.id = e.team_id
  and e.earliest_minute is not null
  and e.latest_minute is not null;

alter table public.events
drop constraint if exists events_poll_hours_valid;

alter table public.events
drop constraint if exists events_poll_fields_present;

alter table public.events
add constraint events_poll_fields_present
check (
  kind = 'event'
  or (team_id is not null and closes_at is not null)
);


-- =========================================================
-- 2. REQUIRED AND OPTIONAL PEOPLE
-- =========================================================

alter table public.poll_invitees
add column if not exists is_required boolean not null default false;


-- =========================================================
-- 3. CREATE A POLL, WITH WHOLE-HOUR BOUNDS
-- =========================================================

drop function if exists public.create_poll(uuid, uuid, text, date, date, integer, integer, timestamptz, uuid[]);

create or replace function public.create_poll(
  p_member_id uuid,
  p_member_token uuid,
  p_title text,
  p_start_date date,
  p_end_date date,
  p_day_start_hour integer,
  p_day_end_hour integer,
  p_closes_at timestamptz,
  p_invitee_member_ids uuid[],
  p_required_member_ids uuid[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_team_id uuid;
  v_time_zone text;
  v_event_id uuid;
  v_organizer_token uuid;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  select m.team_id, t.time_zone
  into v_team_id, v_time_zone
  from public.team_members m
  join public.teams t on t.id = m.team_id
  where m.id = p_member_id;

  if p_title is null or trim(p_title) = '' then
    raise exception 'Poll name cannot be blank';
  end if;

  if char_length(trim(p_title)) > 100 then
    raise exception 'Poll name cannot be longer than 100 characters';
  end if;

  if p_start_date is null
    or p_end_date is null
    or p_end_date < p_start_date then
    raise exception 'Invalid poll dates';
  end if;

  if p_end_date - p_start_date > 13 then
    raise exception 'A poll can cover at most 14 days';
  end if;

  if p_day_start_hour is null
    or p_day_end_hour is null
    or p_day_start_hour not between 0 and 23
    or p_day_end_hour <= p_day_start_hour
    or p_day_end_hour > 24 then
    raise exception 'Invalid poll hours';
  end if;

  if p_closes_at is null or p_closes_at <= now() then
    raise exception 'The deadline must be in the future';
  end if;

  if p_invitee_member_ids is null
    or cardinality(p_invitee_member_ids) = 0 then
    raise exception 'Choose at least one person to ask';
  end if;

  if cardinality(p_invitee_member_ids) > 100 then
    raise exception 'A poll can ask at most 100 people';
  end if;

  if exists (
    select 1
    from unnest(p_invitee_member_ids) as invitee(member_id)
    where invitee.member_id is null
      or not exists (
        select 1
        from public.team_members m
        where m.id = invitee.member_id
          and m.team_id = v_team_id
      )
  ) then
    raise exception 'Everyone asked must be on your team';
  end if;

  insert into public.events (
    title,
    start_date,
    end_date,
    kind,
    team_id,
    created_by_member_id,
    day_start_hour,
    day_end_hour,
    time_zone,
    closes_at
  )
  values (
    trim(p_title),
    p_start_date,
    p_end_date,
    'poll',
    v_team_id,
    p_member_id,
    p_day_start_hour,
    p_day_end_hour,
    v_time_zone,
    p_closes_at
  )
  returning id, organizer_token
  into v_event_id, v_organizer_token;

  insert into public.poll_invitees (event_id, member_id, is_required)
  select distinct
    v_event_id,
    invitee.member_id,
    invitee.member_id = any(coalesce(p_required_member_ids, '{}'))
  from unnest(p_invitee_member_ids) as invitee(member_id);

  return jsonb_build_object(
    'event_id', v_event_id,
    'organizer_token', v_organizer_token
  );
end;
$$;


-- =========================================================
-- 4. THE POLL AS AN INVITEE SEES IT
--
-- One shape for every poll read, so the app parses it once.
-- =========================================================

create or replace function public.pb04_poll_json(
  p_event_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'id', e.id,
    'title', e.title,
    'start_date', e.start_date,
    'end_date', e.end_date,
    'day_start_hour', e.day_start_hour,
    'day_end_hour', e.day_end_hour,
    'slot_minutes', e.slot_minutes,
    'time_zone', e.time_zone,
    'closes_at', e.closes_at,
    'closed_at', e.closed_at,
    'is_closed', public.pb04_poll_is_closed(e.id),
    'team_name', t.name,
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
    )
  )
  from public.events e
  join public.teams t on t.id = e.team_id
  where e.id = p_event_id;
$$;

revoke all on function public.pb04_poll_json(uuid) from public, anon, authenticated;


create or replace function public.get_poll_for_invitee(
  p_invite_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_invitee_id uuid;
  v_member_id uuid;
  v_event_id uuid;
begin
  select pi.id, pi.member_id, pi.event_id
  into v_invitee_id, v_member_id, v_event_id
  from public.poll_invitees pi
  where pi.invite_token = p_invite_token;

  if not found then
    raise exception 'Poll not found';
  end if;

  -- The event ID stays private: an invitee could otherwise
  -- open PB-01's public page for it. Results go through
  -- get_poll_results_for_invitee instead.
  return jsonb_build_object(
    'poll', public.pb04_poll_json(v_event_id) - 'id',

    'invitee', (
      select jsonb_build_object(
        'display_name', m.display_name,
        'title', m.title,
        'is_required', pi.is_required
      )
      from public.poll_invitees pi
      join public.team_members m on m.id = pi.member_id
      where pi.id = v_invitee_id
    ),

    'responded_at', (
      select er.created_at
      from public.event_responses er
      where er.invitee_id = v_invitee_id
    ),

    'ranges', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'start_time', ar.start_time,
          'end_time', ar.end_time
        )
        order by ar.start_time
      )
      from public.event_responses er
      join public.availability_ranges ar on ar.response_id = er.id
      where er.invitee_id = v_invitee_id
    ), '[]'::jsonb),

    'saved_windows', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'weekday', a.weekday,
          'start_minute', a.start_minute,
          'end_minute', a.end_minute
        )
        order by a.weekday, a.start_minute
      )
      from public.member_weekly_availability a
      where a.member_id = v_member_id
    ), '[]'::jsonb),

    -- Everyone else still to answer, for "as soon as Marcus replies".
    'waiting', coalesce((
      select jsonb_agg(m.display_name order by m.display_name)
      from public.poll_invitees pi
      join public.team_members m on m.id = pi.member_id
      left join public.event_responses er on er.invitee_id = pi.id
      where pi.event_id = v_event_id
        and pi.id <> v_invitee_id
        and er.id is null
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 5. ANSWER A POLL, CHECKED AGAINST THE EVENT'S HOURS
--
-- Same as 007 except the hours and zone come from the event.
-- =========================================================

create or replace function public.submit_poll_response(
  p_invite_token uuid,
  p_ranges jsonb
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_invitee_id uuid;
  v_event_id uuid;
  v_display_name text;
  v_start_date date;
  v_end_date date;
  v_earliest integer;
  v_latest integer;
  v_zone text;
  v_response_id uuid;
  v_range jsonb;
  v_start timestamptz;
  v_end timestamptz;
  v_local_start timestamp;
  v_local_end timestamp;
  v_day timestamp;
  v_parsed jsonb := '[]'::jsonb;
  saved_count integer;
begin
  select
    pi.id,
    e.id,
    m.display_name,
    e.start_date,
    e.end_date,
    e.day_start_hour * 60,
    e.day_end_hour * 60,
    e.time_zone
  into
    v_invitee_id,
    v_event_id,
    v_display_name,
    v_start_date,
    v_end_date,
    v_earliest,
    v_latest,
    v_zone
  from public.poll_invitees pi
  join public.events e on e.id = pi.event_id
  join public.team_members m on m.id = pi.member_id
  where pi.invite_token = p_invite_token;

  if not found then
    raise exception 'Poll not found';
  end if;

  if public.pb04_poll_is_closed(v_event_id) then
    raise exception 'This poll is closed';
  end if;

  if p_ranges is null or jsonb_typeof(p_ranges) <> 'array' then
    raise exception 'Invalid time range';
  end if;

  if jsonb_array_length(p_ranges) > 50 then
    raise exception 'Too many availability ranges';
  end if;

  for v_range in
    select value from jsonb_array_elements(p_ranges)
  loop
    if jsonb_typeof(v_range) <> 'object'
      or jsonb_typeof(v_range -> 'start_time') is distinct from 'string'
      or jsonb_typeof(v_range -> 'end_time') is distinct from 'string' then
      raise exception 'Invalid time range';
    end if;

    begin
      v_start := (v_range ->> 'start_time')::timestamptz;
      v_end := (v_range ->> 'end_time')::timestamptz;
    exception when others then
      raise exception 'Invalid time range';
    end;

    if v_end <= v_start then
      raise exception 'Invalid time range';
    end if;

    -- The poll's days and hours are wall-clock times in the
    -- event's zone, so compare there.
    v_local_start := v_start at time zone v_zone;
    v_local_end := v_end at time zone v_zone;
    v_day := date_trunc('day', v_local_start);

    if v_day::date < v_start_date
      or v_day::date > v_end_date
      or v_local_start < v_day + v_earliest * interval '1 minute'
      or v_local_end > v_day + v_latest * interval '1 minute' then
      raise exception 'Time range is outside the poll';
    end if;

    v_parsed := v_parsed || jsonb_build_array(
      jsonb_build_object('start_time', v_start, 'end_time', v_end)
    );
  end loop;

  if exists (
    with ranges as (
      select
        (value ->> 'start_time')::timestamptz as start_time,
        (value ->> 'end_time')::timestamptz as end_time,
        ordinality
      from jsonb_array_elements(v_parsed) with ordinality
    )
    select 1
    from ranges a
    join ranges b
      on a.ordinality < b.ordinality
      and a.start_time < b.end_time
      and b.start_time < a.end_time
  ) then
    raise exception 'Availability ranges overlap';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_invitee_id::text, 0)
  );

  select er.id into v_response_id
  from public.event_responses er
  where er.invitee_id = v_invitee_id;

  if v_response_id is null then
    insert into public.event_responses (event_id, guest_name, invitee_id)
    values (v_event_id, v_display_name, v_invitee_id)
    returning id into v_response_id;
  end if;

  delete from public.availability_ranges
  where response_id = v_response_id;

  insert into public.availability_ranges (response_id, start_time, end_time)
  select
    v_response_id,
    (value ->> 'start_time')::timestamptz,
    (value ->> 'end_time')::timestamptz
  from jsonb_array_elements(v_parsed);

  get diagnostics saved_count = row_count;
  return saved_count;
end;
$$;


-- =========================================================
-- 6. EVERYONE'S ANSWERS
--
-- Organizer view (with each person's invite token, to copy
-- their link) and invitee view (names and times only).
-- =========================================================

create or replace function public.pb04_poll_answers(
  p_event_id uuid,
  p_with_tokens boolean
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'member_id', m.id,
      'display_name', m.display_name,
      'title', m.title,
      'is_required', pi.is_required,
      'invite_token', case when p_with_tokens then pi.invite_token end,
      'responded_at', er.created_at,
      'ranges', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'start_time', ar.start_time,
            'end_time', ar.end_time
          )
          order by ar.start_time
        )
        from public.availability_ranges ar
        where ar.response_id = er.id
      ), '[]'::jsonb)
    )
    order by m.display_name
  ), '[]'::jsonb)
  from public.poll_invitees pi
  join public.team_members m on m.id = pi.member_id
  left join public.event_responses er on er.invitee_id = pi.id
  where pi.event_id = p_event_id;
$$;

revoke all on function public.pb04_poll_answers(uuid, boolean) from public, anon, authenticated;


create or replace function public.get_poll_status(
  p_event_id uuid,
  p_organizer_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb04_require_organizer(p_event_id, p_organizer_token);

  return jsonb_build_object(
    'poll', public.pb04_poll_json(p_event_id),
    'invitees', public.pb04_poll_answers(p_event_id, true)
  );
end;
$$;


create or replace function public.get_poll_results_for_invitee(
  p_invite_token uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_event_id uuid;
begin
  select pi.event_id into v_event_id
  from public.poll_invitees pi
  where pi.invite_token = p_invite_token;

  if not found then
    raise exception 'Poll not found';
  end if;

  return jsonb_build_object(
    'poll', public.pb04_poll_json(v_event_id) - 'id',
    'invitees', public.pb04_poll_answers(v_event_id, false)
  );
end;
$$;


-- =========================================================
-- 7. MARK SOMEONE REQUIRED OR OPTIONAL (RESULTS)
-- =========================================================

create or replace function public.set_poll_invitee_required(
  p_event_id uuid,
  p_organizer_token uuid,
  p_member_id uuid,
  p_is_required boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb04_require_organizer(p_event_id, p_organizer_token);

  update public.poll_invitees
  set is_required = coalesce(p_is_required, false)
  where event_id = p_event_id
    and member_id = p_member_id;

  if not found then
    raise exception 'That person was not asked';
  end if;
end;
$$;


-- =========================================================
-- 8. "REPEAT WEEKLY": SAVE AN ANSWER AS WEEKLY HOURS
--
-- Same checks as save_my_availability (006), which it calls.
-- =========================================================

create or replace function public.save_weekly_from_invite(
  p_invite_token uuid,
  p_windows jsonb
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_member_id uuid;
  v_member_token uuid;
begin
  select m.id, m.member_token
  into v_member_id, v_member_token
  from public.poll_invitees pi
  join public.team_members m on m.id = pi.member_id
  where pi.invite_token = p_invite_token;

  if not found then
    raise exception 'Poll not found';
  end if;

  return public.save_my_availability(v_member_id, v_member_token, p_windows);
end;
$$;


-- =========================================================
-- 9. DROP 007'S HOURS NOW NOTHING READS THEM
-- =========================================================

alter table public.events drop column if exists earliest_minute;
alter table public.events drop column if exists latest_minute;


-- =========================================================
-- 10. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.create_poll(uuid, uuid, text, date, date, integer, integer, timestamptz, uuid[], uuid[]) from public, anon, authenticated;
revoke all on function public.get_poll_for_invitee(uuid) from public, anon, authenticated;
revoke all on function public.submit_poll_response(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.get_poll_status(uuid, uuid) from public, anon, authenticated;
revoke all on function public.get_poll_results_for_invitee(uuid) from public, anon, authenticated;
revoke all on function public.set_poll_invitee_required(uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.save_weekly_from_invite(uuid, jsonb) from public, anon, authenticated;

grant execute on function public.create_poll(uuid, uuid, text, date, date, integer, integer, timestamptz, uuid[], uuid[]) to anon, authenticated;
grant execute on function public.get_poll_for_invitee(uuid) to anon, authenticated;
grant execute on function public.submit_poll_response(uuid, jsonb) to anon, authenticated;
grant execute on function public.get_poll_status(uuid, uuid) to anon, authenticated;
grant execute on function public.get_poll_results_for_invitee(uuid) to anon, authenticated;
grant execute on function public.set_poll_invitee_required(uuid, uuid, uuid, boolean) to anon, authenticated;
grant execute on function public.save_weekly_from_invite(uuid, jsonb) to anon, authenticated;


commit;
