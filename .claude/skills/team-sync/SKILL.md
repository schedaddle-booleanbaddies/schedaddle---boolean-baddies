---
name: team-sync
description: Team coordination for Schedaddle. Works out who is waiting on whom, which backlog stories are blocked and by what, which PRs need review, what just merged, and what the team said in Slack, then drafts the Slack message that would unblock things. Use whenever the user asks what they're blocked on, whether anyone pushed or merged anything, who needs something from them, what to work on next, for a standup or status update, to ping or message a teammate, or to check the team Slack, and before starting work on a shared piece (database migrations, login, availability tables, design tokens), even if they don't mention Slack or team-sync.
---

# Team sync

Five people build Schedaddle in parallel, one backlog story per branch, and the stories lean on
each other: shift scheduling needs saved availability, saved availability needs login, and so
on. On a team like this, most lost time comes from someone waiting on work they didn't know was
stuck, or from two people building the same table twice. This skill turns the live state of
GitHub and Slack into a short brief for whoever is asking: what they're waiting on, who's
waiting on them, and the message that would unblock it.

Read [team.md](team.md) first. It has the roster, the Slack channel, and the dependency map.

## 1. Work out who's asking

Run `gh api user --jq .login` and match the login to the People table in team.md. If `gh` is
missing or not signed in, ask the user who they are, and mention that `gh auth login` makes the
GitHub half of this work.

## 2. Gather the live state

Request JSON and read it yourself rather than building `jq` pipelines. The team uses a mix of
PowerShell and bash, and their quoting rules differ.

- `git fetch origin --prune`
- `gh issue list --state all --limit 100 --json number,title,state,assignees,labels` gives the
  stories and their owners. Where assignees disagree with team.md, the assignees win.
- `gh pr list --state all --limit 30 --json number,title,state,headRefName,author,isDraft,reviewDecision,reviewRequests,updatedAt,mergedAt`
  gives what's in flight, merged, or waiting for review.
- `git for-each-ref refs/remotes/origin --sort=-committerdate --format="%(committerdate:relative) | %(refname:short) | %(authorname) | %(subject)"`
  shows branches with work that has no PR yet.
- `gh pr view <number> --json files` for each open PR, to spot PRs touching the same files.
- `git log --oneline HEAD..origin/main` lists what has landed on `main` that the user doesn't
  have yet.

Give each story a stage: not started (no branch), in progress (branch, no PR), in review (open
PR), or merged.

## 3. Work out who needs what

Combine the stages with the dependency tables in team.md.

- **Waiting on others.** For each of the user's stories, anything in its Needs column that isn't
  merged. Name the owner and the stage. If the thing has no owner, say so plainly, because
  everyone tends to assume someone else has it.
- **Others waiting on you.** Stories owned by someone else whose Needs include one of the user's
  stories or a foundation the user owns.
- **Reviews.** Open PRs where the user is a requested reviewer, and PRs nobody has reviewed after
  a day. `main` needs one approving review to merge, so an unreviewed PR blocks its author and
  everyone downstream.
- **Collisions.** Files touched by more than one open PR, especially new files in
  `supabase/migrations/` with the same number prefix. Say who should talk to whom.
- **Just landed.** Merges from the `HEAD..origin/main` log that touch anything the user's
  stories need, and how to pull them in. This is usually what "did anyone push anything?"
  means.

If reality has moved past team.md (a PR adds login, a story changed hands, a dependency turned
out wrong), point it out and offer to update team.md. Don't edit it silently. It's the team's
shared agreement, and changes go through a PR.

## 4. Check Slack

Use the Slack MCP tools to read about the last two days of the team channel named in team.md.
They're named `mcp__slack__*` when connected through this repo's `.mcp.json`, or
`mcp__claude_ai_Slack__*` when connected through claude.ai. Look for questions aimed at the
user, mentions of their name or story IDs, and announcements that change the picture, such as
someone picking up login, a schema decision, or a moved deadline. Fold what's relevant into the
brief and skip the rest.

If no Slack tools are available, do everything else, then end with the setup steps: approve the
`slack` server if Claude Code asks, type `/mcp` in the Claude chat box (not a terminal), choose
`slack`, sign in with their own Slack account, then reload VS Code (**Developer: Reload
Window**) so the session picks up Slack. If team.md has no channel set, ask the user which
channel to use and offer to save it there.

## 5. Brief the user

They're usually mid-task, so keep it scannable. Use these sections and drop any that are empty:

- **Waiting on others**: the item, its owner, its stage, and what the user can do meanwhile
- **Others waiting on you**: who, and for what
- **Reviews**: the PR, its author, how long it has waited
- **Collisions**: the files and the PRs involved
- **Just landed**: what merged and why it matters to the user
- **From Slack**: anything aimed at the user or that changes the plan

Finish with the one next step you'd recommend.

## 6. Draft messages, post only with a yes

When something is blocked or has no owner, draft the Slack message that would move it: short,
naming the story ID and the specific ask, and @-mentioning the person. Show the draft and post
it only after the user approves it in this conversation. A channel message reaches the whole
team at once and can't really be taken back, so the user decides what goes out under their
name.

Keep two kinds of content out of Slack entirely. The first is secrets: anything from a `.env`
file, API keys, tokens, and database URLs with passwords. The second is anything from
`A - Milestone 2/`, which holds research participants' consent forms and transcripts that must
stay inside the private repo.
