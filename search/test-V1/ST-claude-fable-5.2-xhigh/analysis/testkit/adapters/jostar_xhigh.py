"""S-claude-opus-5.6-xhigh: engine HTTP API (engine/daemon.py), header X-Jostar: 1."""
from kitlib import *  # noqa: F401,F403

H, HD, ST = "127.0.0.1:8799", {"X-Jostar": "1"}, {}
def api(m, p, b=None, t=90):
    return call(m, H, p, b, HD, t)

def start(impl, work):
    env = {"JOSTAR_VAR": work + "/var", "JOSTAR_ENGINE_PORT": "8799", "JOSTAR_NO_REPORT": "1"}
    spawn([sys.executable, "engine/daemon.py"], impl, env, work + "/engine.log", [os.path.join(impl, "engine")])
    wait_for(lambda: api("GET", "/state")[0] == 200, 300, what="engine /state")
    api("POST", "/settings", {"background_verify": False})
    try:
        wait_for(lambda: "shutdown" in short(api("POST", "/gate", {}, 90)[1], 500), 100, 3, "gate=shutdown")
    except TimeoutError:
        pass

def stop(): stop_all()
def guard(): return api("GET", "/state")[1].get("gate")
def _site(url):
    return find_site(api("GET", "/sites?q=" + quote(host_of(url)))[1], host_of(url), "host")
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/sites", {"urls": url})
def _snap(host):
    return {"site": _site("http://" + host + "/"), "history": api("GET", "/history?host=" + quote(host))[1].get("history", [])[:2],
            "checking": host in api("GET", "/state")[1].get("checking", [])}
def check(url):
    host = host_of(url)
    wait_for(lambda: _site(url), 30, what="site row " + str(ST.get("add"))[:300])
    wait_for(lambda: not _snap(host)["checking"], 300, 1, "initial verify")
    d = settle(lambda: _snap(host), lambda: ST.__setitem__("chk", api("POST", "/check", {"host": host})), lambda d: d["checking"])
    site, hist = d.get("site") or {}, (d.get("history") or [{}])[0]
    return {"status": norm_status(site.get("status") or hist.get("status")), "tags": sorted(flags(site) | flags(hist)),
            "reason": site.get("reason") or hist.get("reason"), "ms": hist.get("load_ms"), "raw": short(d, 900) + " chk=" + str(ST.get("chk"))[:200]}
def listed(url): return _site(url) is not None
def search_start(term, depth, pages):
    ST["set"] = api("POST", "/settings", {"max_depth": depth, "max_pages": pages})
    st, j = api("POST", "/deep", {"q": term})
    if st != 200: raise RuntimeError(f"start deep {st} {short(j, 300)}")
    return j["job"]
def job_state(h):
    for j in api("GET", "/state")[1].get("jobs", []):
        if j.get("id") == h:
            s = str(j.get("status")).lower()
            return "running" if s in ("running", "queued", "waiting") else s
    return "missing"
def results(term):
    j = api("GET", "/search?q=" + quote(term))[1]
    ST["last_search"] = short(j, 900)
    return [r.get("url") for r in walk(j.get("results", [])) if isinstance(r, dict) and str(r.get("url", "")).startswith("http")]
def pause(h): api("POST", "/job", {"id": h, "action": "pause"})
def resume(h): api("POST", "/job", {"id": h, "action": "resume"})
def stop_job(h): api("POST", "/job", {"id": h, "action": "stop"})
def mark_working(url): ST["mw"] = api("POST", "/override", {"action": "working", "host": host_of(url)})
def tags(url):
    t = (_site(url) or {}).get("tags") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in (t if isinstance(t, list) else str(t).split())]
def wrong_tag(url, tag): ST["wt"] = api("POST", "/override", {"action": "wrong-tag", "host": host_of(url), "tag": tag})
def delete(url): ST["del"] = api("POST", "/override", {"action": "delete", "host": host_of(url)})
def explore():
    print("STATE", short(api("GET", "/state")[1], 1800))
    add_site("http://healthy.mocknet.ir/"); print("ADD", ST.get("add")); time.sleep(2)
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(api("GET", "/search?q=" + quote("مخزن"))[1], 800))
