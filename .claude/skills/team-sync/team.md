# Team reference

The `team-sync` skill reads this file. It is the team's shared agreement about who owns what
and which stories lean on which, so change it through a pull request like any other file.

## Slack

Team channel: #all-schedaddle

## People

GitHub issue assignees are the source of truth for who owns a story. This table is for
matching a GitHub login to a person and seeing the whole plan at once.

| Name | GitHub | Sprint 1 | Sprint 2 | Sprint 3 |
|---|---|---|---|---|
| Andrea Vidican | andrea-vid | PB-01, PB-03 | PB-14, PB-17 | PB-15 |
| Melanie Cativo | tamara73 | PB-02, PB-04 | PB-16, PB-21 | PB-23 |
| Kimberly Martinez | 3ik54 | PB-07, PB-09 | PB-08, PB-13 | PB-22 |
| Tasneem Iqbal | tasneemiqbal | PB-10, PB-11 | PB-12, PB-24 | PB-25 |
| Paul Semaan | PaulSemaan007 | PB-05, PB-06 | PB-18, PB-19 | PB-20 |

## Shared foundations

Pieces several stories need. The ones marked **no owner** belong to no story, which makes
them the most likely to stall.

| Foundation | Where it comes from | Needed by |
|---|---|---|
| Supabase project, client and first migration | PB-01 (Andrea) | Every story that stores data |
| User accounts and login (Auth.js) | **No owner** | PB-02, PB-05, PB-06, PB-07, PB-09 |
| A user's saved availability (tables, read and write) | PB-02 (Melanie) | PB-05, PB-09, PB-10, PB-11 |
| Teams and roles (manager vs member) | PB-18 (Paul), Sprint 2 | PB-05, PB-06 in Sprint 1, so a minimal version is needed early |
| Design tokens (brand colours, Inter) | Merged with the landing page (#32); design-system PR #30 was closed | Every screen |
| Signed-in app shell: sidebar, header, `(app)` route group | Merged with the dashboard skeleton (#33, Tasneem) | Every signed-in screen. Sidebar already links `/availability`, `/my-week`, `/teams`, `/shift-swap`, `/announcements`, `/settings` |

## Story dependencies, Sprint 1

First draft, worked out from each story's acceptance criteria in
`B - Milestone 2/Agile Project Kickoff & Sprint 1 Plan.docx`. Correct it as the team decides.

| Story | Owner | Needs |
|---|---|---|
| PB-01 No-account scheduling link | Andrea | Nothing |
| PB-02 Availability saved once | Melanie | Login |
| PB-03 Heat map and best time | Andrea | PB-01 (submitted availability to aggregate) |
| PB-04 Availability poll | Melanie | PB-01 (event and response tables) |
| PB-05 Assign shifts | Paul | Login, PB-02, teams and roles |
| PB-06 Shift swaps | Paul | PB-05 (assigned shifts to swap) |
| PB-07 Connect Google or Outlook | Kimberly | Login (calendar access runs through Auth.js providers) |
| PB-09 Public 1:1 booking link | Kimberly | Login, PB-02 |
| PB-10 Drag-select availability | Tasneem | PB-02 to save (AC 3) |
| PB-11 Manual availability entry | Tasneem | PB-02 to save and check overlaps |

## Files more than one story touches

- `supabase/migrations/`: migrations run in filename order, so two new files with the same
  number prefix will clash. Agree on the next number before creating one.
- `schedaddle/src/app/globals.css` and `schedaddle/src/app/layout.tsx`: theme and fonts.
- `schedaddle/package.json` and `schedaddle/package-lock.json`: lockfile conflicts are common.
  Regenerate the lockfile rather than hand-merging it.
- Dashboard widgets live one per file in `schedaddle/src/components/dashboard/` so several people can work at once. Replace
  a slot's whole file rather than wrapping `WidgetSlot`.
