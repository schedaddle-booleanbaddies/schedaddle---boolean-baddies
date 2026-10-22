-- =========================================================
-- SCHEDADDLE PB-17
-- Team Announcements
--
-- Persistent team-wide posts, so schedule news doesn't get
-- lost in a group chat. A member reads and posts to their
-- own team's feed, newest first.
--
-- Who can post: every member of the team for now. PB-18
-- (roles and permissions) can restrict it in
-- post_team_announcement without changing the app.
--
-- The author's name is the account that was signed in when
-- it was posted (Google / Microsoft), like PB-09's host name
-- in 012. Nobody signed in → the member's own name.
--
-- Same rules as 006: a member proves who they are with their
-- member_token, nobody touches the table directly, and every
-- read and write goes through a security definer function
-- that checks the token first.
--
-- Run after 013_pb14_dashboard_layout.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. ANNOUNCEMENTS
-- =========================================================

create table if not exists public.team_announcements (
  id uuid primary key default gen_random_uuid(),

  team_id uuid not null
    references public.teams(id)
    on delete cascade,

  -- Kept when the author leaves the team, so the post stays.
  member_id uuid
    references public.team_members(id)
    on delete set null,

  -- The signed-in account's name, or null for the member's.
  author_name text,

  -- Optional headline.
  title text,

  body text not null,

  created_at timestamptz not null default now(),

  constraint team_announcements_author_name_valid
    check (author_name is null or length(trim(author_name)) between 1 and 100),

  constraint team_announcements_title_valid
    check (title is null or length(trim(title)) between 1 and 120),

  constraint team_announcements_body_valid
    check (length(trim(body)) between 1 and 2000)
);

create index if not exists team_announcements_team_created_idx
on public.team_announcements (team_id, created_at desc, id desc);


-- =========================================================
-- 2. NO DIRECT TABLE ACCESS
-- =========================================================

alter table public.team_announcements enable row level security;

revoke all on public.team_announcements from anon, authenticated;


-- =========================================================
-- 3. READ MY TEAM'S ANNOUNCEMENTS
--
-- Returns the team and its announcements, newest first
-- (AC 2). p_limit caps how many, e.g. 2 for the Dashboard
-- card; null returns the latest 200.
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
          'author_name', coalesce(a.author_name, m.display_name, 'Former member'),
          'author_role', m.role,
          'created_at', a.created_at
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
-- 4. POST AN ANNOUNCEMENT
--
-- Posts to the member's own team. A blank message is
-- rejected (AC 4). Returns the new announcement's id.
-- =========================================================

create or replace function public.post_team_announcement(
  p_member_id uuid,
  p_member_token uuid,
  p_title text,
  p_body text,
  p_author_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_team_id uuid;
  v_title text := nullif(trim(p_title), '');
  v_body text := trim(p_body);
  v_author text := nullif(trim(p_author_name), '');
  v_id uuid;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

  if v_body is null or v_body = '' then
    raise exception 'Write a message before posting';
  end if;

  if length(v_body) > 2000 then
    raise exception 'Messages can be up to 2000 characters';
  end if;

  if length(v_title) > 120 then
    raise exception 'Titles can be up to 120 characters';
  end if;

  if length(v_author) > 100 then
    v_author := left(v_author, 100);
  end if;

  select m.team_id
  into v_team_id
  from public.team_members m
  where m.id = p_member_id;

  insert into public.team_announcements (
    team_id,
    member_id,
    author_name,
    title,
    body
  )
  values (
    v_team_id,
    p_member_id,
    v_author,
    v_title,
    v_body
  )
  returning id into v_id;

  return v_id;
end;
$$;


-- =========================================================
-- 5. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.get_team_announcements(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.post_team_announcement(uuid, uuid, text, text, text) from public, anon, authenticated;

grant execute on function public.get_team_announcements(uuid, uuid, integer) to anon, authenticated;
grant execute on function public.post_team_announcement(uuid, uuid, text, text, text) to anon, authenticated;


commit;
