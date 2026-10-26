-- =========================================================
-- SCHEDADDLE PB-17
-- Announcements in a second language
--
-- The Compose Announcement design lets the author add the
-- same message in another language. Both versions go out as
-- one announcement, so nobody is left out and nothing is
-- sent twice.
--
--   second_language  ISO 639-1 code, e.g. 'es'
--   second_body      the message in that language
--
-- Both are set or both are null. The author writes the
-- translation; there's no automatic translation yet.
--
-- Also limits each member to 5 announcements in 10 minutes,
-- so a script or a stuck button can't flood the team's feed,
-- and refuses text that is only tabs or line breaks: 014 used
-- trim(), which only strips spaces.
--
-- Additive: two new columns and an index. post_team_announcement
-- gains two parameters, so the 014 version is dropped first
-- (two versions would make the API call ambiguous).
-- Run after 014_pb17_team_announcements.sql.
-- =========================================================

begin;


-- =========================================================
-- 1. SECOND LANGUAGE COLUMNS
-- =========================================================

alter table public.team_announcements
add column if not exists second_language text;

alter table public.team_announcements
add column if not exists second_body text;

alter table public.team_announcements
drop constraint if exists team_announcements_second_language_valid;

-- Written so it is never NULL: a CHECK that comes out NULL
-- passes, so "a and b or c" would let a language without a
-- message (or the reverse) through.
alter table public.team_announcements
add constraint team_announcements_second_language_valid
check (
  (second_language is null) = (second_body is null)
  and (
    second_language is null
    or (
      second_language ~ '^[a-z]{2}$'
      and second_body ~ '[^[:space:]]'
      and length(second_body) <= 2000
    )
  )
);

-- Whitespace of any kind isn't a message or a title. NOT VALID:
-- checked for every new or changed row, without re-checking
-- rows that are already there.
alter table public.team_announcements
drop constraint if exists team_announcements_text_not_blank;

alter table public.team_announcements
add constraint team_announcements_text_not_blank
check (
  body ~ '[^[:space:]]'
  and (title is null or title ~ '[^[:space:]]')
) not valid;

-- For the rate limit in post_team_announcement.
create index if not exists team_announcements_member_created_idx
on public.team_announcements (member_id, created_at desc);


-- =========================================================
-- 2. TRIM
--
-- Internal helper: strips whitespace of every kind (spaces,
-- tabs, line breaks) from both ends, and turns what's left
-- into null if it's empty. Not granted to anyone.
-- =========================================================

create or replace function public.pb17_clean(p_text text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select nullif(regexp_replace(p_text, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '')
$$;

revoke all on function public.pb17_clean(text) from public, anon, authenticated;


-- =========================================================
-- 3. READ MY TEAM'S ANNOUNCEMENTS
--
-- Same as 014, plus the second language.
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
-- Same as 014, plus an optional second language (pass both
-- or neither) and the rate limit. The languages match the
-- app's list (lib/announcements/announcements.ts).
-- =========================================================

drop function if exists public.post_team_announcement(uuid, uuid, text, text, text);

create or replace function public.post_team_announcement(
  p_member_id uuid,
  p_member_token uuid,
  p_title text,
  p_body text,
  p_author_name text default null,
  p_second_language text default null,
  p_second_body text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_team_id uuid;
  v_title text := public.pb17_clean(p_title);
  v_body text := public.pb17_clean(p_body);
  v_author text := public.pb17_clean(p_author_name);
  v_language text := lower(public.pb17_clean(p_second_language));
  v_second text := public.pb17_clean(p_second_body);
  v_id uuid;
begin
  perform public.pb02_require_member(p_member_id, p_member_token);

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

  -- Two posts at once from the same member would otherwise
  -- both pass the count below.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('pb17:' || p_member_id::text, 0)
  );

  if (
    select count(*)
    from public.team_announcements
    where member_id = p_member_id
      and created_at > now() - interval '10 minutes'
  ) >= 5 then
    raise exception 'You''re posting too quickly. Wait a few minutes and try again';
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
    body,
    second_language,
    second_body
  )
  values (
    v_team_id,
    p_member_id,
    v_author,
    v_title,
    v_body,
    v_language,
    v_second
  )
  returning id into v_id;

  return v_id;
end;
$$;


-- =========================================================
-- 5. WHO CAN CALL WHAT
-- =========================================================

revoke all on function public.post_team_announcement(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;

grant execute on function public.post_team_announcement(uuid, uuid, text, text, text, text, text) to anon, authenticated;


commit;
