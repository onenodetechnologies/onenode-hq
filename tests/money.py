"""HQ money test: spending, mark paid, daily reminder, income, dashboard, CSV, keys register.
   python3 tests/money.py   (needs: wrangler dev --local --test-scheduled --port 8788 with tests/dev.vars, no Telegram secrets)
   Other port: HQ_URL=http://127.0.0.1:8792 python3 tests/money.py
   Uses a random far-future year so it can run again on the same local database."""
import calendar, json, os, random, sys, urllib.request, urllib.error
FAIL = []
def check(n, c, x=""):
    print(("ok  " if c else "FAIL"), n, "" if c else x)
    if not c: FAIL.append(n)
B = os.environ.get("HQ_URL", "http://127.0.0.1:8788").rstrip("/")
def call(p, b=None, tok=None, method=None):
    r = urllib.request.Request(B + p, data=None if b is None else json.dumps(b).encode(), method=method or ("GET" if b is None else "POST"),
        headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + tok} if tok else {})})
    try:
        x = urllib.request.urlopen(r); d = x.read(); return x.status, json.loads(d) if d[:1] in (b"{", b"[") else d
    except urllib.error.HTTPError as e:
        d = e.read() or b"{}"; return e.code, json.loads(d) if d[:1] == b"{" else d

Y = random.randint(2100, 2899); RUN = "t%d" % random.randint(10000, 99999)
M = "%d-06" % Y; PM = "%d-05" % Y; T = "%d-09-10" % Y            # T = "today" for the reminder tests
nm = lambda s: "%s %s" % (s, RUN)

# ---------------------------------------------------------------- auth
for p in ("/api/admin/expenses", "/api/admin/income", "/api/admin/integrations", "/api/admin/money/summary", "/api/admin/income.csv", "/api/admin/spending.csv"):
    check("no session -> 401 " + p, call(p)[0] == 401)
check("no session -> 401 digest", call("/api/admin/money/digest", {"daily": True})[0] == 401)
check("no session -> 401 add expense", call("/api/admin/expenses", {"name": "x", "amount": 1, "next_due": T})[0] == 401)
check("bad token -> 401", call("/api/admin/expenses", tok="nope")[0] == 401)
st, L = call("/api/admin/login", {"password": "hq-test-pw"}); K = L.get("token")
check("login", st == 200 and K)
A = lambda p, b=None, m=None: call(p, b, K, m)

# ---------------------------------------------------------------- spending: validation, add, mark paid
check("bad amount rejected", A("/api/admin/expenses", {"name": "x", "amount": "12.345", "next_due": T})[0] == 400)
check("bad category rejected", A("/api/admin/expenses", {"name": "x", "amount": 1, "category": "party", "next_due": T})[0] == 400)
check("bad date rejected", A("/api/admin/expenses", {"name": "x", "amount": 1, "next_due": "%d-02-30" % Y})[0] == 400)
check("name required", A("/api/admin/expenses", {"amount": 1, "next_due": T})[0] == 400)
st, e = A("/api/admin/expenses", {"name": nm("Render"), "category": "hosting", "amount": "1,499.5", "frequency": "monthly", "next_due": "%d-01-31" % Y, "vendor": "Render", "paid_from": "HDFC card"})
E1 = e.get("expense", {})
check("add expense", st == 200 and E1.get("amount") == 1499.5 and E1.get("next_due") == "%d-01-31" % Y and E1.get("category") == "hosting", e)
st, p = A("/api/admin/expenses/%d/pay" % E1["id"], {"reference": "UPI 123", "paid_on": "%d-02-01" % Y})
check("mark paid rolls monthly 31 Jan -> end of Feb", st == 200 and p["next_due"] == "%d-02-%d" % (Y, 29 if calendar.isleap(Y) else 28) and p["paid"] == 1499.5, p)
st, p = A("/api/admin/expenses/%d/pay" % E1["id"], {"amount": "1500", "paid_on": "%d-03-01" % Y})
check("mark paid keeps the 31st (Feb -> 31 Mar)", st == 200 and p["next_due"] == "%d-03-31" % Y and p["paid"] == 1500, p)
st, e = A("/api/admin/expenses", {"name": nm("Domain"), "category": "domain", "amount": 899, "frequency": "yearly", "next_due": "%d-04-15" % Y})
st, p = A("/api/admin/expenses/%d/pay" % e["expense"]["id"], {})
check("mark paid rolls yearly", st == 200 and p["next_due"] == "%d-04-15" % (Y + 1), p)
st, e = A("/api/admin/expenses", {"name": nm("Logo"), "category": "marketing", "amount": 300, "frequency": "once", "next_due": "%d-04-20" % Y})
OID = e["expense"]["id"]
st, p = A("/api/admin/expenses/%d/pay" % OID, {})
check("one-off paid -> no next due", st == 200 and p["next_due"] is None, p)
check("one-off cannot be paid twice", A("/api/admin/expenses/%d/pay" % OID, {})[0] == 400)
check("expense with payments cannot be deleted", A("/api/admin/expenses/%d" % OID, None, "DELETE")[0] == 400)
st, l = A("/api/admin/expenses")
X = {x["id"]: x for x in l["expenses"]}
check("list shows paid one-off + payments log", X[OID]["due_status"] == "paid" and any(x["expense_id"] == E1["id"] and x["reference"] == "UPI 123" for x in l["payments"]))
st, e = A("/api/admin/expenses/%d" % E1["id"], {"amount": "1599", "notes": "plan upgraded"})
check("edit expense", st == 200 and e["expense"]["amount"] == 1599 and e["expense"]["next_due"] == "%d-03-31" % Y and e["expense"]["vendor"] == "Render", e)

