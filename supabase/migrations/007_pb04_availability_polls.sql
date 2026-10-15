-- =========================================================
-- SCHEDADDLE PB-04
-- Create an Availability Poll and Track Responses
--
-- A poll is a PB-01 event (kind = 'poll') sent to members
-- of one team (PB-05's teams and team_members). Each person
-- asked gets a private invite link. Their answer is stored
-- as an ordinary event response with availability ranges,
-- so PB-01's organizer results and PB-03's heat map work on
-- polls without changes.
--
-- Additive only: new columns on events and event_responses,
-- one new table, and a trigger. No PB-01 function changes.
--
-- Stand-ins until login exists, as in 003 and 006:
--   * the organizer manages a poll through a private link
--     carrying the event's organizer_token (from 001);
--   * the person creating it proves who they are with their
--     member_token (from 006).
--
-- Run after 006_pb02_saved_availability.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. POLL COLUMNS ON EVENTS
-- =========================================================

alter table public.events
add column if not exists kind text not null default 'event';

alter table public.events
add column if not exists team_id uuid
references public.teams(id)
on delete cascade;

alter table public.events
add column if not exists created_by_member_id uuid
references public.team_members(id)
on delete set null;

-- Minutes after local midnight in the team's time zone.
alter table public.events
add column if not exists earliest_minute smallint;

alter table public.events
add column if not exists latest_minute smallint;

-- When the poll stops taking answers on its own, and when
-- the organizer closed it early (null while open).
alter table public.events
add column if not exists closes_at timestamptz;

alter table public.events
add column if not exists closed_at timestamptz;

alter table public.events
drop constraint if exists events_kind_valid;

alter table public.events
add constraint events_kind_valid
check (kind in ('event', 'poll'));

alter table public.events
drop constraint if exists events_poll_fields_present;

alter table public.events
add constraint events_poll_fields_present
check (
  kind = 'event'
  or (
    team_id is not null
    and earliest_minute is not null
    and latest_minute is not null
    and closes_at is not null
  )
);

alter table public.events
drop constraint if exists events_poll_hours_valid;

alter table public.events
add constraint events_poll_hours_valid
check (
  earliest_minute is null
  or (
    earliest_minute between 0 and 1439
    and latest_minute > earliest_minute
    and latest_minute <= 1440
  )
);

create index if not exists events_team_id_idx
on public.events (team_id, created_at desc)
where kind = 'poll';


-- =========================================================
-- 2. WHO A POLL ASKS
-- =========================================================

create table if not exists public.poll_invitees (
  id uuid primary key default gen_random_uuid(),

  event_id uuid not null
    references public.events(id)
    on delete cascade,

  member_id uuid not null
    references public.team_members(id)
    on delete cascade,

  -- The private link for this person and this poll only.
  invite_token uuid not null default gen_random_uuid(),

  created_at timestamptz not null default now(),

  constraint poll_invitees_event_member_key
    unique (event_id, member_id)
);

create unique index if not exists poll_invitees_invite_token_key
on public.poll_invitees (invite_token);


-- =========================================================
-- 3. LINK RESPONSES TO THE PERSON ASKED
--
-- One response per invitee. Answering again replaces its
-- ranges rather than adding a second response.
-- =========================================================

alter table public.event_responses
add column if not exists invitee_id uuid
references public.poll_invitees(id)
on delete cascade;

create unique index if not exists event_responses_invitee_id_key
on public.event_responses (invitee_id)
where invitee_id is not null;


-- =========================================================
-- 4. NO DIRECT TABLE ACCESS
-- =========================================================

alter table public.poll_invitees enable row level security;

revoke all on public.poll_invitees from anon, authenticated;


-- =========================================================
-- 5. CLOSED POLLS TAKE NO NEW ANSWERS (AC 3)
--
-- Enforced on the tables, so it also holds for PB-01's
-- guest functions, which know nothing about polls. A poll
-- also only takes answers from the people it asked.
-- =========================================================

create or replace function public.pb04_poll_is_closed(
  p_event_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce((
    select e.kind = 'poll'
      and (e.closed_at is not null or e.closes_at <= now())
    from public.events e
    where e.id = p_event_id
  ), false);
$$;

create or replace function public.pb04_guard_poll_responses()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_event_id uuid;
  v_kind text;
  v_invitee_id uuid;
begin
  if tg_table_name = 'event_responses' then
    v_event_id := new.event_id;
    v_invitee_id := new.invitee_id;
  else
    select er.event_id, er.invitee_id
    into v_event_id, v_invitee_id
    from public.event_responses er
    where er.id = new.response_id;
  end if;

  select e.kind into v_kind
  from public.events e
  where e.id = v_event_id;

  if v_kind is distinct from 'poll' then
    return new;
  end if;

  if v_invitee_id is null then
    raise exception 'This poll only takes answers from the people it asked';
  end if;

  if public.pb04_poll_is_closed(v_event_id) then
    raise exception 'This poll is closed';
  end if;

  return new;
end;
$$;

drop trigger if exists pb04_guard_poll_responses on public.event_responses;

create trigger pb04_guard_poll_responses
before insert on public.event_responses
for each row execute function public.pb04_guard_poll_responses();

drop trigger if exists pb04_guard_poll_ranges on public.availability_ranges;

create trigger pb04_guard_poll_ranges
before insert on public.availability_ranges
for each row execute function public.pb04_guard_poll_responses();

revoke all on function public.pb04_poll_is_closed(uuid) from public, anon, authenticated;
revoke all on function public.pb04_guard_poll_responses() from public, anon, authenticated;


-- =========================================================
-- 6. ORGANIZER CHECK
--
-- Internal helper, not granted to anyone.
-- =========================================================

create or replace function public.pb04_require_organizer(
  p_event_id uuid,
  p_organizer_token uuid
)
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_event_id is null
    or p_organizer_token is null
    or not exists (
      select 1
      from public.events
      where id = p_event_id
        and organizer_token = p_organizer_token
        and kind = 'poll'
    ) then
    raise exception 'Poll not found';
  end if;
end;
$$;

revoke all
on function public.pb04_require_organizer(uuid, uuid)
from public, anon, authenticated;


-- =========================================================
-- 7. MY TEAM
--
-- The member's team and its people, for choosing who to
-- ask. Never returns a token.
-- =========================================================

create or replace function public.get_my_team(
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

  return jsonb_build_object(
    'team', (
      select jsonb_build_object(
        'id', t.id,
        'name', t.name,
        'time_zone', t.time_zone
      )
      from public.teams t
      where t.id = v_team_id
    ),

    'members', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'display_name', m.display_name,
          'title', m.title,
          'role', m.role
        )
        order by m.display_name
      )
      from public.team_members m
      where m.team_id = v_team_id
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 8. CREATE A POLL (AC 1)
--
-- Asks members of the creator's own team. Returns the
-- organizer link details and each person's invite link
-- token, so the creator can send them.
-- =========================================================

create or replace function public.create_poll(
  p_member_id uuid,
  p_member_token uuid,
  p_title text,
  p_start_date date,
  p_end_date date,
  p_earliest_minute integer,
  p_latest_minute integer,
  p_closes_at timestamptz,
  p_invitee_member_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_team_id uuid;
  v_event_id uuid;
  v_organizer_token uuid;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  select team_id into v_team_id
  from public.team_members
  where id = p_member_id;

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

  if p_earliest_minute is null
    or p_latest_minute is null
    or p_earliest_minute not between 0 and 1439
    or p_latest_minute <= p_earliest_minute
    or p_latest_minute > 1440 then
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
    earliest_minute,
    latest_minute,
    closes_at
  )
  values (
    trim(p_title),
    p_start_date,
    p_end_date,
    'poll',
    v_team_id,
    p_member_id,
    p_earliest_minute,
    p_latest_minute,
    p_closes_at
  )
  returning id, organizer_token
  into v_event_id, v_organizer_token;

  insert into public.poll_invitees (event_id, member_id)
  select distinct v_event_id, invitee.member_id
  from unnest(p_invitee_member_ids) as invitee(member_id);

  return jsonb_build_object(
    'event_id', v_event_id,
    'organizer_token', v_organizer_token
  );
end;
$$;


-- =========================================================
-- 9. OPEN AN INVITE LINK
--
-- The poll, who the link is for, what they answered so far
-- and their saved PB-02 availability, so the page can offer
-- to fill it in for them. Never returns the organizer token
-- or the event ID.
-- =========================================================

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

  return jsonb_build_object(
    'poll', (
      select jsonb_build_object(
        'title', e.title,
        'start_date', e.start_date,
        'end_date', e.end_date,
        'earliest_minute', e.earliest_minute,
        'latest_minute', e.latest_minute,
        'closes_at', e.closes_at,
        'is_closed', public.pb04_poll_is_closed(e.id),
        'team_name', t.name,
        'time_zone', t.time_zone
      )
      from public.events e
      join public.teams t on t.id = e.team_id
      where e.id = v_event_id
    ),

    'invitee', (
      select jsonb_build_object(
        'display_name', m.display_name,
        'title', m.title
      )
      from public.team_members m
      where m.id = v_member_id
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
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 10. ANSWER A POLL (AC 1, AC 3)
--
-- Expects a JSON array of { "start_time", "end_time" }
-- instants. Each range must fall on one of the poll's days
-- and inside its hours, in the team's time zone. Answering
-- again replaces the earlier ranges. An empty array is a
-- valid answer: none of these times work.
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
    e.earliest_minute,
    e.latest_minute,
    t.time_zone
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
  join public.teams t on t.id = e.team_id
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
    -- team's zone, so compare there.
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

  -- Two submissions at once from the same link would
  -- otherwise both create a response.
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
-- 11. TRACK RESPONSES (AC 2, AC 3)
--
-- The poll, everyone it asked with whether and when they
-- answered, and what they answered. Includes each person's
-- invite token so the organizer can copy their link.
-- =========================================================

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
    'poll', (
      select jsonb_build_object(
        'id', e.id,
        'title', e.title,
        'start_date', e.start_date,
        'end_date', e.end_date,
        'earliest_minute', e.earliest_minute,
        'latest_minute', e.latest_minute,
        'closes_at', e.closes_at,
        'closed_at', e.closed_at,
        'is_closed', public.pb04_poll_is_closed(e.id),
        'team_name', t.name,
        'time_zone', t.time_zone
      )
      from public.events e
      join public.teams t on t.id = e.team_id
      where e.id = p_event_id
    ),

    'invitees', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'member_id', m.id,
          'display_name', m.display_name,
          'title', m.title,
          'invite_token', pi.invite_token,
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
      )
      from public.poll_invitees pi
      join public.team_members m on m.id = pi.member_id
      left join public.event_responses er on er.invitee_id = pi.id
      where pi.event_id = p_event_id
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 12. CLOSE A POLL (AC 3)
--
-- Closing twice keeps the first time.
-- =========================================================

create or replace function public.close_poll(
  p_event_id uuid,
  p_organizer_token uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_closed_at timestamptz;
begin
  perform public.pb04_require_organizer(p_event_id, p_organizer_token);

  update public.events
  set closed_at = coalesce(closed_at, now())
  where id = p_event_id
  returning closed_at into v_closed_at;

  return v_closed_at;
end;
$$;


-- =========================================================
-- 13. MY TEAM'S POLLS
--
-- For the Availability Overview. The organizer token comes
-- back only for polls the caller created.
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
          end
        ) as poll
      from public.events e
      where e.kind = 'poll'
        and e.team_id = v_team_id
      order by e.created_at desc
      limit 20
    ) recent
  ), '[]'::jsonb);
end;
$$;


-- =========================================================
-- 14. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_my_team(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_poll(uuid, uuid, text, date, date, integer, integer, timestamptz, uuid[]) from public, anon, authenticated;
revoke all on function public.get_poll_for_invitee(uuid) from public, anon, authenticated;
revoke all on function public.submit_poll_response(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.get_poll_status(uuid, uuid) from public, anon, authenticated;
revoke all on function public.close_poll(uuid, uuid) from public, anon, authenticated;
revoke all on function public.list_team_polls(uuid, uuid) from public, anon, authenticated;

grant execute on function public.get_my_team(uuid, uuid) to anon, authenticated;
grant execute on function public.create_poll(uuid, uuid, text, date, date, integer, integer, timestamptz, uuid[]) to anon, authenticated;
grant execute on function public.get_poll_for_invitee(uuid) to anon, authenticated;
grant execute on function public.submit_poll_response(uuid, jsonb) to anon, authenticated;
grant execute on function public.get_poll_status(uuid, uuid) to anon, authenticated;
grant execute on function public.close_poll(uuid, uuid) to anon, authenticated;
grant execute on function public.list_team_polls(uuid, uuid) to anon, authenticated;


commit;
