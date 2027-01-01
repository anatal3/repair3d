# Adapter: S-claude-opus-5.6 and S-claude-sonnet-5.6-high  (Next.js + PostgreSQL only; driven through /api routes)
import os, sys, time
sys.path.insert(0, os.path.join(KIT, "adapters"))
from urllib.parse import urlsplit, quote
from _http import call, find_row, rss, wait
from _next import start_next
PORT = 3112; S = {"p": None, "job": None, "relay": None}
DBN = "ts_sonnet56" if "sonnet" in IMPL else "ts_opus56"
def api(m, p, b=None, timeout=400): return call(m, "/api" + p, b, port=PORT, timeout=timeout)
def start():
    S["p"], S["relay"] = start_next(IMPL, DBN, PORT, WORK, KIT)
    return {"status": api("GET", "/status")}
def find(host): return find_row(api("GET", "/sites?q=" + quote(host)), host)
def verify(url):
    host = urlsplit(url).hostname
    if not find(host): api("POST", "/sources", {"url": url, "kind": "site"})
    before = blob(find(host))
    r = api("POST", "/action", {"action": "check", "url": url})
    if "pending" in blob(r): wait(lambda: blob(find(host)) != before, 300, 2)
    return {"site": find(host), "check": r}
def _job(term, seed):
    verify(seed)
    r = api("POST", "/search", {"term": term}); S["job"] = find_id(r, ("jobId", "id")); return r
def search_local(term): return api("GET", "/search?q=" + quote(term))
def deep(term, seed):
    r = _job(term, seed); end = time.time() + 420
    while time.time() < end:
        s = search_local(term)
        if TARGET in blob(s): return s
        st = str((s.get("job") or (s.get("data") or {}).get("job") or {}).get("status"))
        if st not in ("queued", "running", "None"): break
        time.sleep(2)
    return {"search": search_local(term), "start": r}
crawl_start = _job
def pause(): return api("POST", "/job", {"id": S["job"], "action": "pause"})
def resume(): return api("POST", "/job", {"id": S["job"], "action": "resume"})
def override(kind, url, tag=None): return api("POST", "/action", {"action": {"working": "mark_working", "delete": "delete", "wrong_tag": "wrong_tag"}[kind], "scope": "domain", "target": urlsplit(url).hostname, "tag": tag})
def site_status(url): return {"site": find(urlsplit(url).hostname)}
def listing(q): return api("GET", "/sites?q=" + quote(q))
def tags(url): return collect_tags(find(urlsplit(url).hostname))
def rss_mb(): return rss(S["p"])
def stop():
    for k in ("p", "relay"):
        if S[k]: S[k].terminate()
