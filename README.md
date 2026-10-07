# Schedaddle

**Scheduling that works for teams who work shifts.**

Schedaddle lets a group find a time without anyone creating an account, and lets a team build
a roster from the availability people actually submitted. It combines group polling, shift
scheduling and swaps, public booking links, and calendar sync in one place.

| | |
|---|---|
| **Course** | CECS 491B — Senior Project II, Section 03 |
| **Team** | Boolean Baddies |
| **Project board** | [Schedaddle Kanban](https://github.com/orgs/schedaddle-booleanbaddies/projects/1) |
| **Design file** | [Schedaddle — Web App Design (Figma)](https://www.figma.com/design/fGiV23UznJOeMfHrsKR7J2/Schedaddle---Web-App-Design) |

---

## Team

| Engineer | GitHub | Sprint 1 stories |
|---|---|---|
| Andrea Vidican | [@andrea-vid](https://github.com/andrea-vid) | PB-01, PB-03 |
| Melanie Cativo | [@tamara73](https://github.com/tamara73) | PB-02, PB-04 |
| Kimberly Martinez | [@3ik54](https://github.com/3ik54) | PB-07, PB-09 |
| Tasneem Iqbal | [@tasneemiqbal](https://github.com/tasneemiqbal) | PB-10, PB-11 |
| Paul Semaan | [@PaulSemaan007](https://github.com/PaulSemaan007) | PB-05, PB-06 |

---

## The problem

Scheduling a group today means one of two bad options. Either everyone installs another app
and makes another account, or coordination happens in a group chat where availability is
retyped, shift swaps are settled by screenshot, and the agreed time never reaches anyone's
calendar.

Schedaddle removes the account requirement for participants, stores availability once so it is
never entered twice, and keeps the shift-change record in the system rather than in a text
thread.

---

## Tech stack

| Concern | Decision |
|---|---|
| Application framework | Next.js (App Router) with TypeScript — frontend and backend in one deployable |
| Database and file storage | Supabase free tier (PostgreSQL + Storage) |
| Identity and OAuth | Auth.js (NextAuth v5) |
| Calendar access | Google Calendar API and Microsoft Graph, via Auth.js providers |
| Transactional email | Resend free tier or Send Blue |
| SMS | None |
| UI | Tailwind CSS with shadcn/ui (Radix primitives) |
| Dates and time zones | Luxon; all instants stored as `timestamptz` in UTC |
| Testing | Vitest for units, Playwright for end-to-end |
| Hosting | Vercel Hobby, owned by one team account |
| Source control | GitHub organization `schedaddle-booleanbaddies`, protection pending GitHub Education |

---

## Sprint roadmap

| Sprint | Dates | Review | Goal | Points |
|---|---|---|---|---|
| Sprint 1 | Oct 5 – Oct 21 | Oct 21 | Foundation plus core availability and scheduling | 52 |
| Sprint 2 | Oct 22 – Nov 9 | Nov 9 | Enhance the scheduling experience with more customization | 37 |
| Sprint 3 | Nov 10 – Dec 2 | Dec 2 | Improve scheduling flexibility | 13 |

The full 25-story product backlog lives on the
[project board](https://github.com/orgs/schedaddle-booleanbaddies/projects/1). Every story is
tracked as a GitHub issue labelled with its epic, priority and story points.

---

## Repository structure

Folders prefixed `A -` hold CECS 491A deliverables; `B -` holds CECS 491B.

```
A - Milestone 1/   Proposal document and presentation
A - Milestone 2/   User research — 18 participant consent forms, transcripts,
                   interview notes, interview progress tracker, report
A - Milestone 3/   Report and slides
A - Milestone 4/   Digital information architecture, Figma diagram,
                   paper wireframes, report and presentation
B - Milestone 1/   Features log, broadened design rationale report, competitor
                   audit (Cal.com / Calendly), and 50 Figma screen exports
B - Milestone 2/   Agile project kickoff and Sprint 1 plan, team calendar

schedaddle/        The application — Next.js, TypeScript, Tailwind
supabase/          Database migrations
```

The application lives in `schedaddle/`. See
[`schedaddle/README.md`](schedaddle/README.md) for how to run it.

> **Note on `A - Milestone 2/`** — this folder contains signed consent forms and interview
> transcripts from 18 research participants. The repository must stay private.

---

## Development workflow

**Board columns**

| Column | Meaning |
|---|---|
| Product Backlog | Written, not scheduled into a sprint |
| Sprint Backlog | Committed to the current sprint, not started |
| In Progress | Being worked on right now |
| In Review / PR | Pull request open, awaiting review |
| Done | Merged, closed and accepted |

**Branches**

Branch off `main`, one branch per issue, named after the backlog ID:

```
PB-10-drag-select-availability
PB-06-shift-swap-approvals
```

**Commits**

Start the subject line with the backlog ID so history stays traceable:

```
PB-10: store dragged range as time ranges, not cells
```

**Pull requests**

`main` is protected — every change arrives through a reviewed pull request. Include
`Closes #<issue>` in the PR description so the issue closes and the card moves to Done on merge.
One approving review is required before merge.

**Team coordination with Claude**

The repo ships a `team-sync` skill for Claude Code. Ask Claude things like "what am I blocked
on?" or "did anyone merge anything?", or run `/team-sync`. It reads GitHub and the team Slack
channel and tells you who is waiting on whom. Story owners and dependencies live in
`.claude/skills/team-sync/team.md`; update that file by PR when the plan changes.

One-time setup, about five minutes:

1. Merge `main` into the branch you're working on. The skill only exists on branches that have it.
2. Install the GitHub CLI (`winget install GitHub.cli`) and run `gh auth login`.
3. Open the repo in Claude Code and approve the `slack` server when it asks.
4. Type `/mcp` in the Claude chat box (not the terminal), choose `slack`, and sign in with your
   own Slack account.
5. Reload VS Code (**Developer: Reload Window**) so the session picks up Slack.

Messages go out under your own Slack name, and Claude shows you each one and waits for your
yes before posting. Claude only acts when you ask; it doesn't watch Slack or reply by itself.

---

## Definition of done

A story is done when all of the following hold:

- [ ] Acceptance criteria met and verified against the story's Gherkin checklist
- [ ] Merged to `main` through a reviewed pull request
- [ ] No regression in existing scheduling flows
- [ ] Text and interface contrast meet WCAG AA

---

## Accessibility

Accessibility is a constraint on every story, not a story of its own. Two rules apply
throughout:

- **Contrast.** Every text pairing clears WCAG AA. The two most common pairings clear AAA, at
  16.78:1 and 8.46:1.
- **Colour is never the only signal.** The availability heat map uses a single-hue density ramp
  rather than a red-to-green scale, so it stays readable for colourblind users.

Availability can be entered by dragging or by typing. The typed path is an equal route, not a
fallback, so the grid is never the only way to submit times.
