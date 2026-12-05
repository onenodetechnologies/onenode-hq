/*
 * One Node HQ - health and uptime of every One Node app (Cloudflare Worker + D1 "onenode_hq").
 *
 * HQ only ever CALLS the apps. No app calls or waits on HQ, so if HQ is down every app keeps working.
 *
 *   every 5 min   uptime check of every app (status code + response time)
 *   on the hour   also a metrics snapshot (what each app's /api/health returns)
 *   00:05 IST     checks older than 90 days are rolled into daily figures and deleted
 *   09:00 IST     one Telegram digest a day: bills and key renewals due in 7 days / tomorrow / overdue
 *   /admin        super admin / admin dashboard (monitoring, money, spending, income, keys register)
 *
 * One Node's own money (spending, income) and the keys & integrations register live in src/money.js.
 *
 * Secrets (Cloudflare -> onenode-hq -> Settings -> Variables and Secrets), never in code:
 *   ADMIN_PASSWORD            super admin sign-in
 *   HEALTH_TOKEN_<APP>        bearer token for each app's /api/health (POS, STAR, CHATSHOP, ARABIAN, CRACKVINO)
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID   down / back-up alerts (optional)
 */

import { isMoneyPath, moneyApi, cronDigest } from "./money.js";

// Apps HQ watches. APPS_JSON (a plain variable) can replace this list without a code change.
const DEFAULT_APPS = [
  { id: "pos", name: "One Node POS", url: "https://onenode.onenode-technologies-admin.workers.dev", token: "HEALTH_TOKEN_POS", host: "Cloudflare" },
  { id: "star", name: "Star Lounge Cafe", url: "https://star-six-zeta.vercel.app", token: "HEALTH_TOKEN_STAR", host: "Vercel" },
  { id: "chatshop", name: "Chat Shop", url: "https://cafe2pos.vercel.app", token: "HEALTH_TOKEN_CHATSHOP", host: "Vercel" },
  { id: "arabian", name: "Arabian Crave", url: "https://shawarmapos.vercel.app", token: "HEALTH_TOKEN_ARABIAN", host: "Vercel" },
  { id: "crackvino", name: "CrackVino", url: "https://crackvino.onrender.com", token: "HEALTH_TOKEN_CRACKVINO", host: "Render" },
];
const apps = (env) => { try { if (env.APPS_JSON) return JSON.parse(env.APPS_JSON); } catch {} return DEFAULT_APPS; };

const KEEP_DAYS = 90;
const DOWN_AFTER = 2;          // failed checks in a row before an incident opens and an alert goes out
const TIMEOUT_MS = 10000;

// ---------------------------------------------------------------- helpers
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const ok = (b) => json(200, b);
const err = (s, m) => json(s, { error: m });
const nowIso = () => new Date().toISOString();
const isoMinus = (ms) => new Date(Date.now() - ms).toISOString();
const indiaDay = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (t) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const token = () => hex(crypto.getRandomValues(new Uint8Array(24)));
const safeEqual = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
async function body(req) { try { return await req.json(); } catch { return {}; } }

// Only these fields of an app's health answer are kept: numbers and flags, never personal data.
const METRIC_KEYS = ["ok", "version", "commit", "time", "db_ok", "db_ms", "db_bytes", "bills_today", "sales_today", "bills_7d", "sales_7d", "last_bill", "active_shops", "errors", "deployed_at"];
function cleanMetrics(j) {
  const out = {};
  if (j && typeof j === "object") for (const k of METRIC_KEYS) if (k in j && (typeof j[k] !== "object" || j[k] === null)) out[k] = typeof j[k] === "string" ? j[k].slice(0, 60) : j[k];
  return out;
}

// ---------------------------------------------------------------- checks
async function checkApp(env, app) {
  const started = Date.now();
  const headers = { "user-agent": "OneNode-HQ/1" };
  if (env[app.token]) headers.authorization = "Bearer " + env[app.token];
  try {
    const r = await fetch(app.url.replace(/\/$/, "") + "/api/health", { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const ms = Date.now() - started;
    let j = null;
    try { j = await r.json(); } catch {}
    const up = r.ok && (!j || j.ok !== false);
    return { up, status: r.status, ms, metrics: j ? cleanMetrics(j) : null, error: up ? null : (j && j.error ? String(j.error).slice(0, 120) : `HTTP ${r.status}`) };
  } catch (e) {
    return { up: false, status: null, ms: Date.now() - started, metrics: null, error: String(e && e.name === "TimeoutError" ? "No answer in 10 s" : e.message || e).slice(0, 120) };
  }
}

async function telegram(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }) });
    return r.ok;
  } catch { return false; }
}

