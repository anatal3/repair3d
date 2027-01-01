"""S-claude-fable-5.2-high / S-claude-opus-5.6-max(2): Next.js API over node:sqlite + Python engine daemon started by Next."""
from kitlib import *  # noqa: F401,F403

H, ST = "127.0.0.1:3102", {}
def api(m, p, b=None, t=120):
    return call(m, H, p, b, None, t)
def start(impl, work):
    rt = work + "/rt"
    os.makedirs(rt + "/python/bin", exist_ok=True); os.makedirs(rt + "/bin", exist_ok=True)
    with open(rt + "/python/bin/python3", "w") as f:     # the bundle would ship a portable CPython here
        f.write("#!/bin/sh\nexec /usr/bin/python3 \"$@\"\n")
    os.chmod(rt + "/python/bin/python3", 0o755)
    for t in ("httpx", "dnsx", "katana"):
        if os.path.exists("/tmp/pdbin/" + t):
            os.symlink("/tmp/pdbin/" + t, rt + "/bin/" + t)
    open(rt + "/.complete", "w").close(); open(rt + "/.engine-ok", "w").close()
    # Missing binary artifact in the repo: engine/seed/seed.db.gz. Kit stand-in = EMPTY database created from the
    # implementation's own engine/roozaneh/schema.sql (reported in results).
    seed = os.path.join(impl, "engine", "seed", "seed.db.gz")
    ST["standin"] = []
    if not os.path.exists(seed):
        import gzip, sqlite3
        tmp = work + "/seed.db"
        c = sqlite3.connect(tmp); c.executescript(open(os.path.join(impl, "engine", "roozaneh", "schema.sql"), encoding="utf-8").read()); c.commit(); c.close()
        with open(tmp, "rb") as f, gzip.open(seed, "wb") as g:
            g.write(f.read())
        ST["standin"].append("engine/seed/seed.db.gz (empty DB from schema.sql)")
    dic = os.path.join(impl, "engine", "seed", "dictionary.tsv.gz")      # also missing from the repo (fatal for the daemon)
    if not os.path.exists(dic):
        import gzip
        rows = []
        for line in open(os.path.join(impl, "engine", "seed", "topics.tsv"), encoding="utf-8"):
            parts = line.rstrip("\n").split("\t")
            if len(parts) >= 2 and not line.startswith("#"):
                rows += [f"{w.strip()}\ttopic\t1.0" for w in parts[1].split("|") if w.strip()]
        with gzip.open(dic, "wt", encoding="utf-8") as g:
            g.write("\n".join(rows) + "\n")
        ST["standin"].append(f"engine/seed/dictionary.tsv.gz from topics.tsv ({len(rows)} terms)")
    print("KIT STAND-IN DATA:", ST["standin"], flush=True)
    env = {"ROOZANEH_DATA": work + "/data", "ROOZANEH_RUNTIME": rt, "ROOZANEH_HOME": work + "/rz", "ROOZANEH_NO_BOOTSTRAP": "1",
           "NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production", "ROOZANEH_ENGINE": os.path.join(impl, "engine")}
    # Same command src/lib/engine.ts spawns (python -m roozaneh, cwd=engine) but with its output captured for the report.
    spawn([rt + "/python/bin/python3", "-m", "roozaneh"], os.path.join(impl, "engine"), dict(env, PYTHONDONTWRITEBYTECODE="1"), work + "/daemon.log", [os.path.join(impl, "engine")])
    time.sleep(6)
    print("DAEMON LOG:", "".join(l for l in open(work + "/daemon.log", errors="replace").readlines() if "urllib3" not in l and "warnings.warn" not in l)[-900:], flush=True)
    spawn(["node", "node_modules/next/dist/bin/next", "start", "-p", "3102"], impl, env, work + "/engine.log", [os.path.join(impl, "engine")])
    try:
        wait_for(lambda: api("GET", "/api/health", None, 10)[0] == 200, 40, what="next /api/health")
    except TimeoutError as e:
        dbg = subprocess.run("ss -ltn | grep -E '310|LISTEN' | head -8; curl -s -m 5 -o /dev/null -w 'curl127=%{http_code} ' http://127.0.0.1:3102/api/health; curl -s -m 5 -w ' curlLocalhost=%{http_code}' http://localhost:3102/api/health | head -c 300",
                             shell=True, capture_output=True, text=True).stdout
        raise RuntimeError(f"{e} | alive={[p.poll() for p in PROCS]} | {dbg}")
    try:
        wait_for(lambda: "shutdown" in short(api("GET", "/api/state")[1], 3000), 150, 3, "guard=shutdown")
    except TimeoutError:
        pass
