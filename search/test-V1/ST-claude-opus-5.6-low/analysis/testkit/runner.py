#!/usr/bin/env python3
"""Black-box runner. Runs INSIDE the lab namespace as an ordinary user.

    runner.py NAME WORKDIR LOGDIR OUT.json

Talks only to the application's own HTTP API (the one its buttons use) and
judges from its answers and from the mock network's own logs.
"""
import json, os, re, signal, subprocess, sys, threading, time
import urllib.request, urllib.parse, urllib.error
from concurrent.futures import ThreadPoolExecutor

NAME, W, LOG, OUT = sys.argv[1:5]
APP = f"{W}/run/{NAME}"; BASE = "http://127.0.0.1:3000"
MAXCHECK = int(os.environ.get("MAXCHECK", "480"))
R = {"name": NAME, "events": [], "tests": {}}
T0 = time.time()
TARGET = "anbar-lab.ir/repo/python/wheels/p"
S = ["salem", "kond", "kheylikond", "naghes", "captcha", "mamnoo", "khata", "filter", "dnsfilter", "onlyhttp", "badcert",
     "wwwonly", "splitdns", "khabar", "jsapp", "refused", "mute", "dead"]


def note(*a):
    line = f"{time.time()-T0:6.1f} " + " ".join(str(x) for x in a); R["events"].append(line[:600]); print(line[:300], flush=True)


def save():
    json.dump(R, open(OUT, "w"), ensure_ascii=False, indent=1)


def http(method, path, body=None, timeout=60, raise_=False):
    data = None if body is None else json.dumps(body).encode()
    q = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json", "Origin": BASE})
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(q, timeout=timeout) as r: raw, code = r.read(), r.status
    except urllib.error.HTTPError as e: raw, code = e.read(), e.code
    except Exception as e:
        return 0, {"error": repr(e)[:200]}
    try: return code, json.loads(raw)
    except ValueError: return code, {"raw": raw[:200].decode("utf8", "replace")}


Q = urllib.parse.quote
dumps = lambda o: json.dumps(o, ensure_ascii=False)


# ------------------------------------------------------------------ adapters
class A:
    """Defaults; `add` may block. rows() returns the app's own site rows."""
    env = {}; sync_steps = False; jobless = False
    def boot(self): pass
    def rows(self): return []
    def check(self, row): pass
    def row(self, host, rows=None):
        bare = host.removeprefix("www.")
        best = None
        for r in rows if rows is not None else self.rows():
            h = str(r.get("host") or r.get("domain") or "").removeprefix("www.")
            if not h and r.get("url"): h = (urllib.parse.urlsplit(r["url"]).hostname or "").removeprefix("www.")
            if h == bare and (best is None or str(r.get("status")) not in ("unverified", "None")): best = r
        return best
    def step(self, job): pass
    def deleted_ok(self): pass


class F51(A):
    def boot(self): http("GET", "/api/status")
    def add(self, u): return http("POST", "/api/sites", {"url": u}, 300)
    def rows(self): return http("GET", "/api/sites?q=-lab")[1].get("sites", [])
    def check(self, r): return http("POST", f"/api/sites/{r['id']}/check", {}, 300)
    def start(self, t): c, d = http("POST", "/api/search", {"term": t, "maxDepth": 8, "maxPages": 300}, 120); return d.get("jobId"), d
    def job(self, j): d = http("GET", f"/api/jobs/{j}")[1].get("job", {}); return d.get("status"), d
    def ctl(self, j, a): return http("POST", f"/api/jobs/{j}", {"action": a})
    def find(self, t): return http("GET", "/api/search?q=" + Q(t))[1]
    def over(self, kind, r, tag=None): return http("POST", "/api/overrides", {"kind": kind, "target": r["host"], "value": tag})


