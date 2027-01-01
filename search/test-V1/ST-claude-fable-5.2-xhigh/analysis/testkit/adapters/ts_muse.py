"""S-muse-ember-max: Next.js API (TypeScript + PostgreSQL). No term-query endpoint: results are the job's `found` list."""
from kitlib import *  # noqa: F401,F403

H, ST = "127.0.0.1:3107", {}
def api(m, p, b=None, t=150):
    return call(m, H, p, b, None, t)
def start(impl, work):
    spawn([sys.executable, os.path.join(KIT, "relay.py"), "tcp:127.0.0.1:5432", "unix:" + work + "/pg.sock"], work, {}, work + "/relay.log")
    spawn(["node", "node_modules/next/dist/bin/next", "start", "-p", "3107"], impl, {"NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production"}, work + "/engine.log")
    wait_for(lambda: api("GET", "/api/health", None, 10)[0] == 200, 120, what="next /api/health")
def stop(): stop_all()
def guard(): return short(api("GET", "/api/gate?refresh=1")[1], 600)
def _site(url):
    return find_site(api("GET", "/api/sites?q=" + quote(host_of(url)))[1], host_of(url))
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/api/sites", {"url": url})
def check(url):
    s = wait_for(lambda: _site(url), 30, what="site row " + str(ST.get("add"))[:300])
    st, j = api("PATCH", f"/api/sites/{s['id']}", {"action": "check"}, 400)
    row = _site(url) or {}
    return {"status": norm_status(row.get("status")), "tags": sorted(all_flags(j) | flags(row)), "reason": row.get("lastReason") or row.get("reason"),
            "ms": row.get("loadMs") or row.get("lastLoadMs"), "raw": f"{st} {short(j, 500)} row={short(row, 300)}"}
def listed(url):
    r = _site(url)
    return r is not None and not r.get("deleted")
def search_start(term, depth, pages):
    st, j = api("POST", "/api/search", {"term": term, "depth": depth, "pageLimit": pages})
    if "jobId" not in (j if isinstance(j, dict) else {}): raise RuntimeError(f"start search {st} {short(j, 300)}")
    return j["jobId"]
def _job(h): return api("GET", f"/api/search/{h}")[1].get("job", {})
def job_state(h):
    s = str(_job(h).get("status")).lower()
    return "running" if s in ("running", "queued", "pending") else s
def results(term):
    jobs = api("GET", "/api/search")[1].get("jobs", [])
    job = next((x for x in jobs if x.get("term") == term), None)
    if job is None:                       # the UI has no instant query; a new term means a new crawl job
        h = search_start(term, 6, 300)
        end = time.time() + 150
        while time.time() < end and job_state(h) == "running":
            time.sleep(2)
        job = _job(h)
    ST["last_search"] = short(job, 900)
    return page_urls(job.get("found", []))
def pause(h): ST["pause"] = api("PATCH", f"/api/search/{h}", {"action": "pause"})
def resume(h): ST["resume"] = api("PATCH", f"/api/search/{h}", {"action": "resume"})
def stop_job(h): api("PATCH", f"/api/search/{h}", {"action": "stop"})
def mark_working(url): ST["mw"] = api("PATCH", f"/api/sites/{_site(url)['id']}", {"action": "mark-working"})
def tags(url):
    j = api("GET", f"/api/sites/{_site(url)['id']}")[1]
    return [o.get("keyword") or o.get("tag") or o.get("name") for o in (j.get("tags", []) if isinstance(j, dict) else []) if isinstance(o, dict)]
def wrong_tag(url, tag): ST["wt"] = api("PATCH", f"/api/sites/{_site(url)['id']}", {"action": "wrong-tag", "keyword": tag})
def delete(url): ST["del"] = api("PATCH", f"/api/sites/{_site(url)['id']}", {"action": "delete"})
