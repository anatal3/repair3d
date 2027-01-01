# Adapter: S-inkling-2-small  (Next.js + PostgreSQL only; driven through its own /api routes)
import os, sys, time
sys.path.insert(0, os.path.join(KIT, "adapters"))
from urllib.parse import urlsplit, quote
from _http import call, find_row, rss
from _next import start_next
PORT = 3113; S = {"p": None, "job": None, "relay": None}
def api(m, p, b=None, timeout=400): return call(m, "/api" + p, b, port=PORT, timeout=timeout)
def start():
    S["p"], S["relay"] = start_next(IMPL, "ts_inkling", PORT, WORK, KIT)
    return {"status": api("GET", "/status?refresh=1")}
def find(host): return find_row(api("GET", "/sites?q=" + quote(host)), host)
def _id(url):
    r = api("POST", "/sites", {"url": url})
    return (r.get("site") or {}).get("id"), r
def verify(url):
    sid, r = _id(url)
    if not sid: return {"_status": "rejected-or-deleted", "add": r}
    return {"check": api("POST", f"/sites/{sid}/check", {}), "site": find(urlsplit(url).hostname)}
def _job(term, seed):
    verify(seed)
    r = api("POST", "/crawl", {"term": term, "maxDepth": 8, "maxPages": 400, "extraSeeds": [seed]}); S["job"] = r.get("jobId"); return r
def search_local(term): return api("GET", "/search?q=" + quote(term))
def deep(term, seed):
    r = _job(term, seed); end = time.time() + 420
    while time.time() < end:
        s = search_local(term)
        if TARGET in blob(s): return s
        j = blob(api("GET", f"/crawl/{S['job']}"))
        if '"status": "running"' not in j and '"status": "queued"' not in j and '"status": "pending"' not in j: break
        time.sleep(2)
    return {"search": search_local(term), "start": r}
crawl_start = _job
def pause(): return api("PATCH", f"/crawl/{S['job']}", {"action": "pause"})
def resume(): return api("PATCH", f"/crawl/{S['job']}", {"action": "resume"})
def override(kind, url, tag=None):
    row = find(urlsplit(url).hostname)
    if not row: return {"error": "site not listed"}
    if kind == "delete": return api("DELETE", f"/sites/{row['id']}")
    if kind == "working": return api("POST", f"/sites/{row['id']}/override", {"action": "mark_working"})
    return api("POST", f"/sites/{row['id']}/override", {"action": "wrong_tag", "tagNorm": tag, "scope": "domain"})
def site_status(url): return {"site": find(urlsplit(url).hostname)}
def listing(q): return api("GET", "/sites?q=" + quote(q))
def tags(url):
    row = find(urlsplit(url).hostname)
    return collect_tags({"row": row, "detail": api("GET", f"/sites/{row['id']}")}) if row else []
def rss_mb(): return rss(S["p"])
def stop():
    for k in ("p", "relay"):
        if S[k]: S[k].terminate()