# ---------------------------------------------------------------- reminder selection
d = lambda n: "%d-09-%02d" % (Y, 10 + n)
mk = lambda name, due, **k: A("/api/admin/expenses", {"name": nm(name), "amount": 100, "next_due": due, **k})[1]["expense"]["id"]
mk("Overdue SIM", d(-3), category="sim"); mk("Today API", d(0)); mk("Tomorrow salary", d(1)); mk("Week hosting", d(5)); mk("Far marketing", d(20))
PZ = mk("Paused thing", d(0)); A("/api/admin/expenses/%d" % PZ, {"active": 0})
st, ig = A("/api/admin/integrations", {"name": nm("Cloudflare Workers Paid"), "provider": "Cloudflare", "monthly_cost": 420, "renewal_date": d(3), "secret_location": "Cloudflare account, no secret"})
A("/api/admin/integrations", {"name": nm("Cancelled svc"), "renewal_date": d(1), "status": "cancelled"})
st, g = A("/api/admin/money/digest", {"today": T})
G = {i["name"]: i["group"] for i in g.get("items", [])}
check("digest preview ok, not sent without Telegram", st == 200 and g["sent"] is False and g["telegram"] is False and g["text"], g)
check("overdue bill", G.get(nm("Overdue SIM")) == "overdue", G)
check("due today", G.get(nm("Today API")) == "today")
check("due tomorrow", G.get(nm("Tomorrow salary")) == "tomorrow")
check("due within 7 days", G.get(nm("Week hosting")) == "week")
check("integration renewal included", G.get(nm("Cloudflare Workers Paid")) == "week")
check("far bill, paused bill, cancelled service left out", nm("Far marketing") not in G and nm("Paused thing") not in G and nm("Cancelled svc") not in G)
t = g["text"]
check("message has the sections in order", t.index("OVERDUE") < t.index(nm("Overdue SIM")) < t.index("Due today") < t.index(nm("Today API")) < t.index("Due tomorrow") < t.index(nm("Tomorrow salary")) < t.index("next 7 days") < t.index(nm("Week hosting")), t)
check("message shows rupees", "₹100" in t and "₹420/month" in t, t)
check("send needs Telegram", A("/api/admin/money/digest", {"send": True})[0] == 400)
st, r1 = A("/api/admin/money/digest", {"daily": True, "now": "%sT03:00:00Z" % T})
check("daily digest waits for 9 am IST", st == 200 and r1["dry"] and r1["done"] is False, r1)
st, r2 = A("/api/admin/money/digest", {"daily": True, "now": "%sT04:00:00Z" % T})
check("daily digest runs once after 9 am (dry, returns text)", st == 200 and r2["dry"] and r2["done"] and r2["sent"] and nm("Today API") in r2["text"], r2)
st, r3 = A("/api/admin/money/digest", {"daily": True, "now": "%sT10:00:00Z" % T})
check("daily digest not repeated the same day", st == 200 and r3["done"] is False and "already" in r3["reason"], r3)
st, r4 = A("/api/admin/money/digest", {"daily": True, "now": "%sT04:00:00Z" % d(1)})
check("daily digest runs again next day", st == 200 and r4["done"], r4)
try: c = urllib.request.urlopen(B + "/__scheduled?cron=*/5+*+*+*+*"); check("cron still runs with money tables", c.status == 200)
except Exception as x: check("cron still runs with money tables", False, x)

