-- =========================================================
-- SCHEDADDLE
-- Delete your own team polls and booking links
--
-- Availability listed every poll and booking link with no way
-- to get rid of one. Now their owner can delete them:
--
--   delete_poll           the member who created the poll
--   delete_booking_link   the member whose link it is
--
-- Everything hanging off them goes too, through the foreign
-- keys' on delete cascade (001, 007, 011, 029): a poll's
-- invitees and answers, a link's bookings and time requests.
--
-- Signed-in members only, like Team Defaults in 023: the demo
-- teams' members have no account_key, so visitors trying the
-- demo signed out can't delete the shared demo data.
--
-- Additive: two new functions.
-- Run after 029_pb20_time_requests.sql.
-- =========================================================

begin;


create or replace function public.delete_poll(
  p_member_id uuid,
  p_member_token uuid,
  p_poll_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  if not exists (
    select 1 from public.team_members
    where id = p_member_id and account_key is not null
  ) then
    raise exception 'Sign in to delete polls';
  end if;

  -- The same message whether it doesn't exist or isn't theirs,
  -- so nobody can probe for other people's polls.
  delete from public.events
  where id = p_poll_id
    and kind = 'poll'
    and created_by_member_id = p_member_id;

  if not found then
    raise exception 'Poll not found';
  end if;
end;
$$;


create or replace function public.delete_booking_link(
  p_member_id uuid,
  p_member_token uuid,
  p_link_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  if not exists (
    select 1 from public.team_members
    where id = p_member_id and account_key is not null
  ) then
    raise exception 'Sign in to delete booking links';
  end if;

  delete from public.booking_links
  where id = p_link_id
    and member_id = p_member_id;

  if not found then
    raise exception 'Booking link not found';
  end if;
end;
$$;


revoke all on function public.delete_poll(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.delete_booking_link(uuid, uuid, uuid) from public, anon, authenticated;

grant execute on function public.delete_poll(uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.delete_booking_link(uuid, uuid, uuid) to anon, authenticated;


commit;