class F52H(A):
    env = {"ROOZANEH_RUNTIME": f"{W}/rt/runtime13", "ROOZANEH_NO_BOOTSTRAP": "1"}
    def boot(self): http("GET", "/api/state")
    def add(self, u): return http("POST", "/api/sites", {"text": u})
    def rows(self): return http("GET", "/api/sites?q=-lab")[1].get("sites") or http("GET", "/api/sites?q=-lab")[1].get("rows", [])
    def check(self, r): return http("PATCH", f"/api/sites/{r['id']}", {"action": "check"})
    def start(self, t): d = http("POST", "/api/jobs", {"term": t})[1]; return d.get("id"), d
    def job(self, j): d = http("GET", "/api/state")[1]; d = next((x for x in walk(d) if isinstance(x, dict) and x.get("id") == j and "term" in x), {}); return d.get("state"), d
    def ctl(self, j, a): return http("PATCH", f"/api/jobs/{j}", {"action": a})
    def find(self, t): return http("GET", "/api/search?q=" + Q(t))[1]
    def over(self, kind, r, tag=None):
        if kind == "mark_working": return http("PATCH", f"/api/sites/{r['id']}", {"action": "working"})
        return http("POST", "/api/results", {"action": "delete" if kind == "delete" else "wrong-tag", "scope": "domain", "target": r["host"], "tag": tag})


class F52M(A):
    env = {"PLAYWRIGHT_BROWSERS_PATH": f"{W}/rt/browsers"}
    def add(self, u): return http("POST", "/api/engine/add", {"url": u}, 90)
    def rows(self): return http("GET", "/api/engine/dashboard?limit=200&q=-lab")[1].get("sites", [])
    def check(self, r): return http("POST", "/api/engine/check", {"url": r["url"]}, 90)
    def start(self, t): d = http("POST", "/api/engine/crawl", {"query": t}, 90)[1]; return d.get("jobId"), d
    def job(self, j): d = http("GET", f"/api/engine/job?id={j}")[1]; d = d.get("job") or d; return d.get("status"), d
    def ctl(self, j, a): return http("POST", f"/api/engine/{a}", {"id": j}, 90)
    def find(self, t): return http("GET", "/api/engine/search?q=" + Q(t))[1]
    def over(self, kind, r, tag=None): return http("POST", "/api/engine/override", {"action": {"mark_working": "manual-working", "wrong_tag": "wrong-tag"}.get(kind, kind), "url": r["url"], "scope": "domain", "tag": tag}, 60)


class O56(A):
    env = {"INTRANET_BROWSER": "", "PLAYWRIGHT_BROWSERS_PATH": f"{W}/rt/browsers"}
    def boot(self): http("GET", "/api/status")
    def add(self, u):
        a = http("POST", "/api/sources", {"url": u}, 120)
        if a[0] == 200: http("POST", "/api/action", {"action": "check", "url": u + "/"}, 90)
        return a
    def rows(self): return http("GET", "/api/sites?q=-lab")[1].get("sites", [])
    def check(self, r): return http("POST", "/api/action", {"action": "check", "url": r["url"]}, 90)
    def start(self, t): d = http("POST", "/api/search", {"term": t}, 90)[1]; return d.get("jobId"), d
    def job(self, j, t="pytorch"): d = http("GET", "/api/search?q=" + Q(self.term))[1].get("job") or {}; return d.get("status"), d
    def ctl(self, j, a): return http("POST", "/api/job", {"id": j, "action": a})
    def find(self, t): return http("GET", "/api/search?q=" + Q(t))[1]
    def over(self, kind, r, tag=None): return http("POST", "/api/action", {"action": kind, "scope": "domain", "target": r["url"], "tag": tag}, 60)


class O56Max(A):
    P = "/api/engine"; env = {"PEYDA_RUNTIME": f"{W}/rt/runtime12", "PEYDA_PYTHON": f"{W}/rt/runtime12/python/bin/python3"}
    def add(self, u): return http("POST", self.P + "/sources", {"url": u, "kind": "url"})
    def rows(self): return http("GET", self.P + "/sites?q=-lab")[1].get("sites", [])
    def check(self, r): return http("POST", f"{self.P}/sites/{r['id']}/check", {})
    def start(self, t): d = http("POST", self.P + "/jobs", {"term": t})[1]; return d.get("id"), d
    def job(self, j): d = next((x for x in http("GET", self.P + "/jobs")[1].get("jobs", []) if x.get("id") == j), {}); return d.get("state") or d.get("status"), d
    def ctl(self, j, a): return http("POST", f"{self.P}/jobs/{j}/{a}", {})
    def find(self, t): return http("GET", self.P + "/search?q=" + Q(t))[1]
    def over(self, kind, r, tag=None):
        if kind == "mark_working": return http("POST", f"{self.P}/sites/{r['id']}/mark-working", {})
        return http("POST", self.P + ("/delete" if kind == "delete" else "/wrong-tag"), {"scope": "domain", "url": r["url"], "tag": tag})


