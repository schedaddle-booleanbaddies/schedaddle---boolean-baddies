-- =========================================================
-- SCHEDADDLE PB-12
-- Choose a poll's slot size when creating it
--
-- Polls already store slot_minutes (008), but create_poll
-- (009) never set it, so every poll got the 30-minute
-- default. Create Poll now offers 1 hour, 30 minutes or 15
-- minutes, and create_poll takes it as p_slot_minutes.
--
-- p_slot_minutes defaults to 30, so a caller that doesn't
-- send it gets the same poll as before. The old signature is
-- dropped rather than overloaded, so there's only ever one
-- create_poll for PostgREST to pick.
--
-- Apply after 019. Otherwise the same as 009's create_poll.
-- =========================================================

begin;

drop function if exists public.create_poll(uuid, uuid, text, date, date, integer, integer, timestamptz, uuid[], uuid[]);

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
  p_required_member_ids uuid[] default '{}',
  p_slot_minutes integer default 30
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

  if p_slot_minutes is null or p_slot_minutes not in (15, 30, 60) then
    raise exception 'Invalid slot size';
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
    slot_minutes,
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
    p_slot_minutes,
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

revoke all on function public.create_poll(uuid, uuid, text, date, date, integer, integer, timestamptz, uuid[], uuid[], integer) from public, anon, authenticated;
grant execute on function public.create_poll(uuid, uuid, text, date, date, integer, integer, timestamptz, uuid[], uuid[], integer) to anon, authenticated;

commit;