# ---------------------------------------------------------------- income + dashboard
inc = lambda **k: A("/api/admin/income", k)
check("income: mode validated", inc(date=M + "-02", source="x", amount=1, mode="cheque")[0] == 400)
check("income: both period dates needed", inc(date=M + "-02", source="x", amount=1, period_from=M + "-01")[0] == 400)
check("income: period order", inc(date=M + "-02", source="x", amount=1, period_from=M + "-10", period_to=M + "-01")[0] == 400)
st, a = inc(date=M + "-02", source=nm("Shop A"), plan="Yearly", amount=12000, gst_amount=2160, invoice_no="ON-001", mode="bank", period_from=M + "-01", period_to="%d-05-31" % (Y + 1))
check("add income", st == 200 and a["income"]["total"] == 14160, a)
IA = a["income"]["id"]
inc(date=M + "-03", source=nm("Shop B"), plan="Monthly", amount=999, gst_amount="179.82", mode="upi", period_from=M + "-01", period_to=M + "-30")
inc(date=PM + "-11", source=nm("Shop C"), plan="Monthly", amount=500, mode="cash", period_from=PM + "-11", period_to=M + "-10")
inc(date=M + "-05", source="=HYPERLINK(\"http://x\") " + RUN, amount=2500, mode="card", notes="setup fee, one-off")
st, e = A("/api/admin/expenses", {"name": nm("June hosting"), "category": "hosting", "amount": "3000.75", "frequency": "monthly", "next_due": M + "-01"})
A("/api/admin/expenses/%d/pay" % e["expense"]["id"], {"paid_on": M + "-04"})
st, s = A("/api/admin/money/summary?today=%s-15" % M)
check("income this month (before GST)", st == 200 and s["income"] == 15499 and s["gst"] == 2339.82, s)
check("spending this month", s["spending"] == 3000.75, s["spending"])
check("profit = income - spending", s["profit"] == 12498.25, s["profit"])
check("MRR: monthly + yearly/12", s["mrr"] == 1999 and s["arr"] == 23988, s["mrr"])
check("collected vs expected", s["collected"] == 12999 and s["expected"] == 13499, (s["collected"], s["expected"]))
check("pending renewal listed", [r["source"] for r in s["renewals_pending"]] == [nm("Shop C")] and s["renewals_pending"][0]["overdue"], s["renewals_pending"])
mo = {r["month"]: r for r in s["months"]}
check("12-month table", len(s["months"]) == 12 and s["months"][0]["month"] == M and mo[M]["profit"] == 12498.25 and mo[PM]["income"] == 500, s["months"][:2])
A("/api/admin/money/settings", {"budget_monthly": 1000, "cash_in_bank": "100000"})
st, s = A("/api/admin/money/summary?today=%s-15" % M)
check("over budget", s["budget_monthly"] == 1000 and s["budget_status"] == "over", s["budget_status"])
burn = s["monthly_cost"] - s["mrr"]
check("runway from cash in bank", s["cash_in_bank"] == 100000 and (s["runway_months"] == "profitable" if burn <= 0 else abs(s["runway_months"] - 100000 / burn) < 0.06), (s["runway_months"], burn))
check("bad setting rejected", A("/api/admin/money/settings", {"budget_monthly": "-5"})[0] == 400)
A("/api/admin/money/settings", {"budget_monthly": 10 ** 8})
st, s2 = A("/api/admin/money/summary?today=%s-15" % M)
check("within budget", s2["budget_status"] == "ok", s2["budget_status"])

