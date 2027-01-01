#!/usr/bin/env python3
"""Read the bundled pre-shutdown snapshots. Performs no network access.

The engine calls snapshot_rows() on first run when its index is empty. Every
entry starts as 'unverified': these lists are candidates, not health claims.
Chocolate4U's geosite.dat is a binary protobuf and is NOT parsed by guesswork.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

try:
    from .config import canonicalize_url, host_of, site_key
except ImportError:
    from config import canonicalize_url, host_of, site_key

HUBS = [("https://iran.chabokan.net/", "chabokan"), ("https://radio.9craft.ir/", "9craft")]


def registrable(host: str) -> str:
    labels = host.split(".")
    if len(labels) >= 3 and labels[-1] == "ir" and labels[-2] in {"co", "ac", "gov", "org", "net", "sch", "id"}:
        return ".".join(labels[-3:])
    return ".".join(labels[-2:]) if len(labels) >= 2 else host


def read_domains(path: Path) -> tuple[list[tuple[str, str, str]], set[str]]:
    rows, hosts = [], set()
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return rows, hosts
    for raw in lines:
        value = raw.strip().lower()
        # A plain domain list: anything that looks like a rule, path or wildcard is skipped, not guessed.
        if not value or value[0] in "#.*+" or any(ch in value for ch in "/: \t"):
            continue
        url = canonicalize_url("https://" + value)
        host = host_of(url)
        if not url or "." not in host:
            continue
        hosts.add(host)
        hosts.add(registrable(host))
        rows.append((url, site_key(host), "bootmortis/iran-hosted-domains"))
    return rows, hosts


def read_mirava(path: Path, domestic: set[str]) -> tuple[list[tuple[str, str, str]], int]:
    """Only the 'mirrors:' section, and only hosts that are .ir or independently present in the Iranian list.
    Mirava also lists foreign mirrors (China, Russia, MIT, ...); those are skipped."""
    rows, skipped, active, name = [], 0, False, ""
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return rows, skipped
    for raw in lines:
        if raw.startswith("mirrors:"):
            active = True
            continue
        if active and raw and not raw.startswith((" ", "-")):
            break
        if not active:
            continue
        line = raw.strip()
        if line.startswith("- name:"):
            name = line.split(":", 1)[1].strip().strip("'\"")
        elif line.startswith("url:"):
            url = canonicalize_url(line.split(":", 1)[1].strip().strip("'\""))
            host = site_key(host_of(url))
            if url and (host.endswith(".ir") or host in domestic or registrable(host) in domestic):
                rows.append((url, host, f"MiravaOrg/Mirava:{name}" if name else "MiravaOrg/Mirava"))
            else:
                skipped += 1
    return rows, skipped


def snapshot_rows(domains: Path, mirrors: Path) -> dict:
    bulk, domestic = read_domains(domains)
    mirava, skipped = read_mirava(mirrors, domestic)
    unique: dict[str, tuple[str, str, str]] = {}
    # Hubs and mirrors first so their source label wins over the bulk list.
    for url, source in HUBS:
        unique.setdefault(url, (url, site_key(host_of(url)), source))
    for row in mirava + bulk:
        unique.setdefault(row[0], row)
    return {"rows": list(unique.values()), "bulk": len(bulk), "mirava": len(mirava), "mirava_skipped_foreign": skipped}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--domains", default="offline_bundle/initial/iran-hosted-domains.txt")
    parser.add_argument("--mirrors", default="offline_bundle/initial/mirava-mirrors.yaml")
    args = parser.parse_args()
    data = snapshot_rows(Path(args.domains), Path(args.mirrors))
    print(json.dumps({"entries": len(data["rows"]), "bulk": data["bulk"], "mirava": data["mirava"], "mirava_skipped_foreign": data["mirava_skipped_foreign"],
                      "geosite_binary": "present in the bundle, not imported (needs a reviewed protobuf parser)", "network_connections": 0}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