class O56Max3(O56Max):
    env = {"ROZANEH_RUNTIME": f"{W}/rt/runtime"}
    def add(self, u): return http("POST", self.P + "/sources", {"urls": [u]})
    def over(self, kind, r, tag=None):
        if kind == "mark_working": return http("POST", f"{self.P}/sites/{r['id']}/working", {"value": True})
        host = r.get("host") or urllib.parse.urlsplit(r["url"]).hostname
        return http("POST", self.P + ("/delete" if kind == "delete" else "/wrong-tag"), {"scope": "domain", "target": host, "tag": tag})


class O56Max4(A):
    def e(self, m, p, b=None, **q): return http(m, "/api/engine?" + urllib.parse.urlencode({"path": p, **q}), b)
    def add(self, u): return self.e("POST", "/sources", {"text": u, "kind": "site"})
    def rows(self): return self.e("GET", "/sites", q="-lab")[1].get("sites") or self.e("GET", "/sites", q="-lab")[1].get("rows", [])
    def check(self, r): return self.e("POST", f"/sites/{r['id']}/check", {})
    def start(self, t): d = self.e("POST", "/search", {"term": t})[1]; return d.get("id"), d
    def job(self, j): d = self.e("GET", "/searches")[1]; d = next((x for x in d if isinstance(x, dict) and x.get("id") == j), {}) if isinstance(d, list) else {}; return d.get("state"), d
    def ctl(self, j, a): return self.e("POST", f"/search/{j}/{a}", {})
    def find(self, t): return self.e("GET", "/search", q=t)[1]
    def over(self, kind, r, tag=None): return self.e("POST", "/overrides", {"kind": "working" if kind == "mark_working" else kind, "scope": "domain", "target": r["host"], "tag": tag or ""})


class XH(A):
    P = "/api/engine"
    def add(self, u): return http("POST", self.P + "/sites", {"urls": u})
    def rows(self): return http("GET", self.P + "/sites?q=-lab")[1].get("sites") or http("GET", self.P + "/sites?q=-lab")[1].get("rows", [])
    def check(self, r): return http("POST", self.P + "/check", {"host": r["host"]})
    def start(self, t): d = http("POST", self.P + "/deep", {"q": t})[1]; return d.get("job"), d
    def job(self, j): d = next((x for x in http("GET", self.P + "/state")[1].get("jobs", []) if x.get("id") == j), {}); return d.get("status"), d
    def ctl(self, j, a): return http("POST", self.P + "/job", {"id": j, "action": a})
    def find(self, t): return http("GET", self.P + "/search?q=" + Q(t))[1]
    def over(self, kind, r, tag=None): return http("POST", self.P + "/override", {"action": self.names.get(kind, kind), "host": r["host"], "tag": tag})
    names = {"mark_working": "working", "wrong_tag": "wrong-tag"}


class G38(A):
    def add(self, u): return http("POST", "/api/sites", {"url": u}, 300)
    def rows(self): return http("GET", "/api/sites?status=all&search=-lab")[1].get("sites", [])
    def check(self, r): return http("POST", "/api/verify", {"target": r.get("domain")}, 300)
    def start(self, t): self.t = t; d = http("POST", "/api/crawl", {"action": "start", "query": t, "maxDepth": 8, "maxPages": 300}, 200)[1]; return t, d
    def job(self, j): d = http("POST", "/api/crawl", {"action": "step", "query": j, "maxDepth": 8, "maxPages": 300}, 200)[1]; return d.get("status"), d
    def ctl(self, j, a): return http("POST", "/api/crawl", {"action": a, "query": j, "maxDepth": 8, "maxPages": 300}, 200)
    def find(self, t):
        c, d = http("GET", "/api/search?q=" + Q(t)); return d if c == 200 else http("POST", "/api/search", {"query": t, "q": t})[1]
    def over(self, kind, r, tag=None): return http("POST", "/api/overrides", {"overrideType": kind, "domain": r["domain"], "value": tag or ""})


