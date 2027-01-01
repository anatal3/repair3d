# Adapter: S-muse-ember-max  (Next.js + PostgreSQL only; driven through its own /api routes)
import os, sys, time
sys.path.insert(0, os.path.join(KIT, "adapters"))
from urllib.parse import urlsplit, quote
from _http import call, find_row, rss, wait
from _next import start_next
PORT = 3114; S = {"p": None, "job": None, "relay": None}
def api(m, p, b=None, timeout=400): return call(m, "/api" + p, b, port=PORT, timeout=timeout)
def start():
    S["p"], S["relay"] = start_next(IMPL, "ts_muse", PORT, WORK, KIT)
    return {"gate": api("GET", "/gate?refresh=1")}
def find(host): return find_row(api("GET", "/sites?q=" + quote(host)), host)
def verify(url):
    host = urlsplit(url).hostname
    add = None
    if not find(host): add = api("POST", "/sites", {"url": url})
    row = find(host)
    if not row: return {"_status": "rejected-or-deleted", "add": add}
    before = blob(row)
    r = api("PATCH", f"/sites/{row['id']}", {"action": "check"})
    if find_row(r, host) is None and "status" not in blob(r): wait(lambda: blob(find(host)) != before, 300, 2)
    return {"check": r if "status" in blob(r) else None, "site": find(host)}
def _job(term, seed=None):
    if seed: verify(seed)
    r = api("POST", "/search", {"term": term, "depth": 8, "pageLimit": 400}); S["job"] = find_id(r, ("jobId", "id")); return r
def _poll(limit):
    end = time.time() + limit; j = {}
    while time.time() < end:
        j = api("GET", f"/search/{S['job']}")
        b = blob(j)
        if TARGET in b or not any(f'"status": "{s}"' in b for s in ("running", "queued", "pending")): break
        time.sleep(2)
    return j
def deep(term, seed):
    _job(term, seed); return _poll(420)
def search_local(term):
    _job(term); return _poll(40)
crawl_start = _job
def pause(): return api("PATCH", f"/search/{S['job']}", {"action": "pause"})
def resume(): return api("PATCH", f"/search/{S['job']}", {"action": "resume"})
def override(kind, url, tag=None):
    row = find(urlsplit(url).hostname)
    if not row: return {"error": "site not listed"}
    body = {"delete": {"action": "delete"}, "working": {"action": "mark-working"}, "wrong_tag": {"action": "wrong-tag", "keyword": tag}}[kind]
    return api("PATCH", f"/sites/{row['id']}", body)
def site_status(url): return {"site": find(urlsplit(url).hostname)}
def listing(q): return api("GET", "/sites?q=" + quote(q))
def tags(url):
    row = find(urlsplit(url).hostname)
    return collect_tags({"row": row, "detail": api("GET", f"/sites/{row['id']}")}) if row else []
def rss_mb(): return rss(S["p"])
def stop():
    for k in ("p", "relay"):
        if S[k]: S[k].terminate()
