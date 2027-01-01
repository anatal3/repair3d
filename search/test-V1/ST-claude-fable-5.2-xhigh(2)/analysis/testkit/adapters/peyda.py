# Adapter: S-claude-opus-5.6-max  (daemon: python -m peyda serve, HTTP 127.0.0.1:7717, header X-Peyda)
import os, sys
sys.path.insert(0, os.path.join(KIT, "adapters"))
from urllib.parse import urlsplit
from _http import link_bins, spawn
from _daemon import Daemon, export
ENV = {"PEYDA_HOME": os.path.join(WORK, "home"), "PEYDA_RUNTIME": os.path.join(WORK, "runtime")}
def _ov(d, kind, url, tag):
    if kind == "working": return d.api("POST", f"/sites/{d.find(urlsplit(url).hostname)['id']}/mark-working", {})
    if kind == "delete": return d.api("POST", "/delete", {"scope": "domain", "url": url})
    return d.api("POST", "/wrong-tag", {"scope": "domain", "url": url, "tag": tag})
def _done(d):
    j = [x for x in (d.api("GET", "/jobs").get("jobs") or []) if str(x.get("id")) == str(d.job)]
    return bool(j) and all(str(x.get("state", x.get("status"))) in ("done", "failed", "stopped", "paused") for x in j)
CFG = dict(port=7717, headers={"X-Peyda": "1"}, sites="/sites?q={q}", detail="/sites/{id}", search="/search?q={q}",
    add=lambda d, url: d.api("POST", "/sources", {"url": url, "kind": "url"}), check=lambda d, row: d.api("POST", f"/sites/{row['id']}/check", {}),
    job=lambda d, term: d.api("POST", "/jobs", {"term": term}), job_done=_done,
    pause=lambda d: d.api("POST", f"/jobs/{d.job}/pause", {}), resume=lambda d: d.api("POST", f"/jobs/{d.job}/resume", {}), override=_ov)
D = Daemon(CFG, dict(find_id=find_id, TARGET=TARGET, blob=blob, collect_tags=collect_tags))
def _artifacts():
    """VERIFIED: the repository does not ship data/dictionary.tsv.gz, seed.tsv.gz, entries.tsv.gz (they are produced by
    tools/build_dictionary.py / build_seed.py from internet downloads), and `python -m peyda init` crashes without them.
    To be able to test the engine at all, the kit derives a minimal dictionary from the shipped data/core.tsv and uses an
    empty seed. Nothing else is changed."""
    import gzip
    data = os.path.join(IMPL, "engine", "data"); made = []
    if not os.path.exists(os.path.join(data, "dictionary.tsv.gz")):
        rows = []
        for line in open(os.path.join(data, "core.tsv"), encoding="utf-8"):
            if line.startswith("#") or not line.strip(): continue
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3: continue
            tag, cat, spell = parts[0], parts[1], parts[2]
            words = [w.strip().lower() for w in spell.split(",") if w.strip()]
            if not tag.startswith("~"): words.append(tag.replace("\u200c", " "))
            rows += [f"{w}\t{tag.lstrip('~')}\t{cat}\t1.0" for w in dict.fromkeys(words)]
        gzip.open(os.path.join(data, "dictionary.tsv.gz"), "wt", encoding="utf-8").write("\n".join(rows)); made.append(f"dictionary.tsv.gz({len(rows)} phrases from core.tsv)")
    for name in ("seed.tsv.gz", "entries.tsv.gz"):
        if not os.path.exists(os.path.join(data, name)):
            gzip.open(os.path.join(data, name), "wt").write(""); made.append(name + "(empty)")
    return made
def start():
    link_bins(os.path.join(WORK, "runtime"))
    made = _artifacts()
    init = sh([sys.executable, "-m", "peyda", "init"], cwd=os.path.join(IMPL, "engine"), env=ENV, timeout=400)
    D.p = spawn([sys.executable, "-m", "peyda", "serve", "--port", "7717"], os.path.join(IMPL, "engine"), ENV, os.path.join(WORK, "daemon.log"), port=7717, timeout=400)
    return {"kit_generated_artifacts": made, "init": init, "status": D.api("GET", "/status", timeout=200)}
export(D, globals())