class G4(A):
    def p(self, **b): return http("POST", "/api/engine", b, 200)
    def add(self, u): return self.p(action="add-source", url=u, urls=[u])
    def rows(self): return http("GET", "/api/engine?action=list-sites&filter=-lab&limit=80")[1].get("sites", [])
    def check(self, r): return self.p(action="verify-now", url=r["url"])
    def start(self, t): d = self.p(action="crawl-start", query=t, max_depth=8, max_pages=300)[1]; j = next((x for x in walk(d) if isinstance(x, dict) and (x.get("job_id") or x.get("id"))), {}); return j.get("job_id") or j.get("id"), d
    def job(self, j):
        d = self.p(action="crawl-step", job_id=j, step_budget=4)[1]; x = next((x for x in walk(d) if isinstance(x, dict) and x.get("status") and (x.get("job_id") or x.get("id"))), {}); return x.get("status"), d
    def ctl(self, j, a): return self.p(action="crawl-control", job_id=j, status={"pause": "paused", "resume": "running"}[a])
    def find(self, t): return http("GET", "/api/engine?action=search&q=" + Q(t))[1]
    def over(self, kind, r, tag=None): return self.p(action="override", override_type=kind, url=r["url"], scope_type="domain", tag_value=tag or "")


class Ink(A):
    def add(self, u):
        a = http("POST", "/api/sites", {"url": u}); i = (a[1].get("site") or {}).get("id")
        if i: http("POST", f"/api/sites/{i}/check", {}, 300)
        return a
    def rows(self): return http("GET", "/api/sites?pageSize=100&q=-lab")[1].get("sites", [])
    def check(self, r): return http("POST", f"/api/sites/{r['id']}/check", {}, 300)
    def start(self, t): d = http("POST", "/api/crawl", {"term": t, "maxDepth": 8, "maxPages": 300}, 90)[1]; return d.get("jobId"), d
    def job(self, j): d = http("GET", f"/api/crawl/{j}")[1]; return (d.get("job") or {}).get("status"), d
    def ctl(self, j, a): return http("PATCH", f"/api/crawl/{j}", {"action": a})
    def find(self, t): return http("GET", "/api/search?q=" + Q(t))[1]
    def over(self, kind, r, tag=None):
        if kind == "delete": return http("DELETE", f"/api/sites/{r['id']}")
        return http("POST", f"/api/sites/{r['id']}/override", {"action": kind, "tagNorm": tag, "scope": "domain"})


class Mis(A):
    # Shipped without canaries the gate stays locked for ever; configured here so that the engine can be tested at all.
    env = {"INTERNATIONAL_CANARY_URLS": "https://www.openbsd.org/,https://www.gnu.org/", "DOMESTIC_CONTROL_URL": "https://www.aparat.com/"}
    jobless = True
    def add(self, u): return http("POST", "/api/sites", {"url": u}, 200)
    def rows(self): return http("GET", "/api/dashboard")[1].get("sites", [])
    def check(self, r): return http("POST", "/api/sites/check", {"url": r["url"]}, 200)
    def start(self, t):
        def go(): self.last = http("POST", "/api/search", {"query": t, "depth": 8, "pageLimit": 300}, 200)
        self.last = None; self.th = threading.Thread(target=go); self.th.start(); return 1, {}
    def job(self, j): return ("running", {}) if self.last is None else ("done", self.last[1])
    def ctl(self, j, a):
        jobs = http("GET", "/api/dashboard")[1].get("jobs", []); return http("POST", "/api/jobs", {"action": a, "id": jobs[0]["id"] if jobs else 1})
    def find(self, t): return http("POST", "/api/search", {"query": t, "depth": 8, "pageLimit": 300}, 200)[1]
    def over(self, kind, r, tag=None): return http("POST", "/api/sites/override", {"action": {"mark_working": "manual-working", "wrong_tag": "wrong-tag"}.get(kind, kind), "url": r["url"], "domain": r["domain"], "tag": tag})


