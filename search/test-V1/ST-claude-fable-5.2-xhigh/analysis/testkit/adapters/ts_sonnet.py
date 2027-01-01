"""S-claude-opus-5.6 and S-claude-sonnet-5.6-high: Next.js API (TypeScript + PostgreSQL)."""
from kitlib import *  # noqa: F401,F403

H, ST = "127.0.0.1:3104", {}
def api(m, p, b=None, t=120):
    return call(m, H, p, b, None, t)
def start(impl, work):
    spawn([sys.executable, os.path.join(KIT, "relay.py"), "tcp:127.0.0.1:5432", "unix:" + work + "/pg.sock"], work, {}, work + "/relay.log")
    spawn(["node", "node_modules/next/dist/bin/next", "start", "-p", "3104"], impl, {"NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production", "INTRANET_BIN_DIR": "/tmp/pdbin"}, work + "/engine.log")
    wait_for(lambda: api("GET", "/api/health", None, 10)[0] == 200, 120, what="next /api/health")
    ST["settings"] = api("POST", "/api/settings", {"backgroundVerify": False, "background": False})
def stop(): stop_all()
def guard(): return short(api("GET", "/api/status")[1], 600)
def _site(url):
    return find_site(api("GET", "/api/sites?q=" + quote(host_of(url)))[1].get("sites", []), host_of(url))
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/api/sources", {"url": url, "kind": "site"})
def check(url):
    wait_for(lambda: _site(url), 30, what="site row " + str(ST.get("add"))[:300])
    before = json.dumps(_site(url), sort_keys=True, default=str)
    st, j = api("POST", "/api/action", {"action": "check", "url": url}, 60)
    end = time.time() + 400
    while isinstance(j, dict) and j.get("pending") and time.time() < end:       # route answers {pending:true} after 25 s
        time.sleep(3)
        if json.dumps(_site(url), sort_keys=True, default=str) != before:
            break
    time.sleep(1)
    row = _site(url) or {}
    return {"status": norm_status(row.get("status")), "tags": sorted(flags(row) | all_flags(j)), "reason": row.get("reason") or (j.get("reason") if isinstance(j, dict) else None),
            "ms": row.get("loadMs"), "raw": f"{st} {short(j, 300)} row={short(row, 500)}"}
def listed(url): return _site(url) is not None
def search_start(term, depth, pages):
    ST["set"] = api("POST", "/api/settings", {"maxDepth": depth, "maxPages": pages})
    st, j = api("POST", "/api/search", {"term": term})
    if st != 200 or "jobId" not in j: raise RuntimeError(f"start search {st} {short(j, 300)}")
    return {"id": j["jobId"], "term": term}
def job_state(h):
    j = api("GET", "/api/search?q=" + quote(h["term"]))[1].get("job") or {}
    s = str(j.get("status") or j.get("state")).lower()
    return "running" if s in ("running", "queued", "active") else s
def results(term):
    j = api("GET", "/api/search?q=" + quote(term))[1]
    ST["last_search"] = short(j, 900)
    rows = next((j[k] for k in ("results", "pages", "hits", "matches") if isinstance(j, dict) and j.get(k)), [])
    return page_urls(rows)
def pause(h): api("POST", "/api/job", {"id": h["id"], "action": "pause"})
def resume(h): api("POST", "/api/job", {"id": h["id"], "action": "resume"})
def stop_job(h): api("POST", "/api/job", {"id": h["id"], "action": "pause"})
def mark_working(url): ST["mw"] = api("POST", "/api/action", {"action": "mark_working", "scope": "domain", "target": url})
def tags(url): return list((_site(url) or {}).get("tags") or [])
def wrong_tag(url, tag): ST["wt"] = api("POST", "/api/action", {"action": "wrong_tag", "scope": "domain", "target": url, "tag": tag})
def delete(url): ST["del"] = api("POST", "/api/action", {"action": "delete", "scope": "domain", "target": url})
def explore():
    print("STATUS", guard()); add_site("http://healthy.mocknet.ir/"); print("ADD", short(ST.get("add"), 500))
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(api("GET", "/api/search?q=" + quote("مخزن"))[1], 900))
