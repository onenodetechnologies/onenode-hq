/*
 * One Node HQ - the company's OWN money and keys register (never client data).
 *
 *   Spending (#16)   expenses + expense_payments, monthly budget, "Mark paid" rolls next_due forward
 *   Income (#17)     income entries, dashboard (profit, MRR, collected vs expected, runway), 12-month table, CSV for the CA
 *   Keys (#12)       integrations register: WHERE each secret lives, never the secret itself
 *   Daily digest     one Telegram message a day (from 09:00 IST) with bills and renewals due in 7 days / tomorrow / overdue
 *
 * Money: the API takes and gives rupees with up to 2 decimals; D1 stores whole paise so sums never drift.
 * Dates: India dates 'YYYY-MM-DD'.
 */

const CATS = ["hosting", "domain", "sim", "api", "salary", "marketing", "other"];
const FREQS = ["once", "monthly", "yearly"];
const MODES = ["cash", "upi", "bank", "card"];
const ISTATUS = ["active", "trial", "paused", "cancelled"];
const DIGEST_HOUR_IST = 9;     // first cron run at or after 09:00 IST sends the day's digest
const SOON_DAYS = 7;

// ---------------------------------------------------------------- helpers
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (status, b) => new Response(JSON.stringify(b), { status, headers: JSON_HEADERS });
const ok = (b) => json(200, b);
const err = (s, m) => json(s, { error: m });
const nowIso = () => new Date().toISOString();
const indiaDay = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
const indiaHour = (d = new Date()) => new Date(d.getTime() + 330 * 60000).getUTCHours();
async function body(req) { try { const b = await req.json(); return b && typeof b === "object" ? b : {}; } catch { return {}; } }

class Bad extends Error {}
const bad = (m) => { throw new Bad(m); };
const empty = (v) => v === undefined || v === null || String(v).trim() === "";

/** "1,499.5" -> 149950 paise. Rupees, at most 2 decimals, up to ₹99,99,99,999.99. */
function paise(v, label, required = true) {
  if (empty(v)) { if (required) bad(`${label} is required`); return 0; }
  const s = String(v).trim().replace(/,/g, "");
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(s)) bad(`${label}: enter rupees like 499 or 499.50`);
  const [r, p = ""] = s.split(".");
  return Number(r) * 100 + Number((p + "00").slice(0, 2));
}
const rupees = (p) => (p == null ? null : Math.round(p) / 100);
function date(v, label, required = true) {
  if (empty(v)) { if (required) bad(`${label} is required`); return null; }
  const s = String(v).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T00:00:00Z") : null;
  if (!d || isNaN(d) || d.toISOString().slice(0, 10) !== s) bad(`${label}: use a date like 2026-12-31`);
  return s;
}
function text(v, label, max = 200, required = false) {
  if (empty(v)) { if (required) bad(`${label} is required`); return null; }
  const s = String(v).trim();
  if (s.length > max) bad(`${label} is too long (max ${max} characters)`);
  return s;
}
function oneOf(v, list, label, dflt) {
  if (empty(v)) { if (dflt !== undefined) return dflt; bad(`${label} is required`); }
  const s = String(v).trim().toLowerCase();
  if (!list.includes(s)) bad(`${label} must be one of: ${list.join(", ")}`);
  return s;
}
function id(path, re) { const m = path.match(re); return m ? Number(m[1]) : null; }

