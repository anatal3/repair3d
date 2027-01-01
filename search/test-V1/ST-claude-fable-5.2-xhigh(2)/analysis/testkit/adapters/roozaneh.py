# Adapter: S-claude-fable-5.2-high and S-claude-opus-5.6-max(2)  ("roozaneh": python -m roozaneh)
# This engine has no API: the web UI and the engine meet in SQLite. The adapter writes exactly the rows that
# src/lib/actions.ts writes (addAddresses / startSearch / steerJob / deleteForever / wrongTag / markWorking).
import os, sys, json, sqlite3, time
sys.path.insert(0, os.path.join(KIT, "adapters"))
from urllib.parse import urlsplit
from _http import link_bins, spawn, wait, rss
ENV = {"ROOZANEH_HOME": os.path.join(WORK, "home"), "ROOZANEH_DATA": os.path.join(WORK, "data"), "ROOZANEH_RUNTIME": os.path.join(WORK, "runtime")}
DBF = os.path.join(WORK, "data", "roozaneh.db")
S = {"p": None, "job": None, "ui": None}
UIPORT = 3120
now = lambda: int(time.time() * 1000)
def q(sql, args=(), write=False):
    con = sqlite3.connect(DBF, timeout=30); con.row_factory = sqlite3.Row
    try:
        con.execute("PRAGMA foreign_keys=ON")
        cur = con.execute(sql, args)
        if write:
            con.commit(); return cur.lastrowid
        return [dict(r) for r in cur.fetchall()]
    finally:
        con.close()
def _artifacts():
    """VERIFIED: engine/seed/seed.db.gz and engine/seed/dictionary.tsv.gz are not in the repository (tools/build_seed.py and
    tools/build_dictionary.py create them from internet downloads) and `python -m roozaneh` crashes without them.
    The kit substitutes an EMPTY seed database (the engine's own schema.sql) and a small dictionary derived from the
    shipped engine/seed/topics.tsv. Nothing else is changed."""
    import gzip
    seed = os.path.join(IMPL, "engine", "seed"); made = []
    if not os.path.exists(os.path.join(seed, "seed.db.gz")):
        tmp = os.path.join(WORK, "empty-seed.db")
        db = sqlite3.connect(tmp)
        db.executescript(open(os.path.join(IMPL, "engine", "roozaneh", "schema.sql"), encoding="utf-8").read())
        db.execute("INSERT OR IGNORE INTO meta VALUES ('kind','real')"); db.execute("INSERT OR IGNORE INTO meta VALUES ('schema','1')")
        db.commit(); db.close()
        gzip.open(os.path.join(seed, "seed.db.gz"), "wb").write(open(tmp, "rb").read()); made.append("seed.db.gz(empty schema)")
    if not os.path.exists(os.path.join(seed, "dictionary.tsv.gz")):
        rows = []
        for line in open(os.path.join(seed, "topics.tsv"), encoding="utf-8"):
            if "\t" not in line: continue
            canon, syn = line.rstrip("\n").split("\t")[:2]
            rows += [f"{w.strip().lower()}\ttopic:{canon}\t1.0" for w in syn.split("|") if w.strip()]
        gzip.open(os.path.join(seed, "dictionary.tsv.gz"), "wt", encoding="utf-8").write("\n".join(dict.fromkeys(rows)) + "\n"); made.append(f"dictionary.tsv.gz({len(rows)} terms from topics.tsv)")
    return made
def start():
    S["made"] = _artifacts()
    link_bins(os.path.join(WORK, "runtime"))
    S["p"] = spawn([sys.executable, "-m", "roozaneh"], os.path.join(IMPL, "engine"), ENV, os.path.join(WORK, "daemon.log"), unix=DBF, timeout=300)
    state = os.path.join(WORK, "data", "run", "state.json")
    wait(lambda: os.path.exists(state) and "guard" in open(state).read(), 150)
    time.sleep(8)
    # instant search is a feature of the web UI (GET /api/search -> src/lib/queries.ts); start the built UI on the same data folder
    if os.path.exists(os.path.join(IMPL, ".next", "BUILD_ID")):
        env = dict(ENV); env.update({"ROOZANEH_NO_BOOTSTRAP": "1", "NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production"})
        S["ui"] = spawn(["npx", "next", "start", "-p", str(UIPORT)], IMPL, env, os.path.join(WORK, "next.log"), port=UIPORT, timeout=150)
    return {"ui_started": bool(S["ui"]), "kit_generated_artifacts": S.get("made"), "state": json.load(open(state)) if os.path.exists(state) else None}
