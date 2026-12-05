"""HQ monitoring test. Starts two fake apps (one healthy, one broken), runs the cron, checks results.
   python3 tests/monitor.py   (needs: wrangler dev --local --test-scheduled --port 8788 with tests/dev.vars)
   Other port: HQ_URL=http://127.0.0.1:8790 python3 tests/monitor.py (8791/8792 are the fake apps)"""
import os, json, threading, urllib.request, sys, http.server
FAIL = []
def check(n, c, x=""):
    print(("ok  " if c else "FAIL"), n, "" if c else x)
    if not c: FAIL.append(n)
class App(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        good = self.server.server_port == 8791
        auth = self.headers.get("Authorization") == "Bearer test-token"
        body = {"ok": True, "version": "abc123", "db_ok": True, "db_ms": 12, "bills_today": 4, "sales_today": 820,
                "customer_phone": "9999999999"} if good and auth else ({"ok": True} if good else {"ok": False, "error": "db down"})
        self.send_response(200 if good else 503); self.send_header("Content-Type", "application/json"); self.end_headers()
        self.wfile.write(json.dumps(body).encode())
for p in (8791, 8792):
    threading.Thread(target=http.server.HTTPServer(("127.0.0.1", p), App).serve_forever, daemon=True).start()
B = os.environ.get("HQ_URL", "http://127.0.0.1:8788").rstrip("/")
def call(p, b=None, tok=None):
    r = urllib.request.Request(B + p, data=None if b is None else json.dumps(b).encode(), method="GET" if b is None else "POST",
        headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + tok} if tok else {})})
    try:
        x = urllib.request.urlopen(r); d = x.read(); return x.status, json.loads(d) if d[:1] in (b"{", b"[") else d
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
check("no session -> 401", call("/api/admin/apps")[0] == 401)
check("wrong password", call("/api/admin/login", {"password": "nope"})[0] == 401)
st, L = call("/api/admin/login", {"password": "hq-test-pw"}); T = L.get("token")
check("login", st == 200 and T)
for _ in range(2): urllib.request.urlopen(B + "/__scheduled?cron=*/5+*+*+*+*").read()
st, a = call("/api/admin/apps", tok=T)
A = {x["id"]: x for x in a["apps"]}
check("good app up", A["good"]["last"]["ok"] == 1 and A["good"]["down_since"] is None, A["good"])
check("bad app down after 2 checks", A["bad"]["down_since"] is not None, A["bad"])
check("uptime numbers", A["good"]["uptime"]["d1"]["pct"] == 100 and A["bad"]["uptime"]["d1"]["pct"] == 0)
st, n = call("/api/admin/check-now", {}, T)
st, a = call("/api/admin/apps", tok=T); A = {x["id"]: x for x in a["apps"]}
check("metrics stored", A["good"]["metrics"] and A["good"]["metrics"]["bills_today"] == 4, A["good"]["metrics"])
check("no personal data kept", "customer_phone" not in json.dumps(A["good"]["metrics"]))
st, i = call("/api/admin/incidents", tok=T)
check("one open incident", len(i["incidents"]) == 1 and i["incidents"][0]["app"] == "bad" and not i["incidents"][0]["ended_at"])
st, h = call("/api/admin/history?app=good&days=1", tok=T)
check("history", st == 200 and h["hours"] and h["hours"][0]["n"] >= 3)
st, page = call("/admin")
check("dashboard page", st == 200 and b"One Node HQ" in page)
print("\n%d failure(s)" % len(FAIL)); sys.exit(1 if FAIL else 0)
