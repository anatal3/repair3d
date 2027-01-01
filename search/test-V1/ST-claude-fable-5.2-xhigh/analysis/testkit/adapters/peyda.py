"""S-claude-opus-5.6-max: engine HTTP API (engine/peyda/server.py)."""
from kitlib import *  # noqa: F401,F403

H, ST = "127.0.0.1:7717", {}
# venv whose site config exposes the kit-provided dependencies to the engine AND to the Scrapy child it spawns
PY = "/tmp/kitvenv_peyda/bin/python3" if os.path.exists("/tmp/kitvenv_peyda/bin/python3") else sys.executable
def api(m, p, b=None, t=90):
    return call(m, H, p, b, {"X-Peyda": "1"}, t)     # the engine rejects requests without this header (server.py:249)

def start(impl, work):
    eng = os.path.join(impl, "engine")
    env = {"PEYDA_HOME": work + "/home", "PEYDA_RUNTIME": work + "/rt", "KIT_SQLITE_SHIM": "1"}
    # The repo lacks the generated *.tsv.gz data (binary artifacts are not committed). Kit stand-ins, reported in results:
    # dictionary.tsv.gz derived from the implementation's own engine/data/core.tsv; empty seed/entries lists.
    import gzip
    data = os.path.join(eng, "data")
    ST["standin"] = []
    if not os.path.exists(data + "/dictionary.tsv.gz"):
        rows = []
        for line in open(data + "/core.tsv", encoding="utf-8"):
            if line.startswith("#") or not line.strip():
                continue
            parts = line.rstrip("\n").split("\t")
            tag, cat, spell = parts[0], parts[1] if len(parts) > 1 else "", parts[2] if len(parts) > 2 else ""
            names = ([] if tag.startswith("~") else [tag.replace("_", " ")]) + [x.strip() for x in spell.split(",") if x.strip()]
            rows += [f"{n}\t{tag.lstrip('~')}\t{cat}\t1" for n in names]
        with gzip.open(data + "/dictionary.tsv.gz", "wt", encoding="utf-8") as f:
            f.write("\n".join(rows) + "\n")
        ST["standin"].append(f"dictionary.tsv.gz from core.tsv ({len(rows)} phrases)")
    for name in ("seed.tsv.gz", "entries.tsv.gz"):
        if not os.path.exists(data + "/" + name):
            gzip.open(data + "/" + name, "wt").close()
            ST["standin"].append(name + " (empty)")
    print("KIT STAND-IN DATA:", ST["standin"], flush=True)
    os.makedirs(work + "/rt/bin", exist_ok=True)
    for t in ("httpx", "dnsx", "katana"):   # what scripts/install.sh would provision from the offline bundle
        if os.path.exists("/tmp/pdbin/" + t) and not os.path.exists(work + "/rt/bin/" + t):
            os.symlink("/tmp/pdbin/" + t, work + "/rt/bin/" + t)
    spawn([PY, "-m", "peyda", "serve", "--port", "7717"], eng, env, work + "/engine.log", [eng], keep_stdin=True)
    wait_for(lambda: api("GET", "/status")[0] in (200, 423), 120, what="engine /status")
    try:
        wait_for(lambda: "shutdown" in short(guard(), 400), 100, 3, "gate=shutdown")
    except TimeoutError:
        pass

def stop(): stop_all()
def guard():
    s = api("GET", "/status")[1]
    return s.get("gate") or s.get("net") or short(s, 300)
def _site(url):
    return find_site(api("GET", "/sites?q=" + quote(host_of(url)))[1].get("sites", []), host_of(url))
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/sources", {"url": url, "kind": "url"})
def _detail(sid): return api("GET", f"/sites/{sid}")[1]
def check(url):
    s = wait_for(lambda: _site(url), 30, what="site row " + str(ST.get("add"))[:300])
    d = settle(lambda: _detail(s["id"]), lambda: ST.__setitem__("chk", api("POST", f"/sites/{s['id']}/check", {})), lambda d: bool(d.get("checking")))
    site, hist = d.get("site", {}), (d.get("history") or [{}])[0]
    return {"status": norm_status(site.get("status")), "tags": sorted(flags(site) | flags(hist)),
            "reason": site.get("reason") or hist.get("reason"), "ms": hist.get("loadMs"), "raw": short(d, 900) + " chk=" + str(ST.get("chk"))[:200]}
def listed(url): return _site(url) is not None
def search_start(term, depth, pages):
    ST["set"] = api("POST", "/settings", {"max_depth": depth, "max_pages": pages})
    st, j = api("POST", "/jobs", {"term": term})
    if st != 200: raise RuntimeError(f"start job {st} {short(j, 300)}")
    return j["id"]
def job_state(h):
    for j in api("GET", "/jobs")[1].get("jobs", []):
        if j.get("id") == h:
            s = str(j.get("state") or j.get("status")).lower()
            return "running" if s in ("running", "queued", "waiting", "active") else s
    return "missing"
def results(term):
    j = api("GET", "/search?q=" + quote(term))[1]
    ST["last_search"] = short(j, 900)
    rows = j.get("results") or j.get("pages") or j.get("hits") or []
    return [r.get("url") for r in walk(rows) if isinstance(r, dict) and str(r.get("url", "")).startswith("http")]
def pause(h): api("POST", f"/jobs/{h}/pause", {})
def resume(h): api("POST", f"/jobs/{h}/resume", {})
def stop_job(h): api("POST", f"/jobs/{h}/stop", {})
def mark_working(url): api("POST", f"/sites/{_site(url)['id']}/mark-working", {})
def tags(url):
    t = _detail(_site(url)["id"]).get("site", {}).get("tags") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in t]
def wrong_tag(url, tag): api("POST", "/wrong-tag", {"scope": "domain", "url": url, "tag": tag})
def delete(url): api("POST", "/delete", {"scope": "domain", "url": url})
def explore():
    print("STATUS", short(api("GET", "/status")[1], 1500)); print("SETTINGS", short(api("GET", "/settings")[1].get("settings"), 900))
    add_site("http://healthy.mocknet.ir/"); print("ADD", ST.get("add")); time.sleep(2)
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(api("GET", "/search?q=" + quote("مخزن"))[1], 800))
