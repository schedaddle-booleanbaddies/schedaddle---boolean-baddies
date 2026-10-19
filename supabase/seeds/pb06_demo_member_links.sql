-- =========================================================
-- SCHEDADDLE PB-06
-- Fixed member links for the demo team
--
-- Gives the Scrum 1 members from pb05_demo_team.sql known
-- swap links, so the demo can open them without looking
-- anything up. Demo data only, for the same reason as the
-- PB-05 seed: these tokens are in the repo.
--
-- Run after 004_pb06_shift_swaps.sql. Safe to re-run.
--
-- Riley's token is the same one pb02_demo_availability.sql
-- sets and schedaddle/src/lib/auth/current-user.ts uses, so
-- running this seed doesn't break the signed-in pages.
--
-- Swap links once applied (/shift-swap/<token>):
--   Marcus Reed (manager)  9f66d84c-cfc1-4b91-8881-47e1cb737b20
--   Maya Alvarez           4d10598c-a6dd-4a93-963a-4b78bc529c76
--   Jordan Kim             9f86d4d1-c9ce-43e5-bce3-b370b89451e8
--   Priya Shah             28672bcc-601d-471e-a52f-a5ba6a77c1bf
--   Daniel Okafor          4df93447-9647-4c94-a563-68df54b90779
--   Riley Chen             f26f6963-30b4-4aa5-a9f6-4a1c381ec91d
-- =========================================================

begin;

update public.team_members as m
set member_token = links.member_token
from (
  values
    ('b0000000-0000-4000-8000-000000000001'::uuid, '9f66d84c-cfc1-4b91-8881-47e1cb737b20'::uuid),
    ('b0000000-0000-4000-8000-000000000002'::uuid, '4d10598c-a6dd-4a93-963a-4b78bc529c76'::uuid),
    ('b0000000-0000-4000-8000-000000000003'::uuid, '9f86d4d1-c9ce-43e5-bce3-b370b89451e8'::uuid),
    ('b0000000-0000-4000-8000-000000000004'::uuid, '28672bcc-601d-471e-a52f-a5ba6a77c1bf'::uuid),
    ('b0000000-0000-4000-8000-000000000005'::uuid, '4df93447-9647-4c94-a563-68df54b90779'::uuid),
    ('b0000000-0000-4000-8000-000000000006'::uuid, 'f26f6963-30b4-4aa5-a9f6-4a1c381ec91d'::uuid)
) as links (member_id, member_token)
where m.id = links.member_id;

commit;