class Muse(A):
    def boot(self): http("GET", "/api/sites")
    def add(self, u):
        a = http("POST", "/api/sites", {"url": u}); i = (a[1].get("site") or {}).get("id")
        if i: http("PATCH", f"/api/sites/{i}", {"action": "check"}, 300)
        return a
    def rows(self): return http("GET", "/api/sites?limit=500&q=-lab")[1].get("sites", [])
    def check(self, r): return http("PATCH", f"/api/sites/{r['id']}", {"action": "check"}, 300)
    def start(self, t): d = http("POST", "/api/search", {"term": t, "depth": 8, "pageLimit": 300})[1]; self.j = d.get("jobId"); return self.j, d
    def job(self, j): d = http("GET", f"/api/search/{j}")[1].get("job", {}); return d.get("status"), d
    def ctl(self, j, a): return http("PATCH", f"/api/search/{j}", {"action": a})
    def find(self, t):
        j, d = self.start(t); end = time.time() + 60
        while time.time() < end:
            s, d = self.job(j)
            if s not in ("running", "queued", None): break
            time.sleep(.3)
        return d
    def over(self, kind, r, tag=None): return http("PATCH", f"/api/sites/{r['id']}", {"action": {"mark_working": "mark-working", "wrong_tag": "wrong-tag"}.get(kind, kind), "keyword": tag})


ADAPT = {"f51max": F51, "f52high": F52H, "o56max2": F52H, "f52max": F52M, "o56": O56, "son56": O56, "o56max": O56Max, "o56max3": O56Max3,
         "o56max4": O56Max4, "o56xhigh": XH, "g38": G38, "g4": G4, "ink": Ink, "mis": Mis, "muse": Muse}


def walk(o):
    yield o
    if isinstance(o, dict):
        for v in o.values(): yield from walk(v)
    elif isinstance(o, list):
        for v in o: yield from walk(v)


def has_flag(row, *names):
    for k, v in row.items():
        if k in ("reason", "statusReason", "status_reason"): continue
        if any(n in k.lower() for n in names) and v is True or any(n in k.lower() for n in names) and v == 1: return True
        if k.lower() in ("flags", "tags", "health_flags", "healthflags", "labels") and any(n in dumps(v) for n in names): return True
    return any(n in str(row.get("reason") or row.get("status_reason") or "") for n in names if ord(n[0]) > 1000)


# ------------------------------------------------------------------ processes
MY = {os.getpid()}
def foreign_pids():
    me = os.readlink("/proc/self/ns/net"); out = []
    for p in filter(str.isdigit, os.listdir("/proc")):
        try:
            if os.readlink(f"/proc/{p}/ns/net") != me or int(p) in MY: continue
            cmd = open(f"/proc/{p}/cmdline", "rb").read().decode("utf8", "replace")
        except OSError: continue
        if "mockworld" in cmd or "sniff.py" in cmd or "postgres" in cmd or "runner.py" in cmd or not cmd: continue
        out.append(int(p))
    return out


peak = [0, 0]
def sampler():
    while True:
        total = 0; n = 0
        for p in foreign_pids():
            try: total += int(re.search(r"^Pss:\s+(\d+)", open(f"/proc/{p}/smaps_rollup").read(), re.M)[1]); n += 1
            except (OSError, TypeError): pass
        if total > peak[0]: peak[:] = [total, n]
        R["ram_last_mb"] = total // 1024; R["ram_peak_mb"] = peak[0] // 1024; time.sleep(6)


def env():
    home = f"{LOG}/home"; os.makedirs(home, exist_ok=True)
    return {"PATH": f"{W}/rt/venv/bin:/usr/local/bin:/usr/bin:/bin", "HOME": home, "LANG": "C.UTF-8", "NODE_ENV": "production", "NEXT_TELEMETRY_DISABLED": "1",
            "NODE_EXTRA_CA_CERTS": f"{W}/certs/ca.crt", "SSL_CERT_FILE": "/etc/ssl/certs/ca-certificates.crt", "PLAYWRIGHT_BROWSERS_PATH": f"{W}/rt/browsers",
            "DATABASE_URL": "postgresql://postgres:postgres@127.0.0.1:5432/app", "PORT": "3000", "HOSTNAME": "127.0.0.1", **ad.env}