def _job(kind, term="", params=None): return q("INSERT INTO jobs(kind,term,params,created_at) VALUES(?,?,?,?)", (kind, term, json.dumps(params or {}), now()), True)
def _state(jid): return (q("SELECT state FROM jobs WHERE id=?", (jid,)) or [{"state": None}])[0]["state"]
def _hits(jid): return q("SELECT url,page_url,kind,depth FROM hits WHERE job_id=?", (jid,))
def verify(url):
    host = urlsplit(url).hostname
    if q("SELECT 1 FROM user_overrides WHERE kind='delete' AND target=?", (host,)):
        return {"_status": "refused: deleted forever", "note": "same check as addAddresses() in src/lib/actions.ts"}
    q("INSERT OR IGNORE INTO sites(host,source,priority,added_at) VALUES(?,?,?,?)", (host, "user", 100, now()), True)
    sid = q("SELECT id FROM sites WHERE host=?", (host,))[0]["id"]
    q("INSERT OR IGNORE INTO site_urls(site_id,url,source) VALUES(?,?,?)", (sid, url, "user"), True)
    jid = _job("verify", params={"sites": [sid]})
    wait(lambda: _state(jid) in ("done", "failed", "stopped"), 330, 1.0)
    site = q("SELECT * FROM sites WHERE id=?", (sid,))
    return {"site": site[0] if site else None, "job_row": q("SELECT message FROM jobs WHERE id=?", (jid,)),
            "last_check": q("SELECT reason,flags,load_ms,http_status,via,attempts FROM check_history WHERE site_id=? ORDER BY id DESC LIMIT 1", (sid,))}
def deep(term, seed):
    verify(seed)
    jid = _job("search", term, {"max_depth": 8, "max_pages": 400})
    end = time.time() + 420
    while time.time() < end:
        if TARGET in blob(_hits(jid)) or _state(jid) in ("done", "failed", "stopped", "paused"): break
        time.sleep(2)
    return {"hits": _hits(jid), "job_row": q("SELECT phase,pages,hits,message FROM jobs WHERE id=?", (jid,))}
def search_local(term):
    if S["ui"]:
        from urllib.parse import quote
        from _http import call
        return call("GET", "/api/search?q=" + quote(term), port=UIPORT, timeout=60)
    raise NotImplementedError("instant search lives in the web UI; UI build not available")
def crawl_start(term, seed):
    verify(seed); S["job"] = _job("search", term, {"max_depth": 8, "max_pages": 400})
def pause(): q("UPDATE jobs SET want='pause', state=CASE WHEN state IN ('queued','paused') THEN 'paused' ELSE state END WHERE id=?", (S["job"],), True)
def resume(): q("UPDATE jobs SET want='run', state='queued', fed=0, finished_at=NULL WHERE id=?", (S["job"],), True)
def override(kind, url, tag=None):
    host = urlsplit(url).hostname
    q("INSERT OR IGNORE INTO user_overrides(kind,scope,target,tag,created_at) VALUES(?,?,?,?,?)", (kind, "domain", host, tag or "", now()), True)
    if kind == "delete": q("DELETE FROM sites WHERE host=?", (host,), True)
    elif kind == "wrong_tag": q("DELETE FROM tags WHERE tag=? AND site_id IN (SELECT id FROM sites WHERE host=?)", (tag, host), True)
    else:
        s = q("SELECT flags,reason,status FROM sites WHERE host=?", (host,))
        if s:
            flags = ",".join(dict.fromkeys([f for f in s[0]["flags"].split(",") if f] + ["manual"]))
            q("UPDATE sites SET status='working', flags=? WHERE host=?", (flags, host), True)
def site_status(url): return {"site": (q("SELECT * FROM sites WHERE host=?", (urlsplit(url).hostname,)) or [None])[0]}
def listing(qs): return {"sites": q("SELECT host,status FROM sites WHERE host LIKE ?", (f"%{qs}%",))}
def tags(url): return [r["tag"] for r in q("SELECT DISTINCT tag FROM tags WHERE site_id IN (SELECT id FROM sites WHERE host=?) ORDER BY score DESC", (urlsplit(url).hostname,))]
def rss_mb(): return rss(S["p"])
def stop():
    for k in ("p", "ui"):
        if S[k]: S[k].terminate()
