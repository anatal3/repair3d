"""S-claude-opus-5.6-max(3): engine HTTP API (engine/rozaneh/server.py), token header."""
import glob
from kitlib import *  # noqa: F401,F403

H, HD, ST = "127.0.0.1:8765", {}, {}
def api(m, p, b=None, t=90):
    return call(m, H, p, b, HD, t)

def start(impl, work):
    eng = os.path.join(impl, "engine")
    env = {"ROZANEH_DATA": work + "/data", "ROZANEH_RUNTIME": work + "/rt", "ROZANEH_ENGINE_PORT": "8765"}
    os.makedirs(work + "/rt/bin", exist_ok=True)
    for t in ("httpx", "dnsx", "katana"):   # what bundle/install.sh would provision from the offline bundle
        if os.path.exists("/tmp/pdbin/" + t) and not os.path.exists(work + "/rt/bin/" + t):
            os.symlink("/tmp/pdbin/" + t, work + "/rt/bin/" + t)
    ST["init"] = run([sys.executable, "-m", "rozaneh", "init"], eng, env, [eng], 400)
    print("init rc", ST["init"][0], ST["init"][1][-300:], ST["init"][2][-600:], flush=True)
    spawn([sys.executable, "-m", "rozaneh", "serve", "--port", "8765"], eng, env, work + "/engine.log", [eng])
    def token():
        for f in glob.glob(work + "/data/**/*", recursive=True) + glob.glob(work + "/data/.*"):
            if "token" in os.path.basename(f).lower() and os.path.isfile(f):
                return open(f).read().strip()
    HD["X-Rozaneh-Token"] = wait_for(token, 90, what="token file")
    wait_for(lambda: api("GET", "/health")[0] == 200, 90, what="engine /health")
    try:
        wait_for(lambda: api("GET", "/health")[1].get("state") == "shutdown", 100, 2, "guard=shutdown")
    except TimeoutError:
        pass

def stop(): stop_all()
def guard(): return api("GET", "/health")[1]
def _site(url):
    return find_site(api("GET", "/sites?q=" + quote(host_of(url)))[1], host_of(url))
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/sources", {"urls": [url], "directory": False})
def _detail(sid): return api("GET", f"/sites/{sid}")[1]
def check(url):
    s = wait_for(lambda: _site(url), 20, what="site row " + str(ST.get("add"))[:300])
    busy = lambda d: bool(d.get("checking")) or bool(d.get("waiting_long")) or not d.get("history")  # noqa: E731
    d = settle(lambda: _detail(s["id"]), lambda: api("POST", f"/sites/{s['id']}/check", {}), busy, 420)
    site = d.get("site", d) if isinstance(d, dict) else {}
    hist = (d.get("history") or d.get("checks") or [{}])[0] if isinstance(d, dict) else {}
    return {"status": norm_status(site.get("effective_status") or site.get("status")), "tags": sorted(flags(site) | flags(hist)),
            "reason": site.get("reason") or hist.get("reason"), "ms": site.get("load_ms") or hist.get("load_ms"), "raw": short(d, 700)}
def listed(url): return _site(url) is not None
def search_start(term, depth, pages):
    api("POST", "/settings", {"max_depth": depth, "max_pages": pages})
    st, j = api("POST", "/jobs", {"term": term})
    if st != 200: raise RuntimeError(f"start job {st} {short(j, 300)}")
    return j["id"]
def job_state(h):
    j = api("GET", f"/jobs/{h}")[1]
    s = str(j.get("state") or j.get("status")).lower()
    return "running" if s in ("running", "queued", "waiting", "active") else s
def results(term):
    j = api("GET", "/search?q=" + quote(term))[1]
    ST["last_search"] = short(j, 900)
    rows = j.get("results") or j.get("pages") or j.get("hits") or []
    return [r.get("url") for r in walk(rows) if isinstance(r, dict) and str(r.get("url", "")).startswith("http")]
def pause(h): api("POST", f"/jobs/{h}/pause", {})
def resume(h): api("POST", f"/jobs/{h}/resume", {})
def stop_job(h): api("POST", f"/jobs/{h}/stop", {})
def mark_working(url): api("POST", f"/sites/{_site(url)['id']}/working", {"value": True})
def tags(url):
    d = _detail(_site(url)["id"])
    t = d.get("tags") or d.get("site", {}).get("tags") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in t]
def wrong_tag(url, tag): api("POST", "/wrong-tag", {"scope": "domain", "target": host_of(url), "tag": tag})
def delete(url): ST["del"] = api("POST", "/delete", {"scope": "domain", "target": host_of(url)})
def explore():
    print("STATUS", short(api("GET", "/status")[1], 1500)); print("SETTINGS", short(api("GET", "/settings")[1], 1200))
    add_site("http://healthy.mocknet.ir/"); print("ADD", ST.get("add")); time.sleep(2)
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(api("GET", "/search?q=" + quote("مخزن"))[1], 800))
