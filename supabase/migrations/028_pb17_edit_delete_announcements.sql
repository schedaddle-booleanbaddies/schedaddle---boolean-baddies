-- =========================================================
-- SCHEDADDLE PB-17
-- Edit and delete your own announcements
--
-- The author of an announcement can change it or delete it.
-- Nobody else can, whatever their role. An edited post keeps
-- its place in the feed (newest first by when it was posted)
-- and says "(edited)".
--
--   edited_at  when the text last changed, or null
--
-- The feed also says which posts are the reader's own
-- ("mine"), so the app knows where to show Edit and Delete,
-- without handing out member IDs.
--
-- Additive: one new column and two new functions;
-- get_team_announcements is the 015 version plus two fields.
-- Run after 015_pb17_announcement_second_language.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. EDITED COLUMN
-- =========================================================

alter table public.team_announcements
add column if not exists edited_at timestamptz;


-- =========================================================
-- 2. READ MY TEAM'S ANNOUNCEMENTS
--
-- Same as 015, plus edited_at and mine.
-- =========================================================

create or replace function public.get_team_announcements(
  p_member_id uuid,
  p_member_token uuid,
  p_limit integer default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_team_id uuid;
  v_limit integer := least(greatest(coalesce(p_limit, 200), 1), 200);
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  select m.team_id
  into v_team_id
  from public.team_members m
  where m.id = p_member_id;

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

    'announcements', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'title', a.title,
          'body', a.body,
          'second_language', a.second_language,
          'second_body', a.second_body,
          'author_name', coalesce(a.author_name, m.display_name, 'Former member'),
          'author_role', m.role,
          'created_at', a.created_at,
          'edited_at', a.edited_at,
          'mine', a.member_id is not distinct from p_member_id
        )
        order by a.created_at desc, a.id desc
      )
      from (
        select *
        from public.team_announcements
        where team_id = v_team_id
        order by created_at desc, id desc
        limit v_limit
      ) a
      left join public.team_members m on m.id = a.member_id
    ), '[]'::jsonb)
  );
end;
$$;


-- =========================================================
-- 3. EDIT MY ANNOUNCEMENT
--
-- Replaces the title, message and second language, with the
-- same rules as posting (015). Saving without a change
-- doesn't mark the post as edited.
-- =========================================================

create or replace function public.edit_team_announcement(
  p_member_id uuid,
  p_member_token uuid,
  p_announcement_id uuid,
  p_title text,
  p_body text,
  p_second_language text default null,
  p_second_body text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_title text := public.pb17_clean(p_title);
  v_body text := public.pb17_clean(p_body);
  v_language text := lower(public.pb17_clean(p_second_language));
  v_second text := public.pb17_clean(p_second_body);
  v_post public.team_announcements%rowtype;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  select *
  into v_post
  from public.team_announcements
  where id = p_announcement_id
  for update;

  -- The same message whether it doesn't exist or isn't theirs,
  -- so nobody can probe for other teams' posts.
  if not found or v_post.member_id is distinct from p_member_id then
    raise exception 'You can only edit your own announcements';
  end if;

  if v_body is null then
    raise exception 'Write a message before posting';
  end if;

  if length(v_body) > 2000 or length(v_second) > 2000 then
    raise exception 'Messages can be up to 2000 characters';
  end if;

  if length(v_title) > 120 then
    raise exception 'Titles can be up to 120 characters';
  end if;

  if (v_language is null) <> (v_second is null) then
    raise exception 'Add the second-language message, or turn the second language off';
  end if;

  if v_language is not null and v_language not in ('es', 'fr', 'vi', 'tl', 'zh', 'ko') then
    raise exception 'Choose a language from the list';
  end if;

  if v_post.title is not distinct from v_title
    and v_post.body = v_body
    and v_post.second_language is not distinct from v_language
    and v_post.second_body is not distinct from v_second then
    return;
  end if;

  update public.team_announcements
  set title = v_title,
      body = v_body,
      second_language = v_language,
      second_body = v_second,
      edited_at = now()
  where id = p_announcement_id;
end;
$$;


-- =========================================================
-- 4. DELETE MY ANNOUNCEMENT
-- =========================================================

create or replace function public.delete_team_announcement(
  p_member_id uuid,
  p_member_token uuid,
  p_announcement_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  delete from public.team_announcements
  where id = p_announcement_id
    and member_id = p_member_id;

  if not found then
    raise exception 'You can only delete your own announcements';
  end if;
end;
$$;


-- =========================================================
-- 5. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.edit_team_announcement(uuid, uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.delete_team_announcement(uuid, uuid, uuid) from public, anon, authenticated;

grant execute on function public.edit_team_announcement(uuid, uuid, uuid, text, text, text, text) to anon, authenticated;
grant execute on function public.delete_team_announcement(uuid, uuid, uuid) to anon, authenticated;


commit;
