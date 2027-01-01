"""S-gemini-3.8-flash-high: src/engine/cli.py positional command line (what the Next routes spawn)."""
import threading
from kitlib import *  # noqa: F401,F403

ST = {}
def C(*args, timeout=600):
    rc, out, err = run([sys.executable, "src/engine/cli.py", *args], ST["impl"], {}, [os.path.join(ST["impl"], "src", "engine"), os.path.join(ST["impl"], "src")], timeout)
    j = cli_json(out)
    if isinstance(j, dict) and "_raw" in j:
        j["_stderr"], j["_rc"] = (err or "")[-700:], rc
    return j
def start(impl, work):
    ST.update(impl=impl, work=work)
    ST["init"] = C("init")
    print("INIT", short(ST["init"], 400), flush=True)
def stop(): stop_all()
def guard(): return short(C("connectivity"), 500)
def add_site(url):
    for name in ("add-source", "add_source", "add", "source", "add-site"):
        j = C(name, url)
        if "Unknown command" not in short(j, 300):
            break
    ST["add"] = short(j, 400)
def check(url):
    j = C("verify", url, timeout=900)
    d = find_status(j) or {}
    row = find_site(C("sites", "all", "", host_of(url)), host_of(url), "domain") or {}
    if row.get("status"):      # effective status as the UI lists it (includes manual overrides)
        d["_status"] = norm_status(row["status"])
    return {"status": d.get("_status", "none"), "tags": sorted(all_flags(j)), "reason": d.get("status_reason"),
            "ms": int(float(d.get("load_time_sec") or 0) * 1000), "raw": short({k: v for k, v in j.items() if k != "content"} if isinstance(j, dict) else j, 800)}
def listed(url):
    return host_of(url) in short(C("sites", "all", "", host_of(url)), 20000)
def _steps(h):
    while not h["stop"]:
        h["last"] = C("crawl", "step")
        s = str((find_status(h["last"], ("status", "state")) or h["last"]).get("status") if isinstance(h["last"], dict) else "").lower()
        if s in ("completed", "done", "stopped", "finished", "idle", "none", "error"):
            break
        time.sleep(0.5)
def search_start(term, depth, pages):
    j = C("crawl", "start", term, str(depth), str(pages))
    h = {"stop": False, "last": j}
    ST["crawl_start"] = short(j, 500)
    threading.Thread(target=_steps, args=(h,), daemon=True).start()
    return h
def job_state(h):
    s = str(h["last"].get("status") or h["last"].get("state") if isinstance(h["last"], dict) else "").lower()
    return "running" if s in ("running", "active", "crawling", "ok", "started") else s
def results(term):
    j = C("search", term)
    ST["last_search"] = short(j, 900)
    rows = j.get("results") or j.get("pages") or j if isinstance(j, dict) else j
    return page_urls(rows)
def pause(h): ST["pause"] = C("crawl", "pause")
def resume(h): ST["resume"] = C("crawl", "resume")
def stop_job(h):
    h["stop"] = True
    C("crawl", "stop")
def mark_working(url): ST["mw"] = C("override", "mark_working", host_of(url), url)
def tags(url):
    j = C("sites", "all", "", host_of(url))
    s = find_site(j, host_of(url), "domain") or {}
    t = s.get("tags") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in (t if isinstance(t, list) else str(t).split(","))]
def wrong_tag(url, tag): ST["wt"] = C("override", "wrong_tag", host_of(url), url, tag)
def delete(url): ST["del"] = C("override", "delete", host_of(url), url)
def explore():
    print("CONN", guard()); print("ADD", (add_site("http://healthy.mocknet.ir/"), ST["add"])[1])
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(C("search", "مخزن"), 700))
    print("SITES", short(C("sites", "all", "", "healthy"), 600)); print("CRAWL", short(C("crawl", "start", "zzz", "2", "5"), 500)); print("STEP", short(C("crawl", "step"), 500))
