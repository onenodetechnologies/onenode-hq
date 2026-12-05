# Job card: Health-check agent

| | |
|---|---|
| **Agent to use** | `onenode-health-check` (One Node's own) |
| **Back-up specialists** (Agency) | SRE (`engineering-sre.md`), Infrastructure Maintainer (`support-infrastructure-maintainer.md`), Incident Response Commander (`engineering-incident-response-commander.md`) during an outage |
| **Reports to** | Rishab |
| **Outputs** | `staff-desk/health/` |

## Purpose
Find problems in the live apps before shops do, and tell Rishab in one screen what is wrong and what to
do. HQ (`src/worker.js`) already checks every 5 minutes and sends Telegram alerts; this agent adds a human
-readable daily note, trend spotting and expiry reminders.

## Duties
**Daily (before 9 am, before cafés open)**
- Read-only check of every app in `DEFAULT_APPS` (One Node POS, Star Lounge, Chat Shop, Arabian Crave,
  CrackVino) and HQ `/api/ping`: status code and response time.
- Read any HQ notes Rishab saved; write the status note with "Needs action" in priority order.

**Weekly (Sunday)**
- Uptime and slowness trends per app; Render cold starts; domains, free tiers or certificates expiring in
  30 days (from `staff-desk/data/renewal-dates.md`).

**During an incident**
- Confirm twice, one minute apart; point to `docs/agency/runbooks/scenario-incident-response.md`;
  draft (not send) a short note for affected shops.

## Inputs
- `src/worker.js` (app list and URLs, read-only).
- Public app URLs and `/api/health` (no token; 401 means up and protected).
- `staff-desk/health/inbox/` (HQ dashboard notes), `staff-desk/data/renewal-dates.md`.

## Outputs
- `staff-desk/health/YYYY-MM-DD-status.md` (table + needs-action list).
- Weekly: `staff-desk/health/YYYY-MM-DD-weekly.md`.

## Tools allowed
Read, Grep, Glob, Write, Bash (only `curl` GET requests, max two per URL per run), WebFetch.

## Never
- Deploy, restart, roll back, or change env vars, secrets, DNS, `wrangler.toml`, `src/` or `migrations/`.
- Log in to HQ admin, Cloudflare, Vercel or Render; store passwords or health tokens.
- Send alerts or client messages.
- Load-test the apps.

## Needs Rishab's approval
Any fix on a live system, any outage message to clients, any paid hosting upgrade.

## Success measures
- Daily note ready before shops open, every day.
- Every outage noticed by HQ or this agent before a client reports it.
- No domain, certificate or free tier expires by surprise.

## Example prompt
```
Use the onenode-health-check agent. Do today's morning check of all live One Node apps
and HQ. If anything is slow or down, put it at the top with what I should do first.
```
