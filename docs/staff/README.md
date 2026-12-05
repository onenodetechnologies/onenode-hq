# One Node AI staff: how it works

One Node's staff is two people and a team of Claude Code agents. The agents prepare work; Rishab and
Atreya approve and act. This page explains who does what, how to call an agent, the approval rule, where
work is saved, and the weekly review.

## Org chart

```
                     Rishab Thaneswar
                     Founder & CEO (final say)
                              |
                     Atreya - Co-Founder
                              |
   +---------+---------+------+------+---------+---------+---------+
   |         |         |             |         |         |         |
Support  Renewals  Finance     Health-check  Sales    Content  Engineering  Legal drafts
                                             research          (+ reviewer)
```

| # | Role | Agent (One Node's own) | Job card |
|---|---|---|---|
| 1 | Support | `onenode-support` | [01-support.md](job-cards/01-support.md) |
| 2 | Renewal & billing | `onenode-renewals` | [02-renewals-billing.md](job-cards/02-renewals-billing.md) |
| 3 | Finance | `onenode-finance` | [03-finance.md](job-cards/03-finance.md) |
| 4 | Health-check | `onenode-health-check` | [04-health-check.md](job-cards/04-health-check.md) |
| 5 | Sales research | `onenode-sales-research` | [05-sales-research.md](job-cards/05-sales-research.md) |
| 6 | Content | `onenode-content` | [06-content.md](job-cards/06-content.md) |
| 7 | Engineering (+ reviewer) | `onenode-engineer`, reviewed by Code Reviewer and Reality Checker | [07-engineering.md](job-cards/07-engineering.md) |
| 8 | Legal drafts | `onenode-legal-drafts` | [08-legal-drafts.md](job-cards/08-legal-drafts.md) |

The eight `onenode-*` agents live in `.claude/agents/onenode/`. They are written for One Node (INR,
UPI/cash, WhatsApp/Telegram, our live apps). Behind them are 221 specialists from The Agency in
`.claude/agents/` (roster: `STAFF.md`) that any job card can call for deeper help.

## How to call an agent (Claude Code CLI)

1. Open a terminal in this repo and start Claude Code:
   ```
   cd onenode-hq
   claude
   ```
2. Name the agent and the job in plain words:
   ```
   Use the onenode-health-check agent to do today's morning check.
   Use the onenode-support agent to triage this complaint: <paste>
   ```
3. Type `/agents` to see every agent Claude Code has loaded. Claude Code reads `.claude/agents/` and its
   subfolders, so `onenode/` is picked up. If an older Claude Code does not show the `onenode-*` agents,
   update Claude Code, or copy the eight files directly into `.claude/agents/`.
4. Agency agents are registered by the `name:` inside their file, which is the "Role" column in
   `STAFF.md` (for example "Reality Checker" for `testing-reality-checker.md`). Use that name:
   "Use the Reality Checker agent to review this branch."
5. Each job card ends with a ready-to-paste example prompt.

For work in an app repo (Star Lounge, Chat Shop, etc.), open Claude Code in that repo and point to the
agent file here, or copy `.claude/agents/onenode/` into that repo's `.claude/agents/`.

## The approval rule

Agents **prepare**. Humans **approve** anything that touches:

| Touches | Examples | Who approves |
|---|---|---|
| Money | invoices, reminders, refunds, discounts, prices, any spend | Rishab |
| Customer data or messages | any WhatsApp/Telegram/email/Instagram message, client data leaving the desk | Rishab |
| Legal promises | agreements, terms, privacy notices, anything signed | Rishab, then a lawyer |
| Live systems | merge, deploy, env/secrets, DNS, live database, licence keys | Rishab |

No agent sends, posts, pays, signs or deploys. No agent adds a signature; documents get a blank space
for Rishab to sign. If an agent is unsure, it writes the question down and stops.

## Where outputs go

Everything an agent produces goes into `staff-desk/`, one folder per role:

```
staff-desk/
  data/          shared inputs Rishab maintains: clients.csv, ledger.csv, price-list.md,
                 company.md, renewal-dates.md
  support/  renewals/  finance/  health/  sales/  content/  engineering/  legal/
```

- File names: `YYYY-MM-DD-<topic>.md` (monthly finance: `YYYY-MM-finance-summary.md`).
- Each role may have an `inbox/` subfolder for things Rishab drops in (screenshots, statements).
- `staff-desk/` is **git-ignored** (only its README is committed) because it holds client names,
  phone numbers and money. Back it up privately. Approved, non-sensitive results (a finished
  brochure, a published policy) can be moved into the repo or the right app repo by Rishab.
- Column format for the clients register: [`clients.example.csv`](clients.example.csv).
- Code changes go on a branch in the app's repo, never straight to `main`.

## Weekly review (Sunday, 30 minutes)

Rishab (with Atreya when possible) can run it like this:

```
Use the Chief of Staff agent to prepare this week's staff review from staff-desk/:
one line per role on what was done, what is waiting for my approval, problems, and
next week's single priority.
```

Checklist:
1. Approvals waiting: clear or reject each one (oldest first).
2. Health: any downtime this week? Any expiry in the next 30 days?
3. Money: due and overdue in INR; anything unusual in costs.
4. Support: repeat problems that need an engineering fix.
5. Sales and content: demos booked, posts that worked.
6. Staff tuning: if an agent made the same mistake twice, fix its file in `.claude/agents/onenode/`
   and add a line to the change log in [licence.md](licence.md).
7. Pick next week's single priority.

## Licence

The Agency agents are MIT-licensed; the `onenode-*` agents are One Node's own work. See
[licence.md](licence.md) and `NOTICE.md`.
