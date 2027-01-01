#!/usr/bin/env python3
"""Builds the initial database from the bundled snapshots. No network access; every entry starts unverified."""
from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import BLOCKED_SUFFIXES, BUNDLE, VAR, canonical, host_of, registrable  # noqa: E402
from store import Store  # noqa: E402

SRC = BUNDLE / "initial"
FOREIGN_MIRRORS = re.compile(r"\.(cn|ru|edu)$|freedif\.org$|huaweicloud\.com$|^(archive|security|releases)\.ubuntu\.com$|debian\.org$")


def hosts_from(text: str) -> set[str]:
    out = set()
    for line in text.splitlines():
        line = line.strip().lower()
        kind, _, value = line.partition(":") if line.startswith(("domain:", "full:", "regexp:", "keyword:")) else ("domain", "", line)
        host = host_of(canonical("http://" + value.split("@")[0].strip().removeprefix("*.").lstrip("."))) if kind in ("domain", "full") and value and not value.startswith("#") else ""
        if host and "." in host and not any(host == b or host.endswith("." + b) for b in BLOCKED_SUFFIXES):
            out.add(host)
    return out


def build(db: Path) -> dict:
    boot = hosts_from((SRC / "iran-hosted-domains.txt").read_text("utf-8"))
    c4u = hosts_from((SRC / "chocolate4u-ir.txt").read_text("utf-8"))
    active = hosts_from((SRC / "chocolate4u-category-ir.txt").read_text("utf-8"))
    ct = set()
    for f in sorted((SRC / "irwatch").glob("*.json")):
        ct |= {h for h in hosts_from("\n".join(x["domain"] for x in json.loads(f.read_text("utf-8")))) if h.endswith(".ir")}
    domestic = boot | c4u | active
    roots = {registrable(h) for h in domestic}

    curated, skipped, names = [], [], {}
    for block in re.split(r"\n- name: ", (SRC / "mirava-mirrors.yaml").read_text("utf-8").split("\ndns_servers:")[0])[1:]:
        m = re.search(r"\n\s+url:\s*(\S+)", block)
        url = canonical(m.group(1).strip("'\"")) if m else ""
        host = host_of(url)
        if url and not FOREIGN_MIRRORS.search(host):
            # Hosts outside the Iranian lists stay untrusted: contacted only if they resolve to an Iranian address.
            curated.append((url, "MiravaOrg/Mirava"))
            names[host] = block.split("\n")[0].strip().strip("'\"")
        elif url:
            skipped.append(host)
    for url in re.findall(r"https?://[^\s)\]>\"']+", (SRC / "awesome-iran.md").read_text("utf-8")):
        host = host_of(canonical(url))
        if host.endswith(".ir") or host in domestic:
            curated.append((canonical(url), "awesome-iran"))
    curated += [("https://iran.chabokan.net/", "iran.chabokan.net"), ("https://radio.9craft.ir/", "radio.9craft.ir")]

    tmp = db.with_suffix(".building")
    for p in (tmp, Path(str(tmp) + "-wal"), Path(str(tmp) + "-shm")):
        p.unlink(missing_ok=True)
    store, now, rows = Store(tmp), time.time(), {}
    for group, source, rank in ((active & boot, "iran-hosted-domains + chocolate4u", 20), (active, "chocolate4u/category-ir", 25),
                                (boot, "iran-hosted-domains", 30), (c4u, "chocolate4u/ir", 35), (ct, "IrWatch (certificate logs)", 60)):
        for h in sorted(group):
            rows.setdefault(h, (h, registrable(h), f"https://{h}/", source, rank, now))
    with store.tx() as con:
        con.executemany("INSERT OR IGNORE INTO sites(host,domain,url,source,rank,added_at) VALUES(?,?,?,?,?,?)", list(rows.values()))
    for url, source in curated:
        h = host_of(url)
        host = store.add_site(url, source, h.endswith(".ir") or h in domestic or registrable(h) in roots, 5, names.get(h))
        if host:
            store.run("UPDATE sites SET source=? WHERE host=?", (source, host))
            store.run("INSERT OR IGNORE INTO seeds VALUES(?,?,?)", (url, host, source))
    total = store.one("SELECT count(*) n FROM sites")["n"]
    by = {r["source"]: r["n"] for r in store.rows("SELECT source,count(*) n FROM sites GROUP BY source ORDER BY n DESC")}
    store.run("PRAGMA wal_checkpoint(TRUNCATE)")
    store.db.close(); store.local.c.close()
    db.parent.mkdir(parents=True, exist_ok=True)
    tmp.replace(db)
    return {"sites": total, "bySource": by, "curated": len(set(curated)), "miravaForeignSkipped": sorted(set(skipped))}


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else VAR / "jostar.sqlite3"
    if target.exists():
        raise SystemExit(f"{target} already exists; it holds your data and is not overwritten")
    print(json.dumps(build(target), ensure_ascii=False, indent=1))