/** One round: check every app, store results, open/close incidents. */
async function runChecks(env, { withMetrics = false } = {}) {
  const list = apps(env);
  const results = await Promise.all(list.map((a) => checkApp(env, a)));
  const at = nowIso(), stmts = [], alerts = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i], r = results[i];
    stmts.push(env.DB.prepare("INSERT INTO checks (app, at, ok, status, ms, error) VALUES (?,?,?,?,?,?)").bind(a.id, at, r.up ? 1 : 0, r.status, r.ms, r.error));
    if (withMetrics && r.metrics) stmts.push(env.DB.prepare("INSERT INTO metrics (app, at, json) VALUES (?,?,?)").bind(a.id, at, JSON.stringify(r.metrics)));
  }
  await env.DB.batch(stmts);
  for (let i = 0; i < list.length; i++) {
    const a = list[i], r = results[i];
    const open = await env.DB.prepare("SELECT * FROM incidents WHERE app=? AND ended_at IS NULL ORDER BY id DESC LIMIT 1").bind(a.id).first();
    if (r.up && open) {
      await env.DB.prepare("UPDATE incidents SET ended_at=? WHERE id=?").bind(at, open.id).run();
      const mins = Math.round((Date.parse(at) - Date.parse(open.started_at)) / 60000);
      alerts.push(`✅ ${a.name} is back up (was down ${mins} min).`);
    } else if (!r.up && !open) {
      const last = await env.DB.prepare("SELECT ok FROM checks WHERE app=? ORDER BY id DESC LIMIT ?").bind(a.id, DOWN_AFTER).all();
      if (last.results.length >= DOWN_AFTER && last.results.every((x) => !x.ok)) {
        await env.DB.prepare("INSERT INTO incidents (app, started_at, reason) VALUES (?,?,?)").bind(a.id, at, r.error).run();
        alerts.push(`🔴 ${a.name} is DOWN: ${r.error}\n${a.url}`);
      }
    }
  }
  for (const t of alerts) await telegram(env, t);
  return { at, results: list.map((a, i) => ({ app: a.id, up: results[i].up, status: results[i].status, ms: results[i].ms, error: results[i].error })), alerts };
}

