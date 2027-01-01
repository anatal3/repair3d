"""One thin adapter per implementation: only its public HTTP API (the one its own UI uses)."""
import json, os, re, time, urllib.error, urllib.parse, urllib.request

BASE = "http://127.0.0.1:3000"
RT = "/tmp/work/rt"


def call(method, path, body=None, timeout=60, base=BASE):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method, headers={
        "content-type": "application/json", "origin": BASE, "sec-fetch-site": "same-origin"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw, code = r.read().decode("utf8", "replace"), r.status
    except urllib.error.HTTPError as e:
        raw, code = e.read().decode("utf8", "replace"), e.code
    except Exception as e:  # noqa: BLE001
        return 0, {"_error": repr(e)[:200]}
    try:
        return code, json.loads(raw)
    except ValueError:
        return code, {"_raw": raw[:300]}


def q(s):
    return urllib.parse.quote(s, safe="")


def rows_of(data):
    """First list of dicts that looks like sites."""
    if isinstance(data, list):
        return [x for x in data if isinstance(x, dict)]
    if isinstance(data, dict):
        for k in ("sites", "rows", "items", "results"):
            if isinstance(data.get(k), list):
                return [x for x in data[k] if isinstance(x, dict)]
    return []


def flag(row, word, fa):
    """True when the row carries the tag `slow` / `incomplete` in any of the shapes used."""
    def walk(x, key=""):
        if isinstance(x, dict):
            return any((k.lower().replace("is_", "").replace("is", "") == word and v not in (False, 0, None, "", "0")) or walk(v, k) for k, v in x.items())
        if isinstance(x, list):
            return any(walk(v, key) for v in x)
        return isinstance(x, str) and bool(re.search(rf"(^|[,#\s\[\"]){word}($|[,\s\]\"])", x)) and key.lower() not in ("reason", "html", "statusreason", "status_reason", "title")
    return walk(row) or (fa in str(row.get("reason") or row.get("status_reason") or row.get("statusReason") or ""))


class App:
    pg, push, env, boot = False, False, {}, 60
    bits = {"slow": "slow", "incomplete": "incomplete"}

    def __init__(self, root, home):
        self.root, self.home = root, home

    def environment(self):
        return {}

    def setup(self, sh):
        pass

    def open_check(self):
        """(allowed, raw) according to the app itself."""
        return True, {}

    def site(self, name):
        """Exact host match: "filtr.ir" must not pick up nimfiltr.ir."""
        for r in self.sites(name):
            for k in ("host", "domain", "url", "root"):
                v = re.sub(r"^[a-z]+://", "", str(r.get(k) or "").lower()).split("/")[0].split(":")[0]
                if v in (name, "www." + name):
                    return r
        return None

    def status(self, r):
        return str(r.get("status") or r.get("effectiveStatus"))

    def tags(self, r):
        return [t if isinstance(t, str) else (t.get("name") or t.get("tag") or t.get("word") or t.get("keyword") or "") for t in (r.get("tags") or [])]

    def add_dir(self, url):
        return self.add(url)

    def post_restart(self):
        pass


class F51(App):
    pg = push = True
    def open_check(self):
        c, d = call("GET", "/api/status"); s = json.dumps(d); return '"international":false' in s.replace(" ", "") or '"shutdown"' in s, d
    def sites(self, n): return rows_of(call("GET", f"/api/sites?q={q(n)}")[1])
    def add(self, u): return call("POST", "/api/sites", {"url": u}, 400)
    def check(self, n): return call("POST", f"/api/sites/{self.site(n)['id']}/check", {}, 400)
    def deep(self, t): return call("POST", "/api/search", {"term": t}, 300)[1].get("jobId")
    def job(self, i): return call("GET", f"/api/jobs/{i}")[1]
    def jobact(self, i, a): return call("POST", f"/api/jobs/{i}", {"action": a})
    def search(self, t): return call("GET", f"/api/search?q={q(t)}")[1]
    def delete(self, n): return call("POST", "/api/overrides", {"kind": "delete", "target": n})
    def wrong(self, n, t): return call("POST", "/api/overrides", {"kind": "wrong_tag", "target": n, "value": t})
    def mark(self, n): return call("POST", "/api/overrides", {"kind": "mark_working", "target": n})
    def add_dir(self, u): return call("POST", "/api/sources", {"url": u, "kind": "directory"}, 300)


class F52H(App):
    def environment(self):
        return {"ROOZANEH_HOME": self.home + "/rooz", "ROOZANEH_RUNTIME": RT, "ROOZANEH_NO_BOOTSTRAP": "1", "ROOZANEH_ENGINE": self.root + "/engine"}
    def open_check(self):
        c, d = call("GET", "/api/state"); return '"shutdown"' in json.dumps(d), d
    def sites(self, n): return rows_of(call("GET", f"/api/sites?q={q(n)}")[1])
    def add(self, u): return call("POST", "/api/sites", {"text": u})
    def add_dir(self, u): return call("POST", "/api/sites", {"text": u, "directory": True})
    def check(self, n): return call("PATCH", f"/api/sites/{self.site(n)['id']}", {"action": "check"})
    def deep(self, t): return call("POST", "/api/jobs", {"term": t})[1].get("id")
    def job(self, i): return call("GET", "/api/state")[1]
    def jobact(self, i, a): return call("PATCH", f"/api/jobs/{i}", {"action": a})
    def search(self, t): return call("GET", f"/api/search?q={q(t)}")[1]
    def delete(self, n): return call("POST", "/api/results", {"action": "delete", "scope": "domain", "target": n})
    def wrong(self, n, t): return call("POST", "/api/results", {"action": "wrong-tag", "scope": "domain", "target": n, "tag": t})
    def mark(self, n): return call("PATCH", f"/api/sites/{self.site(n)['id']}", {"action": "working"})


class F52M(App):
    pg = push = True
    def open_check(self):
        c, d = call("POST", "/api/engine/gate", {}); return '"canWrite":true' in json.dumps(d).replace(" ", ""), d
    def sites(self, n): return rows_of(call("GET", f"/api/engine/dashboard?q={q(n)}")[1])
    def add(self, u): return call("POST", "/api/engine/add", {"url": u}, 120)
    def check(self, n): return call("POST", "/api/engine/check", {"url": self.site(n)["url"]}, 120)
    def deep(self, t): return call("POST", "/api/engine/crawl", {"query": t}, 120)[1].get("jobId")
    def job(self, i): return call("GET", f"/api/engine/job?id={i}")[1]
    def jobact(self, i, a): return call("POST", f"/api/engine/{a}", {"id": i}, 120)
    def search(self, t): return call("GET", f"/api/engine/search?q={q(t)}")[1]
    def over(self, n, a, t=None): return call("POST", "/api/engine/override", {"url": self.site(n)["url"], "action": a, "scope": "domain", "tag": t}, 90)
    def delete(self, n): return self.over(n, "delete")
    def wrong(self, n, t): return self.over(n, "wrong-tag", t)
    def mark(self, n): return self.over(n, "manual-working")


class O56(App):
    pg = push = True
    def open_check(self):
        c, d = call("GET", "/api/status"); return '"connected":false' in json.dumps(d).replace(" ", ""), d
    def sites(self, n): return rows_of(call("GET", f"/api/sites?q={q(n)}")[1])
    def add(self, u): return call("POST", "/api/sources", {"url": u, "kind": "site"}, 120)
    def add_dir(self, u): return call("POST", "/api/sources", {"url": u, "kind": "directory"}, 120)
    def check(self, n): return call("POST", "/api/action", {"action": "check", "url": self.site(n)["url"]}, 60)
    def deep(self, t): return call("POST", "/api/search", {"term": t}, 120)[1].get("jobId")
    def job(self, i): return call("GET", f"/api/search?q={q(self.term)}")[1].get("job") or {}
    def jobact(self, i, a):
        return call("POST", "/api/job", {"id": i, "action": a})
    def search(self, t): return call("GET", f"/api/search?q={q(t)}")[1]
    def over(self, a, n, t=None): return call("POST", "/api/action", {"action": a, "scope": "domain", "target": n, "tag": t})
    def delete(self, n): return self.over("delete", n)
    def wrong(self, n, t): return self.over("wrong_tag", n, t)
    def mark(self, n): return self.over("mark_working", n)


class O56M1(App):
    def environment(self):
        return {"PEYDA_HOME": self.home + "/peyda", "PEYDA_RUNTIME": RT, "PEYDA_PYTHON": RT + "/python/bin/python3", "PEYDA_ENGINE_DIR": self.root + "/engine"}
    def e(self, m, p, b=None): return call(m, self.prefix + p, b)
    prefix = "/api/engine"
    def open_check(self):
        c, d = self.e("GET", "/status"); return '"shutdown"' in json.dumps(d), d
    def sites(self, n): return rows_of(self.e("GET", f"/sites?q={q(n)}")[1])
    def add(self, u): return self.e("POST", "/sources", {"url": u, "kind": "url"})
    def add_dir(self, u): return self.e("POST", "/sources", {"url": u, "kind": "directory"})
    def check(self, n): return self.e("POST", f"/sites/{self.site(n)['id']}/check", {})
    def deep(self, t): return self.e("POST", "/jobs", {"term": t})[1].get("id")
    def job(self, i): return next((j for j in self.e("GET", "/jobs")[1].get("jobs", []) if j.get("id") == i), {})
    def jobact(self, i, a): return self.e("POST", f"/jobs/{i}/{a}", {})
    def search(self, t): return self.e("GET", f"/search?q={q(t)}")[1]
    def delete(self, n): return self.e("POST", "/delete", {"scope": "domain", "url": f"http://{n}/"})
    def wrong(self, n, t): return self.e("POST", "/wrong-tag", {"scope": "domain", "url": f"http://{n}/", "tag": t})
    def mark(self, n): return self.e("POST", f"/sites/{self.site(n)['id']}/mark-working", {})


class O56M3(App):
    def environment(self):
        return {"ROZANEH_DATA": self.home + "/roz", "ROZANEH_RUNTIME": RT, "ROZANEH_PYTHON": RT + "/python/bin/python3", "ROZANEH_APP": self.root}
    def e(self, m, p, b=None): return call(m, "/api/engine" + p, b, 100)
    def open_check(self):
        c, d = self.e("GET", "/status"); return '"shutdown"' in json.dumps(d), d
    def sites(self, n): return rows_of(self.e("GET", f"/sites?q={q(n)}")[1])
    def add(self, u): return self.e("POST", "/sources", {"urls": [u], "directory": False})
    def add_dir(self, u): return self.e("POST", "/sources", {"urls": [u], "directory": True})
    def check(self, n): return self.e("POST", f"/sites/{self.site(n)['id']}/check", {})
    def deep(self, t): return self.e("POST", "/jobs", {"term": t})[1].get("id")
    def job(self, i): return self.e("GET", f"/jobs/{i}")[1]
    def jobact(self, i, a): return self.e("POST", f"/jobs/{i}/{a}", {})
    def search(self, t): return self.e("GET", f"/search?q={q(t)}")[1]
    def delete(self, n): return self.e("POST", "/delete", {"scope": "domain", "target": n})
    def wrong(self, n, t): return self.e("POST", "/wrong-tag", {"scope": "domain", "target": n, "tag": t})
    def mark(self, n): return self.e("POST", f"/sites/{self.site(n)['id']}/working", {"value": True})


class O56M4(App):
    def setup(self, sh): sh(f"ln -sfn {RT} {self.root}/.runtime")
    def environment(self):
        return {"ROZANEH_DATA": self.home + "/roz4", "ROZANEH_HOME": self.root, "XDG_RUNTIME_DIR": self.home}
    def e(self, m, p, b=None):
        path, _, qs = p.partition("?")
        return call(m, f"/api/engine?path={q(path)}" + ("&" + qs if qs else ""), b, 60)
    def open_check(self):
        c, d = self.e("GET", "/status"); return '"state":"domestic"' in json.dumps(d).replace(" ", ""), d
    def sites(self, n): return rows_of(self.e("GET", f"/sites?q={q(n)}")[1])
    def add(self, u): return self.e("POST", "/sources", {"text": u, "kind": "site"})
    def add_dir(self, u): return self.e("POST", "/sources", {"text": u, "kind": "directory"})
    def check(self, n): return self.e("POST", f"/sites/{self.site(n)['id']}/check", {})
    def deep(self, t): return self.e("POST", "/search", {"term": t})[1].get("id")
    def job(self, i):
        d = self.e("GET", "/searches")[1]
        return next((j for j in (d if isinstance(d, list) else d.get("rows", [])) if j.get("id") == i), d)
    def jobact(self, i, a): return self.e("POST", f"/search/{i}/{a}", {})
    def search(self, t): return self.e("GET", f"/search?q={q(t)}")[1]
    def over(self, k, n, t=""): return self.e("POST", "/overrides", {"kind": k, "scope": "domain", "target": n, "tag": t})
    def delete(self, n): return self.over("delete", n)
    def wrong(self, n, t): return self.over("wrong_tag", n, t)
    def mark(self, n): return self.over("working", n)


class O56X(App):
    def environment(self):
        return {"JOSTAR_BROWSER_PATH": RT + "/browsers/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell", "JOSTAR_ROOT": self.root}
    def setup(self, sh): sh(f"cd {self.root} && mkdir -p var && python3 engine/build_db.py")
    def e(self, m, p, b=None): return call(m, "/api/engine" + p, b, 60)
    def open_check(self):
        c, d = self.e("GET", "/state"); s = json.dumps(d.get("gate", {})); return ('"open": true' in s or '"shutdown"' in s), d.get("gate", d)
    def sites(self, n): return rows_of(self.e("GET", f"/sites?q={q(n)}")[1])
    def add(self, u): return self.e("POST", "/sites", {"urls": u})
    def check(self, n): return self.e("POST", "/check", {"host": n})
    def deep(self, t): return self.e("POST", "/deep", {"q": t})[1].get("job")
    def job(self, i): return next((j for j in self.e("GET", "/state")[1].get("jobs", []) if j["id"] == (i if isinstance(i, int) else i.get("id"))), {})
    def jobact(self, i, a): return self.e("POST", "/job", {"id": i if isinstance(i, int) else i.get("id"), "action": a})
    def search(self, t): return self.e("GET", f"/search?q={q(t)}")[1]
    def over(self, a, n, t=""): return self.e("POST", "/override", {"action": a, "host": n, "tag": t})
    def delete(self, n): return self.over("delete", n)
    def wrong(self, n, t): return self.over("wrong-tag", n, t)
    def mark(self, n): return self.over("working", n)


class G38(App):
    pg = push = True
    def open_check(self):
        c, d = call("GET", "/api/connectivity"); return not d.get("international_detected"), d
    def sites(self, n): return rows_of(call("GET", f"/api/sites?search={q(n)}")[1])
    def add(self, u): return call("POST", "/api/sites", {"url": u}, 400)
    def check(self, n): return call("POST", "/api/verify", {"target": n}, 400)
    def deep(self, t): self.t = t; call("POST", "/api/crawl", {"action": "start", "query": t, "maxDepth": 6, "maxPages": 300}, 300); return 1
    def job(self, i): return call("POST", "/api/crawl", {"action": "step", "query": self.t, "maxDepth": 6, "maxPages": 300}, 300)[1]
    def jobact(self, i, a): return call("POST", "/api/crawl", {"action": a, "query": self.t, "maxDepth": 6, "maxPages": 300}, 120)
    def search(self, t): return call("GET", f"/api/search?q={q(t)}")[1]
    def over(self, k, n, v=""): return call("POST", "/api/overrides", {"overrideType": k, "domain": n, "value": v})
    def delete(self, n): return self.over("delete", n)
    def wrong(self, n, t): return self.over("wrong_tag", n, t)
    def mark(self, n): return self.over("mark_working", n)


class G4C(App):
    pg = push = True
    def environment(self): return {"INTRANET_PYTHON_BIN": RT + "/python/bin/python3"}
    def e(self, a, t=200, **kw): return call("POST", "/api/engine", {"action": a, **kw}, t)
    def open_check(self):
        c, d = call("GET", "/api/engine?action=status", timeout=120); return '"recording_allowed": true' in json.dumps(d), d.get("network", d)
    def sites(self, n): return rows_of(call("GET", f"/api/engine?action=list-sites&filter={q(n)}", timeout=90)[1])
    def add(self, u): return self.e("add-source", urls=[u]), self.e("verify-now", url=u)
    def add_dir(self, u): return self.e("add-source", urls=[u], is_directory=True)
    def check(self, n): return self.e("verify-now", url=self.site(n)["url"])
    # the numbers its own UI sends by default are used for the step budget
    def deep(self, t): return (self.e("crawl-start", query=t, max_depth=6, max_pages=300)[1].get("job") or {}).get("job_id")
    def job(self, i): return self.e("crawl-step", job_id=i)[1].get("job") or {}
    def jobact(self, i, a): return self.e("crawl-control", job_id=i, status={"pause": "paused", "resume": "running"}[a])
    def search(self, t): return call("GET", f"/api/engine?action=search&q={q(t)}", timeout=90)[1]
    def over(self, k, n, t=""): return self.e("override", override_type=k, url=self.site(n)["url"], scope_type="domain", tag_value=t)
    def delete(self, n): return self.over("delete", n)
    def wrong(self, n, t): return self.over("wrong_tag", n, t)
    def mark(self, n): return self.over("mark_working", n)


class INK(App):
    pg = push = True
    def setup(self, sh):
        sh(f"cd {self.root} && psql \"$DATABASE_URL\" -c \"CREATE INDEX IF NOT EXISTS pages_fts_idx ON pages USING gin (to_tsvector('simple', coalesce(norm_text,'')));\" && node scripts/seed.mjs")
    def open_check(self):
        c, d = call("GET", "/api/status?refresh=1"); return not (d.get("connectivity") or {"international": True})["international"], d.get("connectivity", d)
    def sites(self, n):
        rows = rows_of(call("GET", f"/api/sites?q={q(n)}")[1])
        for r in rows[:2]:
            r["tags"] = call("GET", f"/api/sites/{r['id']}")[1].get("tags", [])
            if r.get("manualWorking"): r["status"] = "working"
        return rows
    def add(self, u):
        c, d = call("POST", "/api/sites", {"url": u}); i = (d.get("site") or {}).get("id")
        return call("POST", f"/api/sites/{i}/check", {}, 400) if i else (c, d)
    def check(self, n): return call("POST", f"/api/sites/{self.site(n)['id']}/check", {}, 400)
    def deep(self, t): return call("POST", "/api/crawl", {"term": t}, 120)[1].get("jobId")
    def job(self, i): return call("GET", f"/api/crawl/{i}")[1]
    def jobact(self, i, a): return call("PATCH", f"/api/crawl/{i}", {"action": a})
    def search(self, t): return call("GET", f"/api/search?q={q(t)}")[1]
    def delete(self, n): return call("DELETE", f"/api/sites/{self.site(n)['id']}")
    def wrong(self, n, t): return call("POST", f"/api/sites/{self.site(n)['id']}/override", {"action": "wrong_tag", "tagNorm": t, "scope": "domain"})
    def mark(self, n): return call("POST", f"/api/sites/{self.site(n)['id']}/override", {"action": "mark_working"})


class MIS(App):
    """Ships locked: without INTERNATIONAL_CANARY_URLS it never records. The kit configures it, and says so."""
    pg = push = True
    def environment(self):
        return {"INTERNATIONAL_CANARY_URLS": "https://www.debian.org/,https://www.openbsd.org/", "DOMESTIC_CONTROL_URL": "https://iran.chabokan.net/",
                "DOMESTIC_DNS_RESOLVERS": "192.168.1.1,217.218.127.127", "JOSTAR_BROWSER_PATH": RT + "/browsers/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell"}
    def open_check(self):
        c, d = call("POST", "/api/connectivity", {}); return bool(d.get("canWrite")), d
    def sites(self, n): return rows_of(call("GET", "/api/dashboard")[1])
    def add(self, u): return call("POST", "/api/sites", {"url": u}, 200)
    def check(self, n): return call("POST", "/api/sites/check", {"url": f"http://{n}/"}, 200)
    def deep(self, t): self.last = call("POST", "/api/search", {"query": t}, 200)[1]; return 1
    def job(self, i): return self.last
    def jobact(self, i, a): return call("POST", "/api/jobs", {"action": a})
    def search(self, t): return call("POST", "/api/search", {"query": t, "depth": 1, "pageLimit": 1}, 200)[1]
    def over(self, a, n, t=None): return call("POST", "/api/sites/override", {"action": a, "domain": n, "url": f"http://{n}/", "tag": t})
    def delete(self, n): return self.over("delete", n)
    def wrong(self, n, t): return self.over("wrong-tag", n, t)
    def mark(self, n): return self.over("manual-working", n)


class MUS(App):
    pg = push = True
    def setup(self, sh): sh(f"cd {self.root} && npx --no-install tsx src/db/seed.ts; true")
    def open_check(self):
        c, d = call("GET", "/api/stats", timeout=60); return not (d.get("gate") or {"blocked": True}).get("blocked"), d.get("gate", d)
    def sites(self, n):
        rows = rows_of(call("GET", f"/api/sites?q={q(n)}")[1])
        for r in rows[:2]: r["tags"] = call("GET", f"/api/sites/{r['id']}")[1].get("tags", [])
        return rows
    def add(self, u):
        c, d = call("POST", "/api/sites", {"url": u}); i = (d.get("site") or {}).get("id")
        return call("PATCH", f"/api/sites/{i}", {"action": "check"}, 400) if i else (c, d)
    def check(self, n): return call("PATCH", f"/api/sites/{self.site(n)['id']}", {"action": "check"}, 400)
    def add_dir(self, u): return call("POST", "/api/import", {"type": "directory", "url": u}, 200)
    def deep(self, t): return call("POST", "/api/search", {"term": t})[1].get("jobId")
    def job(self, i): return call("GET", f"/api/search/{i}")[1]
    def jobact(self, i, a): return call("PATCH", f"/api/search/{i}", {"action": a})
    def search(self, t): return {"jobs": [j for j in call("GET", "/api/search")[1].get("jobs", []) if j.get("term") == t]}
    def delete(self, n): return call("DELETE", f"/api/sites/{self.site(n)['id']}")
    def wrong(self, n, t): return call("PATCH", f"/api/sites/{self.site(n)['id']}", {"action": "wrong-tag", "keyword": t})
    def mark(self, n): return call("PATCH", f"/api/sites/{self.site(n)['id']}", {"action": "mark-working"})


O56M2 = F52H
S56H = O56
ALL = {k: globals()[k] for k in ("F51", "F52H", "F52M", "O56", "O56M1", "O56M2", "O56M3", "O56M4", "O56X", "S56H", "G38", "G4C", "INK", "MIS", "MUS")}