def launch():
    log = open(f"{LOG}/app.log", "a"); t = time.time()
    subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"], cwd=APP, env=env(), stdout=log, stderr=log, stdin=subprocess.DEVNULL, start_new_session=True)
    while time.time() - t < 90:
        c, d = http("GET", "/api/health", timeout=10)
        if c == 200: break
        time.sleep(.3)
    R["health"] = [c, d]; ad.boot(); return round(time.time() - t, 1), c == 200


def kill_app():
    for _ in range(3):
        for p in foreign_pids():
            try: os.kill(p, signal.SIGKILL)
            except OSError: pass
        time.sleep(1)


def weblog(since=0, host=None):
    try: rows = [json.loads(x) for x in open(f"{LOG}/web.jsonl")]
    except OSError: return []
    return [r for r in rows if r["t"] >= since and "path" in r and (not host or r["host"].endswith(host))]


# ------------------------------------------------------------------ the flow
def verification():
    def add(s):
        end = time.time() + 120
        while True:
            c, d = ad.add(f"https://{s}-lab.ir")
            if c in (200, 201, 202) and d.get("ok") is not False or time.time() > end: break
            time.sleep(5)
        note("add", s, c, dumps(d)[:160])
    t = time.time(); first = {}
    with ThreadPoolExecutor(6) as ex: futures = [ex.submit(add, s) for s in S]
    R["added_after"] = round(time.time() - t, 1)
    seen = {}; asked = set()
    while time.time() - t < MAXCHECK:
        rows = ad.rows()      # one request per round: some apps start a Python process for each
        for s in S:
            r = ad.row(f"{s}-lab.ir", rows); st = r and str(r.get("status"))
            if st and st not in ("unverified", "None", "checking", "pending", "new"):
                if s not in seen or seen[s]["status"] != st: note("status", s, st, str(r.get("reason") or r.get("status_reason") or "")[:140])
                seen[s] = {"status": st, "after_s": round(time.time() - t, 1) if s not in seen else seen[s]["after_s"], "slow": has_flag(r, "slow", "کند"),
                           "incomplete": has_flag(r, "incomplete", "ناقص"), "reason": str(r.get("reason") or r.get("statusReason") or r.get("status_reason") or r.get("lastReason") or "")[:220], "raw": dumps(r)[:700]}
        if len(seen) == len(S): break
        if time.time() - t > 160:
            for s in S:
                if s not in seen and s not in asked:
                    asked.add(s); r = ad.row(f"{s}-lab.ir", rows)
                    if r: threading.Thread(target=ad.check, args=(r,), daemon=True).start()
        time.sleep(3)
    for s in S: seen.setdefault(s, {"status": "no-verdict"})
    R["sites"] = seen; R["verify_seconds"] = round(time.time() - t, 1)
    good = {"salem": "working", "kond": "working", "kheylikond": "working", "naghes": "working", "captcha": "unknown", "mamnoo": "unknown", "khata": "unknown", "filter": "filtered", "dnsfilter": "filtered",
            "onlyhttp": "working", "badcert": "working", "wwwonly": "working", "splitdns": "working", "khabar": "working", "jsapp": "working", "refused": "unreachable", "dead": "unreachable", "mute": "unknown|unreachable"}
    for s, want in good.items(): R["tests"]["verify:" + s] = {"pass": seen[s]["status"] in want.split("|"), "got": seen[s]["status"], "want": want}
    R["tests"]["tag:slow"] = {"pass": bool(seen["kond"].get("slow"))}; R["tests"]["tag:incomplete"] = {"pass": bool(seen["naghes"].get("incomplete"))}


def wait_found(term, needle, limit, job):
    t = time.time(); last = None
    while time.time() - t < limit:
        st, d = ad.job(job)
        if st != last: note("job", term, st, dumps(d)[:260]); last = st
        if ad.jobless and st == "running": time.sleep(1); continue
        if needle in dumps(ad.find(term) if not ad.jobless else d): return round(time.time() - t, 1), st
        if st in ("done", "finished", "completed", "stopped", "failed", "exhausted", "found") and time.time() - t > 20 and last == st:
            time.sleep(2)
            if needle in dumps(ad.find(term)): return round(time.time() - t, 1), st
            return None, st
        time.sleep(1.5)
    return None, last


