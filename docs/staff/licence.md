# Licence notes for One Node's AI staff

Plain-language notes, not legal advice. A lawyer can confirm them before One Node relies on them (for
example before selling or giving these agent files to clients).

## What we use

| Files | Source | Licence | Owner |
|---|---|---|---|
| `.claude/agents/*.md` (221 files, roster in `STAFF.md`) | The Agency, github.com/msitarzewski/agency-agents, commit `8ae6164` | MIT (`.claude/agents/LICENSE-agency-agents`) | Copyright (c) 2025 AgentLand Contributors |
| `.claude/agents/onenode/onenode-*.md` (8 files) | Written for One Node | One Node's own (all rights reserved) | Copyright (c) 2026 OneNode Technologies |

## What the MIT licence lets us do

As we understand it, MIT lets anyone use, copy, change, merge, publish, share, sublicense and sell the
software, including for commercial work, as long as one condition is met:

> The above copyright notice and this permission notice shall be included in all copies or substantial
> portions of the Software.

The software comes "as is", with no warranty from its authors.

## What that means for One Node

1. **Keep the notice.** `.claude/agents/LICENSE-agency-agents` stays in the folder. If we copy Agency
   agents into another repo (an app repo, a client's machine, a product), the licence file goes with them.
2. **Changing them is allowed.** We may edit Agency files. Edited files are still based on their work,
   so their copyright notice and licence still apply to those files. Record every change below.
3. **Our own agents are ours.** The `onenode-*` agents were written in our own words for One Node's
   business; they are not copies of Agency files, so they are One Node's work. Using Agency agents
   alongside them, or using the idea of "an agent with a role card", does not make our files theirs.
   If we ever paste a substantial part of an Agency file into an `onenode-*` file, that part stays MIT
   and the notice must be kept for it.
4. **No endorsement.** Do not say The Agency or its authors endorse One Node.
5. **Updating.** Re-running The Agency's `scripts/install.sh --tool claude-code --path .claude/agents`
   refreshes their files. Check afterwards that `.claude/agents/onenode/` and the licence file are still
   there (`git status`), and record the new commit hash here and in `NOTICE.md`.

Founder's note #10 ("change the code of agents and get licence from it") is met by writing One Node's
own agents rather than relabelling theirs, while keeping MIT notices on everything that came from
The Agency. MIT does not require asking anyone for permission.

## Change log

| Date | What changed | Files | Agency file modified? | By |
|---|---|---|---|---|
| (earlier) | Installed The Agency agents for Claude Code; added roster and rules | `.claude/agents/*.md`, `STAFF.md`, `CLAUDE.md` | No (installed as published) | One Node |
| 2026-12-05 | Added 8 One Node core staff agents, written for One Node | `.claude/agents/onenode/onenode-*.md` | No (new files) | One Node (drafted with Claude) |
| 2026-12-05 | Added staff guide, job cards, licence notes, `NOTICE.md`; "One Node core staff" sections in `STAFF.md` and `CLAUDE.md`; git-ignored `staff-desk/` | `docs/staff/`, `NOTICE.md`, `STAFF.md`, `CLAUDE.md`, `.gitignore`, `staff-desk/README.md` | No | One Node (drafted with Claude) |

Add a row every time an agent file (ours or theirs) is changed.
