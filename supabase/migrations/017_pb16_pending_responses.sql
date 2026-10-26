-- =========================================================
-- SCHEDADDLE PB-16
-- See Outstanding Responses
--
-- One read for the dashboard's Pending responses card, in
-- both directions:
--   * waiting_on_you: open polls the member was asked and
--     hasn't answered (AC 5);
--   * waiting_on_others: for open polls the member created,
--     each person asked who hasn't answered (AC 1). Someone
--     drops off as soon as they answer (AC 2).
-- Each row carries when the poll was sent, so the card can
-- show how long it has been waiting (AC 3). Both lists empty
-- is the "nothing outstanding" state (AC 4).
--
-- Closed polls are left out: they take no more answers, so
-- nobody is waiting on them.
--
-- Read-only. Same rules as 006 and 007: checks the member
-- token, never returns another member's token, and returns
-- an invite token only to the person it belongs to.
--
-- Run after 007 (and 009, which the app already needs).
-- =========================================================

begin;

create or replace function public.get_pending_responses(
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

  return jsonb_build_object(
    'waiting_on_you', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'event_id', e.id,
          'title', e.title,
          'sent_at', e.created_at,
          'closes_at', e.closes_at,
          'organizer_name', organizer.display_name,
          'invite_token', mine.invite_token
        )
        order by e.created_at
      )
      from public.poll_invitees mine
      join public.events e on e.id = mine.event_id
      left join public.team_members organizer on organizer.id = e.created_by_member_id
      where mine.member_id = p_member_id
        and e.kind = 'poll'
        and not public.pb04_poll_is_closed(e.id)
        and not exists (
          select 1
          from public.event_responses er
          where er.invitee_id = mine.id
        )
    ), '[]'::jsonb),

    'waiting_on_others', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'event_id', e.id,
          'title', e.title,
          'sent_at', e.created_at,
          'closes_at', e.closes_at,
          'organizer_token', e.organizer_token,
          'member_id', m.id,
          'display_name', m.display_name
        )
        order by e.created_at, m.display_name
      )
      from public.events e
      join public.poll_invitees pi on pi.event_id = e.id
      join public.team_members m on m.id = pi.member_id
      where e.created_by_member_id = p_member_id
        and e.kind = 'poll'
        and not public.pb04_poll_is_closed(e.id)
        and not exists (
          select 1
          from public.event_responses er
          where er.invitee_id = pi.id
        )
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_pending_responses(uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_pending_responses(uuid, uuid) to anon, authenticated;

commit;
