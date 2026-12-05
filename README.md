# One Node HQ

Watches every One Node app: up/down every 5 minutes, uptime % (24 h / 7 d / 30 d), response time,
incidents, hourly metrics, Telegram alerts after 2 failed checks in a row. Separate Worker and
database: if HQ is down, every app keeps working.

Watched apps (in `src/worker.js`, DEFAULT_APPS): One Node POS, Star Lounge, Chat Shop, Arabian Crave, CrackVino.

## Money and keys (One Node's own books, `src/money.js`, migration `0002_money.sql`)
Tabs in /admin next to Monitoring, all behind the same sign-in:
- **Money**: this month's income, spending, profit, MRR (yearly plans ÷ 12), collected vs expected renewals, cash runway
  (enter "cash in bank"), monthly budget with over-budget warning, last 12 months, CSV export of income and spending for the CA.
- **Spending**: one-off and monthly/yearly bills (hosting, domain, SIM, API, salary, marketing). Red = overdue, amber = due in 7 days.
  "Mark paid" logs the payment and moves the next due date forward. Pause instead of delete.
- **Income**: payments from shops (amount before GST, GST, invoice no, mode, subscription period). Filter by month, edit, delete.
- **Keys & integrations**: a register of WHERE each key lives (e.g. "Cloudflare secret TELEGRAM_BOT_TOKEN on onenode-hq"),
  owner, cost and renewal date. Never the key itself: values that look like real keys are refused.

Once a day from 9 am IST the cron sends ONE Telegram message with bills and renewals overdue, due today, tomorrow and in 7 days
(only if something is due and the Telegram secrets are set). Amounts are rupees with 2 decimals; the database keeps whole paise.

## Put it live (one time)
1. Make the database: Cloudflare -> Storage & Databases -> D1 -> Create -> name `onenode_hq`.
   Copy its Database ID into `wrangler.toml` (`database_id = ...`) and push.
2. Cloudflare -> Workers & Pages -> Create -> Import a repository -> `drtdtsdrt-ui/onenode-hq`.
   Name: `onenode-hq`. Deploy command:
   `npx wrangler d1 migrations apply onenode_hq --remote && npx wrangler deploy`
3. onenode-hq -> Settings -> Variables and Secrets, add as **Secret**:
   - `ADMIN_PASSWORD` (your HQ sign-in)
   - optional now, needed for numbers: `HEALTH_TOKEN_POS`, `HEALTH_TOKEN_STAR`, `HEALTH_TOKEN_CHATSHOP`,
     `HEALTH_TOKEN_ARABIAN`, `HEALTH_TOKEN_CRACKVINO`
   - for alerts: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`
4. Open https://onenode-hq.onenode-technologies-admin.workers.dev/admin and sign in.

Until each app gets its token-protected `/api/health`, HQ shows up/down and response time only.

## Test locally
```
npm install
npx wrangler d1 migrations apply onenode_hq --local
cp tests/dev.vars.example .dev.vars
npx wrangler dev --local --test-scheduled --port 8788
python3 tests/monitor.py
python3 tests/money.py
```
Another port: `HQ_URL=http://127.0.0.1:8790 python3 tests/money.py` (monitor.py also needs 8791 and 8792 free for its fake apps).

## AI staff
221 AI staff (engineering, product, design, marketing, sales, finance, support, testing, security and more) live in
`.claude/agents/`, from [The Agency](https://github.com/msitarzewski/agency-agents). Open this repo in Claude Code to use them.
Roster: `STAFF.md`. How they work: `CLAUDE.md`. Playbooks: `docs/agency/`.

## AI tools (Windows)
`tools/install-ai-tools.ps1` installs FreeLLMAPI, claude-mem, Agent Reach and the official Anthropic plugin marketplace:
`powershell -ExecutionPolicy Bypass -File .\tools\install-ai-tools.ps1`
FreeLLMAPI is for experiments only, never inside client apps.