const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
/** Add n months, landing on `anchor` day (or the month's last day if shorter). */
function addMonths(iso, n, anchor) {
  const [y, m] = iso.split("-").map(Number);
  const t = m - 1 + n, Y = y + Math.floor(t / 12), M = ((t % 12) + 12) % 12;
  const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
  const d = Math.min(anchor || Number(iso.slice(8, 10)), last);
  return `${Y}-${String(M + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
const monthEnd = (ym) => addDays(addMonths(ym + "-01", 1, 1), -1);
function lastMonths(ym, n) { const out = []; for (let i = n - 1; i >= 0; i--) out.push(addMonths(ym + "-01", -i, 1).slice(0, 7)); return out; }

/** ₹ with Indian grouping: 123456.5 paise-free -> "₹1,234.50". */
function inr(p) {
  const neg = p < 0, a = Math.abs(Math.round(p)), r = String(Math.floor(a / 100)), ps = a % 100;
  const g = r.length > 3 ? r.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + r.slice(-3) : r;
  return (neg ? "-" : "") + "₹" + g + (ps ? "." + String(ps).padStart(2, "0") : "");
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nice = (iso) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]}`;

// Something that looks like a real API key / token / private key. The register must never hold one.
const KEYISH = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bsk-[A-Za-z0-9_-]{16,}/, /\bsk_(live|test)_[A-Za-z0-9]{10,}/, /\brzp_(live|test)_[A-Za-z0-9]{8,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bAIza[0-9A-Za-z_-]{30,}/,
  /\bxox[abpr]-[A-Za-z0-9-]{10,}/, /\b\d{8,11}:[A-Za-z0-9_-]{30,}/, /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /(?=[A-Za-z0-9_\-+=]*\d)(?=[A-Za-z0-9_\-+=]*[A-Za-z])[A-Za-z0-9_\-+=]{32,}/,
];
const looksLikeKey = (s) => typeof s === "string" && KEYISH.some((re) => re.test(s));

async function getSetting(env, k) { const r = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind(k).first(); return r ? r.value : null; }
const setSetting = (env, k, v) => v == null
  ? env.DB.prepare("DELETE FROM settings WHERE key=?").bind(k).run()
  : env.DB.prepare("INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k, String(v)).run();

// ---------------------------------------------------------------- CSV (for the CA)
const cell = (v) => {
  if (v == null) return "";
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;          // no spreadsheet formulas
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const csv = (head, rows, name) => new Response("﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n", {
  headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
const money2 = (p) => (Math.round(p) / 100).toFixed(2);

// ---------------------------------------------------------------- spending
function expenseOut(e, today) {
  let due_status = "ok", days_left = null;
  if (!e.active) due_status = "paused";
  else if (!e.next_due) due_status = "paid";
  else {
    days_left = daysBetween(today, e.next_due);
    due_status = days_left < 0 ? "overdue" : days_left <= SOON_DAYS ? "soon" : "ok";
  }
  return { id: e.id, name: e.name, category: e.category, amount: rupees(e.amount_paise), frequency: e.frequency, next_due: e.next_due,
    vendor: e.vendor, paid_from: e.paid_from, notes: e.notes, active: e.active ? 1 : 0, due_status, days_left,
    last_paid_on: e.last_paid_on || null, created_at: e.created_at, updated_at: e.updated_at };
}

function readExpense(b, old) {
  const has = (k) => !old || k in b;
  const r = old ? { ...old } : {};
  if (has("name")) r.name = text(b.name, "Name", 120, true);
  if (has("category")) r.category = oneOf(b.category, CATS, "Category", old ? undefined : "other");
  if (has("amount")) r.amount_paise = paise(b.amount, "Amount");
  if (has("frequency")) r.frequency = oneOf(b.frequency, FREQS, "Frequency", old ? undefined : "monthly");
  if (has("next_due")) { r.next_due = date(b.next_due, "Next due", !old || !!old.next_due); r.due_day = r.next_due ? Number(r.next_due.slice(8)) : null; }
  if (has("vendor")) r.vendor = text(b.vendor, "Vendor", 120);
  if (has("paid_from")) r.paid_from = text(b.paid_from, "Paid from", 120);
  if (has("notes")) r.notes = text(b.notes, "Notes", 1000);
  if (has("active")) r.active = b.active === undefined ? 1 : (b.active === true || b.active === 1 || b.active === "1") ? 1 : 0;
  return r;
}

async function listExpenses(env, today) {
  const { results } = await env.DB.prepare(`SELECT e.*, (SELECT MAX(paid_on) FROM expense_payments p WHERE p.expense_id=e.id) AS last_paid_on
    FROM expenses e ORDER BY e.active DESC, e.next_due IS NULL, e.next_due, e.name`).all();
  const pays = await env.DB.prepare(`SELECT p.id, p.expense_id, e.name, e.category, p.amount_paise, p.paid_on, p.reference
    FROM expense_payments p JOIN expenses e ON e.id=p.expense_id ORDER BY p.paid_on DESC, p.id DESC LIMIT 50`).all();
  return { today, expenses: results.map((e) => expenseOut(e, today)),
    payments: pays.results.map((p) => ({ id: p.id, expense_id: p.expense_id, name: p.name, category: p.category, amount: rupees(p.amount_paise), paid_on: p.paid_on, reference: p.reference })) };
}

/** Log a payment and roll next_due forward one period from the due date (a one-off bill is then done). */
async function payExpense(env, eid, b, today) {
  const e = await env.DB.prepare("SELECT * FROM expenses WHERE id=?").bind(eid).first();
  if (!e) return err(404, "No such expense");
  if (!e.next_due) bad("This one-off bill is already paid");
  const amount = empty(b.amount) ? e.amount_paise : paise(b.amount, "Amount");
  const paid_on = date(b.paid_on, "Paid on", false) || today;
  const reference = text(b.reference, "Reference", 120);
  const next = e.frequency === "monthly" ? addMonths(e.next_due, 1, e.due_day) : e.frequency === "yearly" ? addMonths(e.next_due, 12, e.due_day) : null;
  const at = nowIso();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO expense_payments (expense_id, amount_paise, paid_on, reference, created_at) VALUES (?,?,?,?,?)").bind(eid, amount, paid_on, reference, at),
    env.DB.prepare("UPDATE expenses SET next_due=?, updated_at=? WHERE id=? AND next_due=?").bind(next, at, eid, e.next_due),
  ]);
  return ok({ ok: true, paid: rupees(amount), paid_on, next_due: next });
}

// ---------------------------------------------------------------- income
function readIncome(b, old) {
  const has = (k) => !old || k in b;
  const r = old ? { ...old } : {};
  if (has("date")) r.date = date(b.date, "Date");
  if (has("source")) r.source = text(b.source, "Shop name", 120, true);
  if (has("shop_id")) r.shop_id = text(b.shop_id, "Shop ID", 60);
  if (has("plan")) r.plan = text(b.plan, "Plan", 60);
  if (has("amount")) r.amount_paise = paise(b.amount, "Amount");
  if (has("gst_amount")) r.gst_paise = paise(b.gst_amount, "GST amount", false);
  if (has("invoice_no")) r.invoice_no = text(b.invoice_no, "Invoice no", 60);
  if (has("mode")) r.mode = oneOf(b.mode, MODES, "Mode", old ? undefined : "upi");
  if (has("period_from")) r.period_from = date(b.period_from, "Period from", false);
  if (has("period_to")) r.period_to = date(b.period_to, "Period to", false);
  if (has("notes")) r.notes = text(b.notes, "Notes", 1000);
  if (!r.period_from !== !r.period_to) bad("Give both period dates (from and to), or neither for a one-off payment");
  if (r.period_from && r.period_to < r.period_from) bad("Period to is before period from");
  return r;
}
const incomeOut = (r) => ({ id: r.id, date: r.date, source: r.source, shop_id: r.shop_id, plan: r.plan, amount: rupees(r.amount_paise),
  gst_amount: rupees(r.gst_paise), total: rupees(r.amount_paise + r.gst_paise), invoice_no: r.invoice_no, mode: r.mode,
  period_from: r.period_from, period_to: r.period_to, notes: r.notes });
/** Months a period covers: 30 days -> 1, 365 days -> 12. */
const periodMonths = (from, to) => Math.max(1, Math.round((daysBetween(from, to) + 1) / 30.4375));

async function summary(env, today) {
  const ym = today.slice(0, 7), mStart = ym + "-01", mEnd = monthEnd(ym);
  const months = lastMonths(ym, 12);
  const inc = (await env.DB.prepare("SELECT substr(date,1,7) AS m, SUM(amount_paise) AS a, SUM(gst_paise) AS g, COUNT(*) AS n FROM income WHERE date>=? AND date<=? GROUP BY m").bind(months[0] + "-01", mEnd).all()).results;
  const spd = (await env.DB.prepare("SELECT substr(paid_on,1,7) AS m, SUM(amount_paise) AS a, COUNT(*) AS n FROM expense_payments WHERE paid_on>=? AND paid_on<=? GROUP BY m").bind(months[0] + "-01", mEnd).all()).results;
  const I = Object.fromEntries(inc.map((r) => [r.m, r])), S = Object.fromEntries(spd.map((r) => [r.m, r]));
  const table = months.map((m) => { const i = I[m] || {}, s = S[m] || {}; return { month: m, income: rupees(i.a || 0), gst: rupees(i.g || 0), spending: rupees(s.a || 0), profit: rupees((i.a || 0) - (s.a || 0)), income_entries: i.n || 0, payments: s.n || 0 }; }).reverse();
  const incomeP = (I[ym] && I[ym].a) || 0, gstP = (I[ym] && I[ym].g) || 0, spentP = (S[ym] && S[ym].a) || 0;

  // Still to pay this month: unpaid bills due by month end (overdue ones from earlier months included).
  const due = await env.DB.prepare("SELECT COALESCE(SUM(amount_paise),0) AS a, COUNT(*) AS n FROM expenses WHERE active=1 AND next_due IS NOT NULL AND next_due<=?").bind(mEnd).first();
  const counts = await env.DB.prepare(`SELECT SUM(next_due<?) AS overdue, SUM(next_due>=? AND next_due<=?) AS soon FROM expenses WHERE active=1 AND next_due IS NOT NULL`).bind(today, today, addDays(today, SOON_DAYS)).first();
  // Planned monthly running cost: monthly bills + yearly/12 + integrations' monthly cost.
  const rc = await env.DB.prepare("SELECT COALESCE(SUM(CASE frequency WHEN 'monthly' THEN amount_paise WHEN 'yearly' THEN amount_paise/12.0 ELSE 0 END),0) AS a FROM expenses WHERE active=1").first();

  // MRR: every subscription payment whose period covers today, spread over its months (yearly / 12).
  const periodic = (await env.DB.prepare("SELECT * FROM income WHERE period_from IS NOT NULL AND period_to IS NOT NULL ORDER BY period_to").all()).results;
  let mrr = 0;
  for (const r of periodic) if (r.period_from <= today && today <= r.period_to) mrr += r.amount_paise / periodMonths(r.period_from, r.period_to);
  // Collected vs expected: subscription money received this month, plus renewals that fall due by month end and aren't paid yet.
  const latest = {};
  for (const r of periodic) { const k = (r.shop_id || r.source).trim().toLowerCase(); if (!latest[k] || r.period_to >= latest[k].period_to) latest[k] = r; }
  const pending = [];
  for (const r of Object.values(latest)) {
    const renew = addDays(r.period_to, 1);
    if (renew <= mEnd && renew >= addDays(mStart, -31)) pending.push({ source: r.source, shop_id: r.shop_id, plan: r.plan, amount: rupees(r.amount_paise), renewal_due: renew, overdue: renew < today });
  }
  pending.sort((a, b) => (a.renewal_due < b.renewal_due ? -1 : 1));
  const collectedP = periodic.filter((r) => r.date >= mStart && r.date <= mEnd).reduce((t, r) => t + r.amount_paise, 0);
  const pendingP = pending.reduce((t, r) => t + Math.round(r.amount * 100), 0);

  const budget = await getSetting(env, "budget_monthly"), cash = await getSetting(env, "cash_in_bank");
  const budgetP = budget == null ? null : Number(budget), committedP = spentP + due.a;
  const budget_status = budgetP == null ? null : spentP > budgetP ? "over" : committedP > budgetP ? "will_exceed" : "ok";
  const ig = await env.DB.prepare("SELECT COALESCE(SUM(monthly_cost_paise),0) AS a FROM integrations WHERE status IN ('active','trial')").first();
  const monthlyCostP = Math.round(rc.a) + ig.a, burnP = monthlyCostP - Math.round(mrr);
  const cashP = cash == null ? null : Number(cash);
  return {
    today, month: ym,
    income: rupees(incomeP), gst: rupees(gstP), spending: rupees(spentP), profit: rupees(incomeP - spentP),
    mrr: rupees(Math.round(mrr)), arr: rupees(Math.round(mrr) * 12),
    collected: rupees(collectedP), expected: rupees(collectedP + pendingP), renewals_pending: pending,
    still_to_pay: rupees(due.a), committed: rupees(committedP), overdue_bills: counts.overdue || 0, bills_due_soon: counts.soon || 0,
    budget_monthly: rupees(budgetP), budget_status,
    monthly_cost: rupees(monthlyCostP), net_burn: rupees(burnP),
    cash_in_bank: rupees(cashP), runway_months: cashP == null ? null : burnP <= 0 ? "profitable" : Math.round((cashP / burnP) * 10) / 10,
    months: table,
  };
}

// ---------------------------------------------------------------- keys & integrations register
function readIntegration(b, old) {
  const has = (k) => !old || k in b;
  const r = old ? { ...old } : {};
  if (has("name")) r.name = text(b.name, "Name", 120, true);
  if (has("provider")) r.provider = text(b.provider, "Provider", 120);
  if (has("purpose")) r.purpose = text(b.purpose, "Purpose", 300);
  if (has("app")) r.app = text(b.app, "App", 120);
  if (has("secret_location")) r.secret_location = text(b.secret_location, "Where the secret lives", 300);
  if (has("owner")) r.owner = text(b.owner, "Owner", 120);
  if (has("monthly_cost")) r.monthly_cost_paise = paise(b.monthly_cost, "Monthly cost", false);
  if (has("renewal_date")) r.renewal_date = date(b.renewal_date, "Renewal date", false);
  if (has("status")) r.status = oneOf(b.status, ISTATUS, "Status", old ? undefined : "active");
  if (has("notes")) r.notes = text(b.notes, "Notes", 1000);
  for (const k of ["name", "provider", "purpose", "app", "secret_location", "owner", "notes"])
    if (looksLikeKey(r[k])) bad("That looks like a real key or token. Never paste a key here: put it in a Cloudflare secret and write only its name and Worker (e.g. \"Cloudflare secret TELEGRAM_BOT_TOKEN on onenode-hq\").");
  return r;
}
const integrationOut = (r, today) => ({ id: r.id, name: r.name, provider: r.provider, purpose: r.purpose, app: r.app, secret_location: r.secret_location,
  owner: r.owner, monthly_cost: rupees(r.monthly_cost_paise), renewal_date: r.renewal_date, status: r.status, notes: r.notes,
  days_to_renewal: r.renewal_date ? daysBetween(today, r.renewal_date) : null });

// ---------------------------------------------------------------- daily digest
/** Bills and renewals that are overdue or due within 7 days, as one message. text is null when nothing is due. */
async function buildDigest(env, today) {
  const t1 = addDays(today, 1), t7 = addDays(today, SOON_DAYS);
  const ex = (await env.DB.prepare("SELECT id, name, amount_paise, next_due, vendor FROM expenses WHERE active=1 AND next_due IS NOT NULL AND next_due<=? ORDER BY next_due, name").bind(t7).all()).results;
  const ig = (await env.DB.prepare("SELECT id, name, provider, monthly_cost_paise, renewal_date FROM integrations WHERE status IN ('active','trial') AND renewal_date IS NOT NULL AND renewal_date<=? ORDER BY renewal_date, name").bind(t7).all()).results;
  const items = [
    ...ex.map((e) => ({ kind: "bill", id: e.id, name: e.name, due: e.next_due, amount: rupees(e.amount_paise), line: `${e.name} ${inr(e.amount_paise)}${e.vendor ? " (" + e.vendor + ")" : ""}` })),
    ...ig.map((i) => ({ kind: "renewal", id: i.id, name: i.name, due: i.renewal_date, amount: rupees(i.monthly_cost_paise), line: `${i.name} renewal${i.provider ? " (" + i.provider + ")" : ""}${i.monthly_cost_paise ? " " + inr(i.monthly_cost_paise) + "/month" : ""}` })),
  ];
  const group = (it) => (it.due < today ? "overdue" : it.due === today ? "today" : it.due === t1 ? "tomorrow" : "week");
  for (const it of items) it.group = group(it);
  const sections = [["overdue", "🔴 OVERDUE"], ["today", "⏰ Due today"], ["tomorrow", "📅 Due tomorrow"], ["week", "🗓 Due in the next 7 days"]];
  const parts = [];
  for (const [g, title] of sections) {
    const list = items.filter((x) => x.group === g).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
    if (list.length) parts.push(title + "\n" + list.map((x) => `• ${x.line}${g === "overdue" || g === "week" ? " · " + nice(x.due) : ""}`).join("\n"));
  }
  const text = parts.length ? `💸 One Node HQ: bills & renewals (${nice(today)})\n\n${parts.join("\n\n")}\n\nMark paid in HQ → Spending.` : null;
  return { today, text, items: items.map(({ line, ...x }) => x) };
}

/**
 * Called from the 5-minute cron. Sends at most ONE digest per India day, from 09:00 IST.
 * `send` is the Telegram sender; `key` is the settings row that remembers the last day sent.
 */
async function dailyDigest(env, now, send, key = "digest_last_sent") {
  if (indiaHour(now) < DIGEST_HOUR_IST) return { done: false, reason: "before 09:00 IST" };
  const today = indiaDay(now);
  if ((await getSetting(env, key)) === today) return { done: false, reason: "already sent today" };
  const d = await buildDigest(env, today);
  if (d.text && !(await send(d.text))) return { done: false, reason: "send failed, will retry", text: d.text };
  await setSetting(env, key, today);
  return { done: true, sent: !!d.text, text: d.text, items: d.items };
}
const telegramReady = (env) => !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
/** Cron entry: skips silently when Telegram isn't set up. */
async function cronDigest(env, now, telegram) {
  if (!telegramReady(env)) return { done: false, reason: "telegram not set" };
  return dailyDigest(env, now, (t) => telegram(env, t));
}

// ---------------------------------------------------------------- routes (all behind the admin sign-in in worker.js)
const MONEY_PREFIXES = ["/api/admin/money/", "/api/admin/expenses", "/api/admin/income", "/api/admin/integrations", "/api/admin/spending.csv"];
const isMoneyPath = (p) => MONEY_PREFIXES.some((x) => p === x.replace(/\/$/, "") || p.startsWith(x));

async function moneyApi(path, request, env, url, session, { telegram }) {
  try { return await route(path, request, env, url, session, telegram); }
  catch (e) { if (e instanceof Bad) return err(400, e.message); throw e; }
}

async function route(path, request, env, url, s, telegram) {
  const M = request.method, today = indiaDay(), at = nowIso();
  let n;

  // dashboard + settings
  if (path === "/api/admin/money/summary" && M === "GET") return ok(await summary(env, date(url.searchParams.get("today"), "today", false) || today));
  if (path === "/api/admin/money/settings" && M === "GET")
    return ok({ budget_monthly: rupees(await getSetting(env, "budget_monthly")), cash_in_bank: rupees(await getSetting(env, "cash_in_bank")), digest_last_sent: await getSetting(env, "digest_last_sent"), telegram: telegramReady(env) });
  if (path === "/api/admin/money/settings" && M === "POST") {
    const b = await body(request);
    for (const [k, label] of [["budget_monthly", "Monthly budget"], ["cash_in_bank", "Cash in bank"]])
      if (k in b) await setSetting(env, k, empty(b[k]) ? null : paise(b[k], label));
    return ok({ ok: true });
  }

  // daily digest: preview, send now, or run the daily routine (dry when Telegram isn't set, so tests see the text)
  if (path === "/api/admin/money/digest" && M === "POST") {
    const b = await body(request);
    if (b.daily) {
      const now = empty(b.now) ? new Date() : new Date(String(b.now));
      if (isNaN(now)) bad("now: use an ISO time");
      if (telegramReady(env)) return ok({ dry: false, ...(await dailyDigest(env, now, (t) => telegram(env, t))) });
      return ok({ dry: true, ...(await dailyDigest(env, now, async () => true, "digest_last_dry")) });
    }
    const d = await buildDigest(env, date(b.today, "today", false) || today);
    let sent = false;
    if (b.send) {
      if (s.role !== "super") return err(403, "Only the super admin can do this");
      if (!telegramReady(env)) bad("Telegram isn't set up (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID)");
      sent = d.text ? await telegram(env, d.text) : false;
    }
    return ok({ ...d, sent, telegram: telegramReady(env) });
  }

  // spending
  if (path === "/api/admin/expenses" && M === "GET") return ok(await listExpenses(env, today));
  if (path === "/api/admin/expenses" && M === "POST") {
    const r = readExpense(await body(request));
    const x = await env.DB.prepare(`INSERT INTO expenses (name, category, amount_paise, frequency, next_due, due_day, vendor, paid_from, notes, active, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *`).bind(r.name, r.category, r.amount_paise, r.frequency, r.next_due, r.due_day, r.vendor, r.paid_from, r.notes, r.active, at, at).first();
    return ok({ expense: expenseOut(x, today) });
  }
  if ((n = id(path, /^\/api\/admin\/expenses\/(\d+)\/pay$/)) && M === "POST") return payExpense(env, n, await body(request), today);
  if ((n = id(path, /^\/api\/admin\/expenses\/(\d+)$/))) {
    const old = await env.DB.prepare("SELECT * FROM expenses WHERE id=?").bind(n).first();
    if (!old) return err(404, "No such expense");
    if (M === "POST") {
      const r = readExpense(await body(request), old);
      const x = await env.DB.prepare(`UPDATE expenses SET name=?, category=?, amount_paise=?, frequency=?, next_due=?, due_day=?, vendor=?, paid_from=?, notes=?, active=?, updated_at=?
        WHERE id=? RETURNING *`).bind(r.name, r.category, r.amount_paise, r.frequency, r.next_due, r.due_day, r.vendor, r.paid_from, r.notes, r.active, at, n).first();
      return ok({ expense: expenseOut(x, today) });
    }
    if (M === "DELETE") {
      const p = await env.DB.prepare("SELECT COUNT(*) AS n FROM expense_payments WHERE expense_id=?").bind(n).first();
      if (p.n) bad("This expense has payments logged, so it stays in the books. Pause it instead.");
      await env.DB.prepare("DELETE FROM expenses WHERE id=?").bind(n).run();
      return ok({ ok: true });
    }
  }
  if (path === "/api/admin/spending.csv" && M === "GET") {
    const from = date(url.searchParams.get("from"), "from", false) || "0000-01-01", to = date(url.searchParams.get("to"), "to", false) || "9999-12-31";
    const { results } = await env.DB.prepare(`SELECT p.paid_on, e.name, e.category, e.vendor, e.frequency, e.paid_from, p.amount_paise, p.reference
      FROM expense_payments p JOIN expenses e ON e.id=p.expense_id WHERE p.paid_on>=? AND p.paid_on<=? ORDER BY p.paid_on, p.id`).bind(from, to).all();
    return csv(["Paid on", "Expense", "Category", "Vendor", "Repeats", "Paid from", "Amount (INR)", "Reference"],
      results.map((r) => [r.paid_on, r.name, r.category, r.vendor, r.frequency, r.paid_from, money2(r.amount_paise), r.reference]), `onenode-spending-${from === "0000-01-01" ? "all" : from}.csv`);
  }

  // income
  if (path === "/api/admin/income" && M === "GET") {
    const mo = url.searchParams.get("month");
    if (!empty(mo) && !/^\d{4}-\d{2}$/.test(mo)) bad("month: use 2026-12");
    const q = empty(mo) ? env.DB.prepare("SELECT * FROM income ORDER BY date DESC, id DESC LIMIT 500")
      : env.DB.prepare("SELECT * FROM income WHERE substr(date,1,7)=? ORDER BY date DESC, id DESC").bind(mo);
    const rows = (await q.all()).results;
    const a = rows.reduce((t, r) => t + r.amount_paise, 0), g = rows.reduce((t, r) => t + r.gst_paise, 0);
    return ok({ month: empty(mo) ? null : mo, income: rows.map(incomeOut), totals: { amount: rupees(a), gst_amount: rupees(g), total: rupees(a + g), entries: rows.length } });
  }
  if (path === "/api/admin/income" && M === "POST") {
    const r = readIncome(await body(request));
    const x = await env.DB.prepare(`INSERT INTO income (date, source, shop_id, plan, amount_paise, gst_paise, invoice_no, mode, period_from, period_to, notes, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *`).bind(r.date, r.source, r.shop_id, r.plan, r.amount_paise, r.gst_paise, r.invoice_no, r.mode, r.period_from, r.period_to, r.notes, at, at).first();
    return ok({ income: incomeOut(x) });
  }
  if (path === "/api/admin/income.csv" && M === "GET") {
    const mo = url.searchParams.get("month");
    let from = date(url.searchParams.get("from"), "from", false) || "0000-01-01", to = date(url.searchParams.get("to"), "to", false) || "9999-12-31";
    if (!empty(mo)) { if (!/^\d{4}-\d{2}$/.test(mo)) bad("month: use 2026-12"); from = mo + "-01"; to = monthEnd(mo); }
    const { results } = await env.DB.prepare("SELECT * FROM income WHERE date>=? AND date<=? ORDER BY date, id").bind(from, to).all();
    return csv(["Date", "Invoice no", "Shop", "Shop ID", "Plan", "Amount before GST (INR)", "GST (INR)", "Total (INR)", "Mode", "Period from", "Period to", "Notes"],
      results.map((r) => [r.date, r.invoice_no, r.source, r.shop_id, r.plan, money2(r.amount_paise), money2(r.gst_paise), money2(r.amount_paise + r.gst_paise), r.mode, r.period_from, r.period_to, r.notes]),
      `onenode-income-${empty(mo) ? (from === "0000-01-01" ? "all" : from) : mo}.csv`);
  }
  if ((n = id(path, /^\/api\/admin\/income\/(\d+)$/))) {
    const old = await env.DB.prepare("SELECT * FROM income WHERE id=?").bind(n).first();
    if (!old) return err(404, "No such income entry");
    if (M === "POST") {
      const r = readIncome(await body(request), old);
      const x = await env.DB.prepare(`UPDATE income SET date=?, source=?, shop_id=?, plan=?, amount_paise=?, gst_paise=?, invoice_no=?, mode=?, period_from=?, period_to=?, notes=?, updated_at=?
        WHERE id=? RETURNING *`).bind(r.date, r.source, r.shop_id, r.plan, r.amount_paise, r.gst_paise, r.invoice_no, r.mode, r.period_from, r.period_to, r.notes, at, n).first();
      return ok({ income: incomeOut(x) });
    }
    if (M === "DELETE") { await env.DB.prepare("DELETE FROM income WHERE id=?").bind(n).run(); return ok({ ok: true }); }
  }

  // keys & integrations register
  if (path === "/api/admin/integrations" && M === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM integrations ORDER BY status IN ('active','trial') DESC, renewal_date IS NULL, renewal_date, name").all();
    return ok({ integrations: results.map((r) => integrationOut(r, today)) });
  }
  if (path === "/api/admin/integrations" && M === "POST") {
    const r = readIntegration(await body(request));
    const x = await env.DB.prepare(`INSERT INTO integrations (name, provider, purpose, app, secret_location, owner, monthly_cost_paise, renewal_date, status, notes, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *`).bind(r.name, r.provider, r.purpose, r.app, r.secret_location, r.owner, r.monthly_cost_paise, r.renewal_date, r.status, r.notes, at, at).first();
    return ok({ integration: integrationOut(x, today) });
  }
  if ((n = id(path, /^\/api\/admin\/integrations\/(\d+)$/))) {
    const old = await env.DB.prepare("SELECT * FROM integrations WHERE id=?").bind(n).first();
    if (!old) return err(404, "No such integration");
    if (M === "POST") {
      const r = readIntegration(await body(request), old);
      const x = await env.DB.prepare(`UPDATE integrations SET name=?, provider=?, purpose=?, app=?, secret_location=?, owner=?, monthly_cost_paise=?, renewal_date=?, status=?, notes=?, updated_at=?
        WHERE id=? RETURNING *`).bind(r.name, r.provider, r.purpose, r.app, r.secret_location, r.owner, r.monthly_cost_paise, r.renewal_date, r.status, r.notes, at, n).first();
      return ok({ integration: integrationOut(x, today) });
    }
    if (M === "DELETE") { await env.DB.prepare("DELETE FROM integrations WHERE id=?").bind(n).run(); return ok({ ok: true }); }
  }
  return err(404, "Not found");
}

export { isMoneyPath, moneyApi, cronDigest, buildDigest, dailyDigest, addMonths, paise, looksLikeKey, inr };