st, l = A("/api/admin/income?month=" + M)
check("income month filter + totals", st == 200 and l["totals"]["entries"] == 3 and l["totals"]["amount"] == 15499, l["totals"])
st, x = A("/api/admin/income/%d" % IA, {"amount": "11000", "notes": "discount"})
check("edit income", st == 200 and x["income"]["amount"] == 11000 and x["income"]["gst_amount"] == 2160 and x["income"]["notes"] == "discount", x)

# ---------------------------------------------------------------- CSV for the CA
st, c = A("/api/admin/income.csv?month=" + M)
rows = c.decode("utf-8-sig").strip().split("\r\n") if isinstance(c, bytes) else []
check("income CSV", st == 200 and rows[0].startswith("Date,Invoice no,Shop") and len(rows) == 4 and any(",11000.00,2160.00,13160.00," in r for r in rows), rows)
check("CSV blocks spreadsheet formulas", any("\"'=HYPERLINK" in r for r in rows) and not any(",=HYPERLINK" in r or ",\"=HYPERLINK" in r for r in rows), rows)
st, c = A("/api/admin/spending.csv?from=%s-01&to=%s-30" % (M, M))
rows = c.decode("utf-8-sig").strip().split("\r\n") if isinstance(c, bytes) else []
check("spending CSV", st == 200 and rows[0].startswith("Paid on,Expense,Category") and any(nm("June hosting") in r and "3000.75" in r for r in rows), rows)
check("income delete", A("/api/admin/income/%d" % IA, None, "DELETE")[0] == 200 and A("/api/admin/income/%d" % IA, {"amount": 1})[0] == 404)

# ---------------------------------------------------------------- keys & integrations register
for bad in ("123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw", "sk-proj-abcdefghijklmnop1234567890", "ghp_abcdefghijklmnopqrstuvwxyz0123456789"):
    check("real-looking key refused", A("/api/admin/integrations", {"name": nm("Leaky"), "secret_location": bad})[0] == 400)
st, i = A("/api/admin/integrations", {"name": nm("Telegram bot"), "provider": "Telegram", "purpose": "HQ alerts", "app": "onenode-hq",
    "secret_location": "Cloudflare secret TELEGRAM_BOT_TOKEN on onenode-hq", "owner": "Rishab", "monthly_cost": 0})
I = i.get("integration", {})
check("add integration", st == 200 and I.get("status") == "active" and I.get("secret_location", "").startswith("Cloudflare secret"), i)
check("integration status validated", A("/api/admin/integrations/%d" % I["id"], {"status": "lost"})[0] == 400)
st, i = A("/api/admin/integrations/%d" % I["id"], {"status": "paused", "renewal_date": "%d-01-01" % (Y + 1), "monthly_cost": "99.99"})
check("edit integration", st == 200 and i["integration"]["status"] == "paused" and i["integration"]["monthly_cost"] == 99.99 and i["integration"]["owner"] == "Rishab", i)
st, l = A("/api/admin/integrations")
check("list integrations", st == 200 and any(x["id"] == I["id"] for x in l["integrations"]))
check("delete integration", A("/api/admin/integrations/%d" % I["id"], None, "DELETE")[0] == 200 and A("/api/admin/integrations/%d" % I["id"], {"name": "x"})[0] == 404)

# clean up settings so the dashboard isn't left with test numbers
A("/api/admin/money/settings", {"budget_monthly": "", "cash_in_bank": ""})
st, s = A("/api/admin/money/settings")
check("settings cleared", s["budget_monthly"] is None and s["cash_in_bank"] is None, s)
st, page = call("/admin")
check("admin page has the new tabs", st == 200 and b"Keys &amp; integrations" in page and b"Never paste a real key here" in page)
print("\n%d failure(s)" % len(FAIL)); sys.exit(1 if FAIL else 0)
