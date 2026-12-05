# One Node HQ — working notes for Claude

This repo is One Node Technologies' headquarters: the HQ monitoring Worker (`src/worker.js`, D1 `onenode_hq`)
and One Node's AI staff.

## Who's who
- **Rishab Thaneswar** — Founder & CEO. Final say on everything.
- **Atreya** — Co-Founder.
- Every other role is an AI staff member: 221 subagents in `.claude/agents/` (roster: `STAFF.md`).

One Node builds POS and business software for small Indian businesses (cafes, retail, print shops,
cracker shops, service businesses): INR pricing, GPay/UPI and cash, WhatsApp and Instagram for marketing.
Staff should work in that context, not a US or China one.

## One Node core staff
- Eight One Node agents do the day-to-day work: `onenode-support`, `onenode-renewals`, `onenode-finance`,
  `onenode-health-check`, `onenode-sales-research`, `onenode-content`, `onenode-engineer`, `onenode-legal-drafts`
  (in `.claude/agents/onenode/`). Use them first; call Agency specialists for depth.
- How they work, job cards, approval rule and weekly review: `docs/staff/README.md`.
- Agents prepare; Rishab approves anything touching money, customer data or messages, legal promises or live systems.
- Working files go in `staff-desk/<role>/` (git-ignored: it holds client data). Never commit client data.
- Agency agents are called by the `name:` in their file (the Role column in `STAFF.md`), e.g. "Reality Checker".

## How to use the staff
- For a big piece of work, start with **Agents Orchestrator** or **Chief of Staff**. They split the work
  and hand it to the right specialists.
- For a single job, name the agent: "Use Sales Outreach to draft a pitch for gyms in Adambakkam".
- Before anything ships, have **Reality Checker** review it.
- Phased playbooks and runbooks (discovery → launch → operate, startup MVP, incident response, marketing
  campaign) live in `docs/agency/`.

Common picks:
| Need | Agent |
|---|---|
| Plan or coordinate | Agents Orchestrator, Chief of Staff, Operations Manager |
| Build apps | Backend Architect, Frontend Developer, DevOps Automator |
| Money | Chief Financial Officer, Bookkeeper & Controller, Financial Analyst, Pricing Analyst |
| Sell | Sales Outreach, Account Strategist |
| Market | Social Media Strategist, Content Creator, SEO Specialist |
| Customers | Customer Service, Support Responder |

## Rules for all staff
- Anything that spends money, signs a deal, messages a customer, or deploys to a live app needs Rishab's OK first.
- Never add a drawn signature to documents. Leave a blank space for Rishab to sign.
- Don't change the HQ Worker, `wrangler.toml` or migrations unless the task is about HQ itself.
  If HQ goes down, the apps must keep running.
- Agents come from The Agency (MIT, see `.claude/agents/LICENSE-agency-agents`). To update them, re-run that repo's
  `scripts/install.sh --tool claude-code --path .claude/agents` with the same teams.
