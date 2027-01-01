"""S-inkling-2-small: Next.js API (TypeScript + PostgreSQL)."""
from kitlib import *  # noqa: F401,F403

H, ST = "127.0.0.1:3106", {}
def api(m, p, b=None, t=150):
    return call(m, H, p, b, None, t)
def start(impl, work):
    spawn([sys.executable, os.path.join(KIT, "relay.py"), "tcp:127.0.0.1:5432", "unix:" + work + "/pg.sock"], work, {}, work + "/relay.log")
    spawn(["node", "node_modules/next/dist/bin/next", "start", "-p", "3106"], impl, {"NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production"}, work + "/engine.log")
    wait_for(lambda: api("GET", "/api/health", None, 10)[0] == 200, 120, what="next /api/health")
def stop(): stop_all()
def guard(): return short(api("GET", "/api/status?refresh=1")[1], 600)
def _site(url):
    return find_site(api("GET", "/api/sites?q=" + quote(host_of(url)))[1].get("sites", []), host_of(url))
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/api/sites", {"url": url})
def check(url):
    s = wait_for(lambda: _site(url), 30, what="site row " + str(ST.get("add"))[:300])
    st, j = api("POST", f"/api/sites/{s['id']}/check", {})
    row = _site(url) or {}
    status = "working" if row.get("manualWorking") else norm_status(row.get("status"))
    return {"status": status, "tags": sorted(all_flags(j) | flags(row)), "reason": row.get("lastReason") or row.get("statusReason"),
            "ms": row.get("lastLoadMs") or row.get("loadMs"), "raw": f"{st} {short(j, 500)} row={short(row, 300)}"}
def listed(url): return _site(url) is not None
def search_start(term, depth, pages):
    st, j = api("POST", "/api/crawl", {"term": term, "maxDepth": depth, "maxPages": pages})
    if "jobId" not in (j if isinstance(j, dict) else {}): raise RuntimeError(f"start crawl {st} {short(j, 300)}")
    return j["jobId"]
def job_state(h):
    s = str(api("GET", f"/api/crawl/{h}")[1].get("job", {}).get("status")).lower()
    return "running" if s in ("running", "queued", "pending") else s
def results(term):
    j = api("GET", "/api/search?q=" + quote(term))[1]
    ST["last_search"] = short(j, 900)
    return page_urls(j.get("hits", []) if isinstance(j, dict) else [])
def pause(h): ST["pause"] = api("PATCH", f"/api/crawl/{h}", {"action": "pause"})
def resume(h): ST["resume"] = api("PATCH", f"/api/crawl/{h}", {"action": "resume"})
def stop_job(h): api("PATCH", f"/api/crawl/{h}", {"action": "cancel"})
def mark_working(url): ST["mw"] = api("POST", f"/api/sites/{_site(url)['id']}/override", {"action": "mark_working"})
def tags(url):
    j = api("GET", f"/api/sites/{_site(url)['id']}")[1]
    out = []
    for o in walk(j.get("tags", []) if isinstance(j, dict) else []):
        if isinstance(o, dict) and (o.get("tagNorm") or o.get("tag") or o.get("name")):
            out.append(o.get("tagNorm") or o.get("tag") or o.get("name"))
    return out
def wrong_tag(url, tag): ST["wt"] = api("POST", f"/api/sites/{_site(url)['id']}/override", {"action": "wrong_tag", "tagNorm": tag, "scope": "domain"})
def delete(url): ST["del"] = api("DELETE", f"/api/sites/{_site(url)['id']}")