def crawl():
    ad.term = "pytorch"; t = time.time(); job, d = ad.start("pytorch"); note("start pytorch", job, dumps(d)[:200])
    took, st = wait_found("pytorch", TARGET, 200, job)
    R["tests"]["deep:pytorch"] = {"pass": took is not None, "seconds": took, "job_state": st}
    time.sleep(4); t = time.time(); answer = ad.find("pytorch"); dt = time.time() - t; time.sleep(3)
    R["tests"]["again:local"] = {"pass": TARGET in dumps(answer) and not weblog(t, "anbar-lab.ir"), "seconds": round(dt, 2), "new_requests": len(weblog(t, "anbar-lab.ir"))}
    R["pytorch_answer"] = dumps(answer)[:1500]


def persian():
    ad.term = "کتابخانه ملی"; job, d = ad.start("کتابخانه ملی"); note("start fa", job, dumps(d)[:160])
    took, st = wait_found("کتابخانه ملی", "farsi-lab.ir/ketab", 150 if os.environ.get("ONLY") else 80, job)
    out = {}
    for label, q in {"persian+zwnj": "کتابخانه\u200cی ملی", "arabic letters": "\u0643تابخانه\u200c\u064a مل\u064a", "space for zwnj": "نسخه های خطی", "zwnj": "نسخه\u200cهای خطی", "plain": "کتابخانه ی ملی"}.items():
        ad.term = q; out[label] = "farsi-lab.ir/ketab" in dumps(ad.find(q))
    R["tests"]["persian:variants"] = {"pass": all(out.values()), "detail": out, "crawl_seconds": took}


def persian_only():
    """Focused retest on a fresh database, for apps whose first job still held the crawler."""
    end = time.time() + 100
    while time.time() < end and ad.add("https://farsi-lab.ir")[0] not in (200, 201, 202): time.sleep(4)
    time.sleep(10); persian()


def extra():
    """Fresh database: a site on a private national-network address, then pause / kill -9 / resume in mid-crawl."""
    end = time.time() + 100
    while time.time() < end and ad.add("https://dakheli-lab.ir")[0] not in (200, 201, 202): time.sleep(4)
    resume(); end = time.time() + 150; r = None
    while time.time() < end:
        r = ad.row("dakheli-lab.ir")
        if r and r.get("status") not in ("unverified", None): break
        time.sleep(3)
    R["tests"]["private-ip site is not called dead"] = {"pass": bool(r) and r.get("status") != "unreachable", "got": r and r.get("status"), "reason": dumps(r)[:400]}


def resume():
    ad.term = "zzqqxx"; t = time.time(); job, d = ad.start("zzqqxx"); note("start zz", job, dumps(d)[:160])
    http_hosts = lambda since: [r["host"] + r["path"] for r in weblog(since) if "-lab.ir" in r["host"] and "robots" not in r["path"]]
    end = time.time() + 60
    while time.time() < end and len(http_hosts(t)) < 4:
        if ad.sync_steps or NAME in ("g38", "g4"): ad.job(job)
        time.sleep(.25)
    p = ad.ctl(job, "pause"); note("pause", p[0], dumps(p[1])[:160]); time.sleep(6); mark = time.time(); before = set(http_hosts(t)); time.sleep(6)
    quiet = len([r for r in weblog(mark) if r["host"].startswith("khabar")]); st, _ = ad.job(job) if NAME not in ("g38", "g4") else ("?", 0)
    note("paused state", st, "fetched", len(before), "requests while paused", quiet)
    kill_app(); R["restart"] = launch(); time.sleep(3); t2 = time.time()
    for _ in range(12):
        c = ad.ctl(job, "resume")
        if c[0] == 200: break
        time.sleep(5)
    note("resume", c[0], dumps(c[1])[:160]); end = time.time() + 60; st = None
    while time.time() < end:
        st, d = ad.job(job)
        if st in ("done", "finished", "completed", "exhausted", "stopped", "failed"): break
        time.sleep(1.5)
    after = http_hosts(t2); khabar = lambda xs: {x for x in xs if "khabar-lab.ir/n/" in x}
    R["tests"]["resume"] = {"pass": quiet == 0 and c[0] == 200 and not ad.jobless and (len(set(after) - before) > 0 or len(khabar(before)) >= 12), "before": len(before), "while_paused": quiet, "after_new": len(set(after) - before),
                            "refetched": len(khabar(after) & khabar(before)), "final_state": st, "news_total": len(khabar(before) | khabar(after))}


