# Adapter: S-claude-fable-5.1-max  (Next.js + PostgreSQL only; driven through its own /api routes)
import os, sys, time
sys.path.insert(0, os.path.join(KIT, "adapters"))
from urllib.parse import urlsplit, quote
from _http import call, find_row, rss
from _next import start_next
PORT = 3111; S = {"p": None, "job": None, "relay": None}
def api(m, p, b=None, timeout=400): return call(m, "/api" + p, b, port=PORT, timeout=timeout)
def start():
    S["p"], S["relay"] = start_next(IMPL, "ts_fable51", PORT, WORK, KIT)
    return {"status": api("GET", "/status?probe=1")}
def find(host): return find_row(api("GET", "/sites?q=" + quote(host)), host)
def verify(url):
    row = find(urlsplit(url).hostname)
    return api("POST", f"/sites/{row['id']}/check", {}) if row else api("POST", "/sites", {"url": url})
def _job(term, seed):
    verify(seed)
    r = api("POST", "/search", {"term": term, "maxDepth": 8, "maxPages": 400}); S["job"] = r.get("jobId"); return r
def search_local(term): return api("GET", "/search?q=" + quote(term))
def deep(term, seed):
    r = _job(term, seed); end = time.time() + 420
    while time.time() < end:
        s = search_local(term)
        if TARGET in blob(s): return s
        j = api("GET", f"/jobs/{S['job']}")
        if '"status": "queued"' not in blob(j) and '"status": "running"' not in blob(j): break
        time.sleep(2)
    return {"search": search_local(term), "start": r}
crawl_start = _job
def pause(): return api("POST", f"/jobs/{S['job']}", {"action": "pause"})
def resume(): return api("POST", f"/jobs/{S['job']}", {"action": "resume"})
def override(kind, url, tag=None): return api("POST", "/overrides", {"kind": {"working": "mark_working", "delete": "delete", "wrong_tag": "wrong_tag"}[kind], "target": urlsplit(url).hostname, "value": tag})
def site_status(url): return {"site": find(urlsplit(url).hostname)}
def listing(q): return api("GET", "/sites?q=" + quote(q))
def tags(url): return collect_tags(find(urlsplit(url).hostname))
def rss_mb(): return rss(S["p"])
def stop():
    for k in ("p", "relay"):
        if S[k]: S[k].terminate()
