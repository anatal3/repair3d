"""S-claude-opus-5.6-max(4): engine HTTP-over-unix-socket API (engine/rozaneh/api.py)."""
from kitlib import *  # noqa: F401,F403

ST = {}
def api(m, p, b=None, t=90):
    return call(m, "", p, b, None, t, unix=ST["sock"])

def start(impl, work):
    eng = os.path.join(impl, "engine")
    ST["sock"] = work + "/engine.sock"
    os.makedirs(work + "/rt/bin", exist_ok=True)
    for t in ("httpx", "dnsx", "katana"):   # what bundle/install.sh would provision from the offline bundle
        if os.path.exists("/tmp/pdbin/" + t) and not os.path.exists(work + "/rt/bin/" + t):
            os.symlink("/tmp/pdbin/" + t, work + "/rt/bin/" + t)
    spawn([sys.executable, "-m", "rozaneh", "--data", work + "/data", "--socket", ST["sock"], "--runtime", work + "/rt"],
          eng, {}, work + "/engine.log", [eng])
    wait_for(lambda: api("GET", "/status")[0] == 200, 240, what="engine socket")
    api("POST", "/settings", {"background": False})
    try:
        wait_for(lambda: api("POST", "/net/check", {}, 60)[1].get("state") == "shutdown", 100, 3, "net=shutdown")
    except TimeoutError:
        pass

def stop(): stop_all()
def guard():
    n = api("GET", "/status")[1].get("net", {})
    return {k: n.get(k) for k in ("state", "active", "reason") if k in n} or short(n, 300)
def _site(url):
    return find_site(api("GET", "/sites?q=" + quote(host_of(url)))[1].get("rows", []), host_of(url))
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/sources", {"text": url, "kind": "site"})
def _detail(sid): return api("GET", f"/sites/{sid}")[1]
def check(url):
    s = wait_for(lambda: _site(url), 20, what="site row " + str(ST.get("add"))[:300])
    busy = lambda d: bool((d.get("manual") or {}).get("running"))  # noqa: E731
    d = settle(lambda: _detail(s["id"]), lambda: api("POST", f"/sites/{s['id']}/check", {}), busy)
    site, hist = d.get("site", {}), (d.get("history") or [{}])[0]
    return {"status": norm_status(site.get("status")), "tags": sorted(flags(site) | flags(hist) | flags(hist.get("detail"))),
            "reason": site.get("reason") or hist.get("reason"), "ms": site.get("load_ms") or hist.get("load_ms"), "raw": short(d, 900)}
def listed(url): return _site(url) is not None
def search_start(term, depth, pages):
    st, j = api("POST", "/search", {"term": term, "limits": {"max_depth": depth, "max_pages": pages}})
    if st != 200: raise RuntimeError(f"start search {st} {short(j, 300)}")
    ST["term"] = term
    return (j["id"], term)
def job_state(h):
    j = api("GET", "/search?q=" + quote(h[1]))[1]
    if j.get("live"): 
        return "running"
    return str((j.get("last") or {}).get("state")).lower()
def results(term):
    j = api("GET", "/search?q=" + quote(term))[1]
    ST["last_search"] = short(j, 900)
    return [r.get("url") for r in walk(j.get("results", [])) if isinstance(r, dict) and str(r.get("url", "")).startswith("http")]
def pause(h): api("POST", f"/search/{h[0]}/pause", {})
def resume(h): ST["resume"] = api("POST", f"/search/{h[0]}/resume", {})
def stop_job(h): api("POST", f"/search/{h[0]}/stop", {})
def mark_working(url): api("POST", "/overrides", {"kind": "working", "scope": "domain", "target": host_of(url)})
def tags(url):
    t = _detail(_site(url)["id"]).get("site", {}).get("tags") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in t]
def wrong_tag(url, tag): api("POST", "/overrides", {"kind": "wrong_tag", "scope": "domain", "target": host_of(url), "tag": tag})
def delete(url): api("POST", "/overrides", {"kind": "delete", "scope": "domain", "target": host_of(url)})
def explore():
    s = api("GET", "/status")[1]; print("STATUS", short({k: s.get(k) for k in ("phase", "problem", "net", "counts", "tools", "terms")}, 1500))
    add_site("http://healthy.mocknet.ir/"); print("ADD", ST.get("add")); time.sleep(2)
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(api("GET", "/search?q=" + quote("مخزن"))[1], 800))