def overrides():
    dead, ref, kh = ad.row("dead-lab.ir"), ad.row("refused-lab.ir"), ad.row("khabar-lab.ir"); out = {}
    if not (dead and ref and kh): R["tests"]["overrides"] = {"pass": False, "detail": "site rows missing"}; return
    out["mark"] = ad.over("mark_working", dead)[0]; out["delete"] = ad.over("delete", ref)[0]
    tags = kh.get("tags") or []; name = lambda x: x if isinstance(x, str) else (x.get("norm") or x.get("tag") or x.get("name") or "")
    tag = next((name(x) for x in tags if name(x) and name(x) not in ("کند", "ناقص", "slow", "incomplete")), None)
    if tag: out["wrong_tag"] = [tag, ad.over("wrong_tag", kh, tag)[0]]
    def bg(): ad.check(dead)
    th = threading.Thread(target=bg, daemon=True); th.start(); ad.check(kh); ad.check(ref); th.join(100); time.sleep(15)
    ad.add("https://refused-lab.ir"); time.sleep(3)
    kill_app(); launch(); time.sleep(5)
    dead, ref, kh = ad.row("dead-lab.ir"), ad.row("refused-lab.ir"), ad.row("khabar-lab.ir")
    out["dead_after"] = dead and [dead.get("status"), dumps(dead)[:300]]; out["refused_after"] = ref and ref.get("status"); out["tags_after"] = [name(x) for x in (kh or {}).get("tags") or []]
    manual = dead and (dead.get("status") == "working" or any(("anual" in k or "marked" in k.lower()) and v for k, v in dead.items()))
    R["tests"]["override:mark_working"] = {"pass": bool(manual), "detail": out["dead_after"]}
    R["tests"]["override:delete"] = {"pass": ref is None, "detail": out["refused_after"]}
    R["tests"]["override:wrong_tag"] = {"pass": bool(tag) and tag not in out["tags_after"], "detail": [tag, out["tags_after"], "no tag to test" if not tag else ""]}
    R["override_detail"] = out


def foreign():
    try: rows = [json.loads(x) for x in open(f"{LOG}/foreign.jsonl")]
    except OSError: rows = []
    rows = [r for r in rows if r["t"] >= R["app_start"] and r["dst"] not in ("5.160.99.99",) and not r["dst"].startswith(("10.10.34.", "224.", "239."))]
    s = sorted({(r["dst"], r["port"], r["proto"], r["dns"]) for r in rows}); R["foreign"] = s
    dns = [x for x in s if x[1] == 53]; known = ("8.8.", "1.1.1.1", "1.0.0.1", "9.9.9.9", "208.67.", "142.250.", "172.217.")
    try: names = sorted({json.loads(x)["name"] for x in open(f"{LOG}/dns.jsonl") if json.loads(x)["t"] >= R["app_start"]})
    except OSError: names = []
    R["foreign_names_asked"] = [n for n in names if not n.endswith(".ir") and not n.endswith("arpa")][:60]
    R["tests"]["egress:no_google_or_foreign_dns"] = {"pass": not dns and not any(x[0].startswith(known) for x in s) and not any("google" in n for n in names), "contacts": s[:30]}


if __name__ == "__main__":
    ad = ADAPT[NAME](); threading.Thread(target=sampler, daemon=True).start()
    R["app_start"] = time.time(); R["start_seconds"], ok = launch(); R["tests"]["starts"] = {"pass": ok}; note("started", R["start_seconds"], R["health"]); save()
    for step in (extra,) if os.environ.get("ONLY") == "extra" else (persian_only,) if os.environ.get("ONLY") == "persian" else (verification, crawl, persian, resume, overrides, foreign):
        try: step()
        except Exception as e:
            import traceback; note("HARNESS", step.__name__, traceback.format_exc()[-500:]); R["tests"][step.__name__] = {"pass": False, "harness_error": repr(e)[:200]}
        save()
    note("finished", {k: v["pass"] for k, v in R["tests"].items()}); save()