/** Checks older than 90 days become one row per app per day, then are deleted. */
async function rollUp(env) {
  const cut = isoMinus(KEEP_DAYS * 86400000);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO daily (app, day, checks, up, avg_ms)
      SELECT app, substr(at,1,10), COUNT(*), SUM(ok), CAST(AVG(ms) AS INTEGER) FROM checks WHERE at < ? GROUP BY app, substr(at,1,10)
      ON CONFLICT(app, day) DO UPDATE SET checks=daily.checks+excluded.checks, up=daily.up+excluded.up, avg_ms=excluded.avg_ms`).bind(cut),
    env.DB.prepare("DELETE FROM checks WHERE at < ?").bind(cut),
    env.DB.prepare("DELETE FROM metrics WHERE at < ?").bind(cut),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(nowIso()),
    env.DB.prepare("DELETE FROM attempts WHERE at < ?").bind(isoMinus(86400000)),
  ]);
}

// ---------------------------------------------------------------- dashboard data
async function uptime(env, app, sinceMs) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n, SUM(ok) AS up, AVG(ms) AS ms FROM checks WHERE app=? AND at>=?").bind(app, isoMinus(sinceMs)).first();
  return r.n ? { pct: Math.round((r.up / r.n) * 10000) / 100, checks: r.n, avg_ms: Math.round(r.ms) } : null;
}
async function overview(env) {
  const out = [];
  for (const a of apps(env)) {
    const last = await env.DB.prepare("SELECT * FROM checks WHERE app=? ORDER BY id DESC LIMIT 1").bind(a.id).first();
    const m = await env.DB.prepare("SELECT at, json FROM metrics WHERE app=? ORDER BY id DESC LIMIT 1").bind(a.id).first();
    const open = await env.DB.prepare("SELECT started_at, reason FROM incidents WHERE app=? AND ended_at IS NULL LIMIT 1").bind(a.id).first();
    out.push({ id: a.id, name: a.name, url: a.url, host: a.host, token_set: !!env[a.token], last, down_since: open ? open.started_at : null, down_reason: open ? open.reason : null,
      metrics: m ? { at: m.at, ...JSON.parse(m.json) } : null,
      uptime: { d1: await uptime(env, a.id, 86400000), d7: await uptime(env, a.id, 7 * 86400000), d30: await uptime(env, a.id, 30 * 86400000) } });
  }
  return out;
}

// ---------------------------------------------------------------- admin API
async function adminApi(path, request, env, ctx) {
  const M = request.method;
  if (path === "/api/admin/login" && M === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || "local";
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE ip=? AND at>?").bind(ip, isoMinus(15 * 60000)).first();
    if (n.n >= 10) return err(429, "Too many tries. Wait 15 minutes.");
    const b = await body(request);
    const want = String(env.ADMIN_PASSWORD || "").trim();
    if (!want) return err(503, "ADMIN_PASSWORD isn't set yet. Add it in Cloudflare → onenode-hq → Settings → Variables and Secrets.");
    if (!safeEqual(await sha256(String(b.password || "").trim()), await sha256(want))) {
      await env.DB.prepare("INSERT INTO attempts (ip, at) VALUES (?,?)").bind(ip, nowIso()).run();
      return err(401, "Wrong password");
    }
    const t = token();
    await env.DB.prepare("INSERT INTO sessions (token, role, name, expires_at) VALUES (?,?,?,?)").bind(t, "super", "Rishab", new Date(Date.now() + 7 * 86400000).toISOString()).run();
    return ok({ token: t, role: "super", name: "Rishab" });
  }
  const h = request.headers.get("authorization") || "";
  const s = h.startsWith("Bearer ") ? await env.DB.prepare("SELECT * FROM sessions WHERE token=? AND expires_at>?").bind(h.slice(7), nowIso()).first() : null;
  if (!s) return err(401, "Sign in again");
  const url = new URL(request.url);
  if (path === "/api/admin/me" && M === "GET") return ok({ name: s.name, role: s.role, telegram: !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) });
  if (path === "/api/admin/apps" && M === "GET") return ok({ apps: await overview(env), now: nowIso() });
  if (path === "/api/admin/incidents" && M === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM incidents ORDER BY id DESC LIMIT 100").all();
    return ok({ incidents: results });
  }
  if (path === "/api/admin/history" && M === "GET") {
    const app = String(url.searchParams.get("app") || "");
    const days = Math.min(30, Math.max(1, Number(url.searchParams.get("days")) || 1));
    // hourly buckets: uptime % and average response time
    const { results } = await env.DB.prepare(`SELECT substr(at,1,13) AS hour, COUNT(*) AS n, SUM(ok) AS up, CAST(AVG(ms) AS INTEGER) AS ms
      FROM checks WHERE app=? AND at>=? GROUP BY hour ORDER BY hour`).bind(app, isoMinus(days * 86400000)).all();
    const m = await env.DB.prepare("SELECT at, json FROM metrics WHERE app=? AND at>=? ORDER BY id").bind(app, isoMinus(days * 86400000)).all();
    return ok({ app, hours: results, metrics: m.results.map((r) => ({ at: r.at, ...JSON.parse(r.json) })) });
  }
  if (path === "/api/admin/check-now" && M === "POST") return ok(await runChecks(env, { withMetrics: true }));
  if (path === "/api/admin/test-alert" && M === "POST") {
    if (s.role !== "super") return err(403, "Only the super admin can do this");
    return ok({ sent: await telegram(env, "🔔 Test alert from One Node HQ") });
  }
  if (isMoneyPath(path)) return moneyApi(path, request, env, url, s, { telegram });
  if (path === "/api/admin/logout" && M === "POST") { await env.DB.prepare("DELETE FROM sessions WHERE token=?").bind(s.token).run(); return ok({ ok: true }); }
  return err(404, "Not found");
}

// ---------------------------------------------------------------- entry
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (path === "/api/ping") return ok({ ok: true, app: "onenode-hq", time: nowIso() });
      if (path.startsWith("/api/admin/")) return await adminApi(path, request, env, ctx);
      if (path.startsWith("/api/")) return err(404, "Not found");
      if (path === "/" || path === "/admin") return env.ASSETS.fetch(new Request(new URL("/admin", url), request));
      return env.ASSETS.fetch(request);
    } catch (e) {
      console.error(e);
      return err(500, "Something went wrong. Try again.");
    }
  },
  async scheduled(event, env, ctx) {
    const d = new Date(event.scheduledTime || Date.now());
    const min = d.getUTCMinutes(), istH = (d.getUTCHours() + 5 + (d.getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24, istM = (d.getUTCMinutes() + 30) % 60;
    await runChecks(env, { withMetrics: min === 0 });
    if (istH === 0 && istM === 5) await rollUp(env);
    try { await cronDigest(env, d, telegram); } catch (e) { console.error("digest", e); }   // never breaks monitoring
  },
};
export { runChecks, rollUp, cleanMetrics };
