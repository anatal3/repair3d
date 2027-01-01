"""S-claude-fable-5.1-max: Next.js API (TypeScript + PostgreSQL). Built copy is started with `next start`."""
from kitlib import *  # noqa: F401,F403

H, ST = "127.0.0.1:3101", {}
def api(m, p, b=None, t=330):
    return call(m, H, p, b, None, t)
def start(impl, work):
    spawn([sys.executable, os.path.join(KIT, "relay.py"), "tcp:127.0.0.1:5432", "unix:" + work + "/pg.sock"], work, {}, work + "/relay.log")
    spawn(["node", "node_modules/next/dist/bin/next", "start", "-p", "3101"], impl, {"NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production"}, work + "/engine.log")
    wait_for(lambda: api("GET", "/api/health", None, 10)[0] == 200, 120, what="next /api/health")
    api("POST", "/api/settings", {"schedulerEnabled": False})
def stop(): stop_all()
def guard(): return short(api("GET", "/api/status?probe=1")[1], 600)
def _site(url):
    return find_site(api("GET", "/api/sites?q=" + quote(host_of(url)))[1].get("sites", []), host_of(url))
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/api/sites", {"url": url})
def check(url):
    s = wait_for(lambda: _site(url), 30, what="site row " + str(ST.get("add"))[:300])
    st, j = api("POST", f"/api/sites/{s['id']}/check", {})
    row = _site(url) or {}
    out = j.get("outcome", {}) if isinstance(j, dict) else {}
    return {"status": norm_status(row.get("status")), "tags": sorted(all_flags(j) | flags(row)), "reason": row.get("lastReason") or out.get("reason"),
            "ms": row.get("lastLoadMs") or out.get("loadMs"), "raw": f"{st} " + short(j, 800)}
def listed(url): return _site(url) is not None
def search_start(term, depth, pages):
    st, j = api("POST", "/api/search", {"term": term, "maxDepth": depth, "maxPages": pages})
    if st != 200: raise RuntimeError(f"start search {st} {short(j, 300)}")
    ST["job_start"] = short(j, 400)
    return j["jobId"]
def job_state(h):
    s = str(api("GET", f"/api/jobs/{h}")[1].get("job", {}).get("status")).lower()
    return "running" if s in ("running", "queued") else s
def results(term):
    j = api("GET", "/api/search?q=" + quote(term))[1]
    ST["last_search"] = short(j, 900)
    rows = next((j[k] for k in ("results", "hits", "pages", "matches") if isinstance(j, dict) and j.get(k)), [])
    return page_urls(rows)
def pause(h): api("POST", f"/api/jobs/{h}", {"action": "pause"})
def resume(h): api("POST", f"/api/jobs/{h}", {"action": "resume"})
def stop_job(h): api("POST", f"/api/jobs/{h}", {"action": "stop"})
def mark_working(url): ST["mw"] = api("POST", "/api/overrides", {"kind": "mark_working", "target": host_of(url)})
def tags(url):
    t = (_site(url) or {}).get("tags") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in t]
def wrong_tag(url, tag): ST["wt"] = api("POST", "/api/overrides", {"kind": "wrong_tag", "target": host_of(url), "value": tag})
def delete(url): ST["del"] = api("POST", "/api/overrides", {"kind": "delete", "target": host_of(url)})
def explore():
    print("STATUS", guard()); add_site("http://healthy.mocknet.ir/"); print("ADD", short(ST.get("add"), 500))
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(api("GET", "/api/search?q=" + quote("مخزن"))[1], 900))
