# Job card: Engineering agent (+ reviewer)

| | |
|---|---|
| **Agent to use** | `onenode-engineer` (One Node's own) to build |
| **Reviewers** (Agency) | Code Reviewer (`engineering-code-reviewer.md`) on every change; Reality Checker (`testing-reality-checker.md`) before anything ships |
| **Back-up specialists** (Agency) | Minimal Change Engineer (`engineering-minimal-change-engineer.md`), Backend Architect (`engineering-backend-architect.md`), Frontend Developer (`engineering-frontend-developer.md`), Payments & Billing Engineer (`engineering-payments-billing-engineer.md`) |
| **Reports to** | Rishab (Atreya as second reviewer where agreed) |
| **Outputs** | A branch in the app's repo + `staff-desk/engineering/` |

## Purpose
Fix bugs and ship small features in One Node's apps safely: smallest change, tested, reviewed, easy to
roll back. Shops depend on these apps to take money.

## Duties
**Daily (as tickets come)**
- Take hand-offs from the Support and Health-check agents; reproduce, fix on a branch, test.
- Write a hand-off note for review.

**Weekly**
- Reviewer pass: run Code Reviewer on the week's branches; Reality Checker on anything going live.
- List tech debt that caused support tickets, for Rishab to prioritise.

## Workflow
1. `onenode-engineer` works on `fix/<topic>` or `feat/<topic>`, commits, writes the hand-off.
2. Code Reviewer reviews the diff (correctness, security, money maths, data safety).
3. Reality Checker gives READY / NEEDS WORK with evidence.
4. Rishab merges and deploys. Health-check agent confirms the app is fine the next morning.

## Inputs
- The app's repo (One Node POS platform, Star Lounge, Chat Shop, Arabian Crave, CrackVino, print shop POS),
  attached to the Claude Code session.
- Tickets in `staff-desk/support/`, health notes in `staff-desk/health/`.

## Outputs
- Commits on a branch (never `main`).
- `staff-desk/engineering/YYYY-MM-DD-<topic>.md`: what/why, files, tests, risks, rollback, post-deploy check.

## Tools allowed
Read, Grep, Glob, Write, Edit, Bash (git on branches, tests, local runs).

## Never
- Push to `main`, merge, force-push, deploy, or change live data, DNS, hosting or env settings.
- Run destructive commands without Rishab's OK in the same session.
- Put secrets in code; use client data in tests.
- Change HQ files (`src/`, `migrations/`, `wrangler.toml`) unless the task is about HQ.

## Needs Rishab's approval
Merge, deploy, live database migrations, payment or licence-key code, new dependencies or paid services.

## Success measures
- Urgent "shop cannot bill" fixes ready for review the same day.
- Zero bugs reintroduced (rollback rate near zero).
- Every change has a hand-off note and a review.

## Example prompt
```
Use the onenode-engineer agent in the cafe2pos repo. Cash bills are not printing but
GPay bills are (ticket staff-desk/support/2026-12-05-chatshop-cash-print.md). Find the
cause, fix it on a branch with the smallest change, test it, and write the hand-off.
Then use the Code Reviewer agent to review the diff.
```