def stop(): stop_all()
def guard():
    j = api("GET", "/api/state")[1]
    return short(j.get("guard", j) if isinstance(j, dict) else j, 500)
def _site(url):
    return find_site(api("GET", "/api/sites?q=" + quote(host_of(url)))[1], host_of(url))
def add_site(url):
    if not _site(url):
        ST["add"] = api("POST", "/api/sites", {"text": url, "directory": False})
def _snap(sid, url): return {"row": _site(url), "history": api("GET", f"/api/sites/{sid}")[1]}
def check(url):
    s = wait_for(lambda: _site(url), 30, what="site row " + str(ST.get("add"))[:300])
    d = settle(lambda: _snap(s["id"], url), lambda: ST.__setitem__("chk", api("PATCH", f"/api/sites/{s['id']}", {"action": "check"})),
               lambda d: not d["history"], 420, 2.0)
    row, hist = d.get("row") or {}, (d.get("history") or [{}])
    h0 = hist[0] if isinstance(hist, list) and hist else {}
    return {"status": norm_status(row.get("status")), "tags": sorted(flags(row) | flags(h0)), "reason": row.get("reason") or h0.get("reason"),
            "ms": row.get("loadMs") or h0.get("loadMs") or h0.get("load_ms"), "raw": short(d, 800) + " chk=" + str(ST.get("chk"))[:200]}
def listed(url): return _site(url) is not None
def search_start(term, depth, pages):
    st, j = api("POST", "/api/jobs", {"term": term, "limits": {"max_depth": depth, "max_pages": pages}})
    if st != 200: raise RuntimeError(f"start job {st} {short(j, 300)}")
    return j["id"]
def job_state(h):
    j = api("GET", f"/api/jobs/{h}")[1]
    s = str(j.get("state") if isinstance(j, dict) else j).lower()
    return "running" if s in ("running", "queued", "waiting", "new") else s
def results(term):
    j = api("GET", "/api/search?q=" + quote(term))[1]
    ST["last_search"] = short(j, 900)
    rows = next((j[k] for k in ("pages", "results", "hits", "exact") if isinstance(j, dict) and j.get(k)), [])
    return page_urls(rows)
def pause(h): api("PATCH", f"/api/jobs/{h}", {"action": "pause"})
def resume(h): api("PATCH", f"/api/jobs/{h}", {"action": "resume"})
def stop_job(h): api("PATCH", f"/api/jobs/{h}", {"action": "stop"})
def mark_working(url): ST["mw"] = api("PATCH", f"/api/sites/{_site(url)['id']}", {"action": "working"})
def tags(url):
    t = (_site(url) or {}).get("tags") or (_site(url) or {}).get("labels") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in (t if isinstance(t, list) else str(t).split(","))]
def wrong_tag(url, tag): ST["wt"] = api("POST", "/api/results", {"action": "wrong-tag", "scope": "domain", "target": host_of(url), "tag": tag})
def delete(url): ST["del"] = api("POST", "/api/results", {"action": "delete", "scope": "domain", "target": host_of(url)})
def explore():
    print("STATE", short(api("GET", "/api/state")[1], 1200)); add_site("http://healthy.mocknet.ir/"); print("ADD", short(ST.get("add"), 500))
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(api("GET", "/api/search?q=" + quote("مخزن"))[1], 900))
