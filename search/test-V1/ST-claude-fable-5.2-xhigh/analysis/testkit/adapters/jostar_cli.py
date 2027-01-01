"""S-claude-fable-5.2-max and S-mistral-5-flash-max: engine/engine.py command line (what the Next routes spawn)."""
from kitlib import *  # noqa: F401,F403

ST = {}
def E(*args, timeout=600, bg=False, pre=()):
    cmd = [sys.executable, "engine/engine.py", "--db", ST["db"], *pre, *args]
    if bg:
        return spawn(cmd, ST["impl"], ST["env"], ST["work"] + "/crawl.log", ST["pp"])
    rc, out, err = run(cmd, ST["impl"], ST["env"], ST["pp"], timeout)
    ST["err"] = (err or "")[-600:]
    j = cli_json(out)
    if isinstance(j, dict) and "_raw" in j:
        j["_stderr"] = ST["err"]
        j["_rc"] = rc
    return j

def start(impl, work):
    mistral = "mistral" in os.path.basename(os.environ.get("KIT_IMPL_NAME", "")) or not os.path.exists(os.path.join(impl, "engine", "fingerprints_ir.csv"))
    ST.update(impl=impl, work=work, db=work + "/jostar.db", pp=[os.path.join(impl, "engine")], mistral=mistral,
              env={"JOSTAR_PD_BIN_DIR": "/tmp/pdbin", "JOSTAR_PAUSE_FILE": work + "/pause.flag"})
    if mistral:   # mistral refuses everything unless these two variables exist (verified); values = its documented knobs
        ST["env"].update(INTERNATIONAL_CANARY_URLS="https://www.wikipedia.org/,https://www.debian.org/",
                         DOMESTIC_CONTROL_URL="http://iran.chabokan.net/")
    ST["init"] = E("init")
    print("INIT", short(ST["init"], 500), flush=True)

def stop(): stop_all()
def guard(): return short(E("gate", "--force") if not ST["mistral"] else E("report"), 600)
def add_site(url): ST["add"] = E("add", url)
def check(url):
    j = E("check", url, timeout=900)
    d = find_status(j) or {}
    return {"status": d.get("_status", "none"), "tags": sorted(all_flags(j)), "reason": d.get("reason") or d.get("status_reason"),
            "ms": d.get("load_ms") or d.get("load_time_ms"), "raw": short(j, 900)}
def listed(url):
    j = E("dashboard", "--q", host_of(url)) if not ST["mistral"] else E("sites")
    return find_site(j, host_of(url), "url") is not None or find_site(j, host_of(url), "domain") is not None
def search_start(term, depth, pages):
    if ST["mistral"]:
        ST["job"] = E("search", term, "--no-bertina", bg=True, pre=("--depth", str(depth), "--page-limit", str(pages)))
        return {"proc": ST["job"], "term": term}
    ST["pre"] = ("--depth", str(depth), "--page-limit", str(pages))
    j = E("crawl-start", term, pre=ST["pre"])
    ST["crawl_start"] = short(j, 500)
    jid = next((o[k] for o in walk(j) if isinstance(o, dict) for k in ("jobId", "job_id", "id", "job") if isinstance(o.get(k), int)), None)
    return {"id": jid, "term": term, "proc": E("crawl-run", "--job", str(jid), bg=True, pre=ST["pre"])}
def job_state(h):
    if ST["mistral"]:
        return "running" if h["proc"].poll() is None else "done"
    j = E("job", "--job", str(h["id"]))
    d = next((o for o in walk(j) if isinstance(o, dict) and ("status" in o or "state" in o)), {})
    s = str(d.get("status") or d.get("state")).lower()
    return "running" if s in ("running", "queued", "waiting", "pending") else s
def results(term):
    j = E("search", term, "--no-bertina") if ST["mistral"] and ST.get("local_only") else E("search", term)
    ST["last_search"] = short(j, 900)
    rows = j.get("results") or j.get("pages") or j.get("hits") or j.get("matches") or [] if isinstance(j, dict) else j
    return page_urls(rows)
def pause(h):
    ST["pause"] = E("pause", "--job", str(h.get("id", 1)))
def resume(h):
    ST["resume"] = E("resume", "--job", str(h.get("id", 1)))
    if not ST["mistral"]:
        h["proc"] = E("crawl-run", "--job", str(h["id"]), bg=True, pre=ST.get("pre", ()))
def stop_job(h):
    try:
        os.killpg(h["proc"].pid, 15)
    except Exception:
        pass
def mark_working(url): ST["mw"] = E("override", "manual-working", "--url", url)
def tags(url):
    j = E("site", url) if not ST["mistral"] else E("sites")
    s = find_site(j, host_of(url), "url") or find_site(j, host_of(url), "domain") or (j if isinstance(j, dict) else {})
    t = s.get("tags") or s.get("keywords") or []
    return [x.get("tag") or x.get("name") if isinstance(x, dict) else x for x in (t if isinstance(t, list) else str(t).split(","))]
def wrong_tag(url, tag): ST["wt"] = E("override", "wrong-tag", "--url", url, "--tag", tag)
def delete(url): ST["del"] = E("override", "delete", "--url", url)
def explore():
    rc, out, err = run([sys.executable, "engine/engine.py", "--help"], ST["impl"], ST["env"], ST["pp"], 60); print("HELP", out[-700:], err[-300:])
    print("GATE", guard()); add_site("http://healthy.mocknet.ir/"); print("ADD", short(ST["add"], 500))
    print("CHECK", check("http://healthy.mocknet.ir/")); print("SEARCH", short(E("search", "مخزن"), 900))
    print("SITE", short(E("site", "http://healthy.mocknet.ir/") if not ST["mistral"] else E("sites"), 700))
