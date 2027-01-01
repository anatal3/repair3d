# Adapter: S-mistral-5-flash-max  (CLI: engine/engine.py --db ... <command>; search crawls synchronously)
import os, sys, subprocess
from urllib.parse import urlsplit
DB = os.path.join(WORK, "db.sqlite")
BASE = [sys.executable, os.path.join(IMPL, "engine", "engine.py"), "--db", DB, "--depth", "6", "--page-limit", "400", "--pause-file", os.path.join(WORK, "pause.flag")]
# NOTE (VERIFIED): with the default configuration every command answers "Shutdown gate is unconfigured; refusing all
# writes and network probes" (results/S-mistral-5-flash-max.default-config.json). The gate only works after the operator
# sets INTERNATIONAL_CANARY_URLS, so this adapter sets it the way the engine's own README/config expects.
ENV = {"DOMESTIC_DNS_RESOLVERS": "178.22.122.100", "INTERNATIONAL_CANARY_URLS": "https://www.debian.org/,https://www.gnu.org/",
       "DOMESTIC_CONTROL_URL": "http://iran.chabokan.net/"}
# the web UI starts the engine with cwd = project root (src/lib/engine-adapter.ts); the adapter does the same
if os.environ.get("PDBIN"): os.environ["JOSTAR_PD_BIN_DIR"] = os.environ["PDBIN"]
S = {"bg": None, "term": None}
def run(*a, timeout=500): return sh(BASE + list(a), timeout=timeout, cwd=IMPL, env=ENV)
def start(): return run("init")
def verify(url):
    run("add", url)
    return run("check", url)
def deep(term, seed):
    run("add", seed); run("check", seed)
    return run("search", term)
def search_local(term): return run("search", term)
def _bg():
    e = dict(os.environ); e.update(ENV)
    S["bg"] = subprocess.Popen(BASE + ["search", S["term"]], cwd=IMPL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=e)
def crawl_start(term, seed):
    run("add", seed); run("check", seed); S["term"] = term; _bg()
def pause(): return run("pause")
def tick():
    if S["bg"] and S["bg"].poll() is not None: _bg()
def resume(): return run("resume")
def override(kind, url, tag=None):
    a = ["override", {"working": "manual-working", "delete": "delete", "wrong_tag": "wrong-tag"}[kind], "--url", url, "--domain", urlsplit(url).hostname]
    return run(*(a + (["--tag", tag] if tag else [])))
def _site(url):
    host = urlsplit(url).hostname if "//" in url else url
    return [s for s in (run("sites").get("sites") or []) if host in blob(s)]
def site_status(url): return {"sites": _site(url)}
def listing(q): return {"sites": _site(q)}
def tags(url): return collect_tags(_site(url))
def stop():
    if S["bg"]: S["bg"].kill()
