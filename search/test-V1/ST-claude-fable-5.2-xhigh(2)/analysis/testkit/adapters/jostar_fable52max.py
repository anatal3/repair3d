# Adapter: S-claude-fable-5.2-max  (CLI: engine/engine.py --db ... <command>)
import os, sys, subprocess
DB = os.path.join(WORK, "db.sqlite")
BASE = [sys.executable, os.path.join(IMPL, "engine", "engine.py"), "--db", DB, "--depth", "6", "--page-limit", "400"]
# the web UI starts the engine with cwd = project root (src/lib/engine-adapter.ts); the adapter does the same
if os.environ.get("PDBIN"): os.environ["JOSTAR_PD_BIN_DIR"] = os.environ["PDBIN"]
S = {"job": None, "bg": None}
def run(*a, timeout=500): return sh(BASE + list(a), timeout=timeout, cwd=IMPL)
def start(): return {"init": run("init"), "gate": run("gate", "--force")}
def verify(url):
    run("add", url)
    return run("check", url)
def _crawl(term, seed, wait):
    run("add", seed); run("check", seed)
    j = run("crawl-start", term)
    S["job"] = find_id(j)
    cmd = BASE + ["crawl-run", "--job", str(S["job"])]
    if wait: return sh(cmd, timeout=500, cwd=IMPL)
    S["bg"] = subprocess.Popen(cmd, cwd=IMPL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def deep(term, seed):
    first = run("search", term)
    if TARGET in blob(first): return first
    _crawl(term, seed, True)
    return run("search", term)
def search_local(term): return run("search", term)
def crawl_start(term, seed): _crawl(term, seed, False)
def pause(): return run("pause", "--job", str(S["job"]))
def resume():
    r = run("resume", "--job", str(S["job"]))
    S["bg"] = subprocess.Popen(BASE + ["crawl-run", "--job", str(S["job"])], cwd=IMPL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return r
def override(kind, url, tag=None):
    a = ["override", {"working": "manual-working", "delete": "delete", "wrong_tag": "wrong-tag"}[kind], "--url", url, "--scope", "url" if kind == "wrong_tag" else "domain"]
    return run(*(a + (["--tag", tag] if tag else [])))
def site_status(url): return run("site", url)
def listing(q): return run("dashboard", "--q", q)
def tags(url): return collect_tags(run("site", url))
def stop():
    if S["bg"]: S["bg"].kill()
