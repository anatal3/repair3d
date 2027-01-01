"""S-gemini-4-carbon-high: engine/cli.py <action> with a JSON payload on stdin (what the Next route spawns)."""
import threading
from kitlib import *  # noqa: F401,F403

ST = {}
def G(action, payload=None, timeout=600):
    rc, out, err = run([sys.executable, "engine/cli.py", action], ST["impl"], {}, [ST["impl"], os.path.join(ST["impl"], "engine")],
                       timeout, json.dumps(payload or {}, ensure_ascii=False))
    j = cli_json(out)
    if isinstance(j, dict) and "_raw" in j:
        j["_stderr"], j["_rc"] = (err or "")[-700:], rc
    return j
def start(impl, work):
    ST.update(impl=impl, work=work)
    ST["init"] = G("init-db")
    print("INIT", short(ST["init"], 500), flush=True)
def stop(): stop_all()
def guard(): return short(G("status").get("network", G("status")), 500)
def add_site(url): ST["add"] = G("add-source", {"urls": [url], "is_directory": False})
def check(url):
    j = G("verify-now", {"url": url}, 900)
    d = find_status(j.get("result", j)) or {}
    row = find_site(G("list-sites", {"search_text": host_of(url)}), host_of(url), "url") or {}
    if row.get("status"):      # effective status as the UI lists it (includes manual overrides)
        d["_status"] = norm_status(row.get("effective_status") or row["status"])
    return {"status": d.get("_status", "none"), "tags": sorted(all_flags(j.get("result", j))), "reason": d.get("status_reason") or d.get("reason"),
            "ms": d.get("load_time_ms") or d.get("load_ms"), "raw": short(j, 900)}
def listed(url):
    return find_site(G("list-sites", {"search_text": host_of(url)}), host_of(url), "url") is not None
def _steps(h):
    while not h["stop"]:
        j = G("crawl-step", {"job_id": h["id"], "step_budget": 4}, 600)
        h["last"] = j
        s = str((find_job(j) or {}).get("status")).lower()
        if s not in ("running", "queued", "pending", "paused"):
            break
        time.sleep(0.5 if s != "paused" else 1.0)
def find_job(j):
    return next((o for o in walk(j) if isinstance(o, dict) and ("job_id" in o or "id" in o) and "status" in o), None)
def search_start(term, depth, pages):
    j = G("crawl-start", {"query": term, "max_depth": depth, "max_pages": pages, "step_budget": 1}, 600)
    job = find_job(j) or {}
    h = {"id": job.get("job_id") or job.get("id"), "stop": False, "last": j}
    ST["crawl_start"] = short(j, 600)
    threading.Thread(target=_steps, args=(h,), daemon=True).start()
    return h
def job_state(h):
    s = str((find_job(h["last"]) or {}).get("status")).lower()
    return "running" if s in ("running", "queued", "pending") else s
def results(term):
    j = G("search", {"query": term})
    ST["last_search"] = short(j, 900)
    s = j.get("search", j)
    rows = s.get("results") or s.get("pages") or s.get("page_results") or s.get("hits") or s if isinstance(s, dict) else s
    return page_urls(rows)
def pause(h): ST["pause"] = G("crawl-control", {"job_id": h["id"], "status": "paused"})
def resume(h): ST["resume"] = G("crawl-control", {"job_id": h["id"], "status": "running"})
def stop_job(h):
    h["stop"] = True
    G("crawl-control", {"job_id": h["id"], "status": "stopped"})
def mark_working(url): ST["mw"] = G("override", {"override_type": "mark_working", "url": url, "scope_type": "domain"})
def tags(url):
    s = find_site(G("list-sites", {"search_text": host_of(url)}), host_of(url), "url") or {}
    t = s.get("tags") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in (t if isinstance(t, list) else str(t).split(","))]
def wrong_tag(url, tag): ST["wt"] = G("override", {"override_type": "wrong_tag", "url": url, "scope_type": "domain", "tag_value": tag})
def delete(url): ST["del"] = G("override", {"override_type": "delete", "url": url, "scope_type": "domain"})
def explore():
    print("STATUS", short(G("status"), 900)); add_site("http://healthy.mocknet.ir/"); print("ADD", short(ST["add"], 400))
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(G("search", {"query": "مخزن"}), 900))
    print("SITES", short(G("list-sites", {"search_text": "healthy"}), 700)); print("OVR", short(G("override", {"override_type": "zzz", "url": "http://x.ir"}), 300))
