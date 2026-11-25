-- =========================================================
-- SCHEDADDLE PB-14
-- Dashboard Widget Customization
--
-- Each member keeps their own Dashboard layout: which cards
-- are shown and in what order. Stored as a JSON array on
-- team_members:
--
--   [ { "id": "stats", "visible": true },
--     { "id": "week",  "visible": false }, ... ]
--
-- null means "never customized": the app shows its default
-- layout. Saving null (Reset to default) goes back to that.
--
-- The card IDs belong to the app (lib/dashboard/layout.ts),
-- so this only checks the shape. The app drops IDs it no
-- longer knows and adds cards it has added since.
--
-- Same rules as 006: a member proves who they are with their
-- member_token, and every read and write goes through a
-- security definer function that checks it first.
--
-- Additive: one new column, two new functions.
-- Run after 012_pb09_link_host_name.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. LAYOUT COLUMN
-- =========================================================

alter table public.team_members
add column if not exists dashboard_layout jsonb;


-- =========================================================
-- 2. READ MY LAYOUT
--
-- Returns the saved array, or null if the member has never
-- saved one.
-- =========================================================

create or replace function public.get_my_dashboard_layout(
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

  return (
    select m.dashboard_layout
    from public.team_members m
    where m.id = p_member_id
  );
end;
$$;


-- =========================================================
-- 3. SAVE MY LAYOUT
--
-- Replaces the member's layout. null resets to the default.
-- Each card appears at most once.
-- =========================================================

create or replace function public.save_my_dashboard_layout(
  p_member_id uuid,
  p_member_token uuid,
  p_layout jsonb
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_card jsonb;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  if p_layout is not null then
    if jsonb_typeof(p_layout) <> 'array'
      or jsonb_array_length(p_layout) > 20 then
      raise exception 'Invalid dashboard layout';
    end if;

    for v_card in
      select value from jsonb_array_elements(p_layout)
    loop
      if jsonb_typeof(v_card) <> 'object'
        or jsonb_typeof(v_card -> 'id') is distinct from 'string'
        or jsonb_typeof(v_card -> 'visible') is distinct from 'boolean'
        or (v_card ->> 'id') !~ '^[a-z][a-z-]{0,39}$' then
        raise exception 'Invalid dashboard layout';
      end if;
    end loop;

    if (
      select count(distinct value ->> 'id')
      from jsonb_array_elements(p_layout)
    ) <> jsonb_array_length(p_layout) then
      raise exception 'Invalid dashboard layout';
    end if;

    -- Store only the two known keys, whatever else was sent.
    p_layout := coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', value ->> 'id',
          'visible', (value ->> 'visible')::boolean
        )
        order by ordinality
      )
      from jsonb_array_elements(p_layout) with ordinality
    ), '[]'::jsonb);
  end if;

  update public.team_members
  set dashboard_layout = p_layout
  where id = p_member_id;
end;
$$;


-- =========================================================
-- 4. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_my_dashboard_layout(uuid, uuid) from public, anon, authenticated;
revoke all on function public.save_my_dashboard_layout(uuid, uuid, jsonb) from public, anon, authenticated;

grant execute on function public.get_my_dashboard_layout(uuid, uuid) to anon, authenticated;
grant execute on function public.save_my_dashboard_layout(uuid, uuid, jsonb) to anon, authenticated;


commit;
