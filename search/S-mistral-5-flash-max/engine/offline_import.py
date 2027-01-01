#!/usr/bin/env python3
"""Import trusted pre-shutdown snapshots; never performs network access.

Use --postgres-tsv to produce a file for the platform's one-time psql bootstrap,
or --db to populate the engine's isolated SQLite index. No geosite binary is
parsed by guesswork; its format must be provisioned/reviewed separately.
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
from urllib.parse import urlsplit

try:
    from .config import canonicalize_url, host_of
    from .store import Store
except ImportError:
    from config import canonicalize_url, host_of
    from store import Store


def registrable(host: str) -> str:
    labels = host.split(".")
    if len(labels) >= 3 and labels[-2] in {"co", "ac", "gov", "org", "net"} and labels[-1] == "ir":
        return ".".join(labels[-3:])
    return ".".join(labels[-2:]) if len(labels) >= 2 else host


def read_domestic_domains(path: Path) -> tuple[list[tuple[str, str, str]], set[str]]:
    rows: list[tuple[str, str, str]] = []
    hosts: set[str] = set()
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        value = raw.strip()
        if not value or value.startswith("#") or value.startswith(("*.", ".", "+")):
            continue
        # The release file is a domain list, not a URL/path wordlist.
        if "/" in value or ":" in value or any(ch.isspace() for ch in value):
            continue
        url = canonicalize_url("https://" + value)
        host = host_of(url)
        if not url or not host or "." not in host:
            continue
        hosts.add(host)
        hosts.add(registrable(host))
        rows.append((url, host.removeprefix("www."), "bootmortis/iran-hosted-domains"))
    return rows, hosts


def read_mirava(path: Path, domestic: set[str]) -> tuple[list[tuple[str, str, str]], int]:
    rows: list[tuple[str, str, str]] = []
    skipped = 0
    in_mirrors = False
    name = ""
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        if raw.startswith("dns_servers:"):
            break
        if raw.startswith("mirrors:"):
            in_mirrors = True
            continue
        if not in_mirrors:
            continue
        stripped = raw.strip()
        if stripped.startswith("- name:"):
            name = stripped.split(":", 1)[1].strip().strip("'\"")
        if not stripped.startswith("url:"):
            continue
        candidate = stripped.split(":", 1)[1].strip().strip("'\"")
        url = canonicalize_url(candidate)
        host = host_of(url).removeprefix("www.")
        # Mirava also contains global validation candidates. Only import a host
        # independently present in the Iranian list or under the domestic .ir TLD.
        if not url or not (host.endswith(".ir") or host in domestic or registrable(host) in domestic):
            skipped += 1
            continue
        rows.append((url, host, f"MiravaOrg/Mirava:{name}" if name else "MiravaOrg/Mirava"))
    return rows, skipped


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--domains", default="offline_bundle/initial/iran-hosted-domains.txt")
    parser.add_argument("--mirrors", default="offline_bundle/initial/mirava-mirrors.yaml")
    parser.add_argument("--db")
    parser.add_argument("--postgres-tsv")
    args = parser.parse_args()
    rows, domestic = read_domestic_domains(Path(args.domains))
    mirava, skipped = read_mirava(Path(args.mirrors), domestic)
    rows.extend(mirava)
    rows.extend([("https://iran.chabokan.net/", "iran.chabokan.net", "chabokan"), ("https://radio.9craft.ir/", "radio.9craft.ir", "9craft")])
    # URL is the deduplication key; preserve the first source/title deterministically.
    unique: dict[str, tuple[str, str, str]] = {}
    for url, domain, source in rows:
        unique.setdefault(url, (url, domain, source))
    rows = list(unique.values())
    if args.postgres_tsv:
        with Path(args.postgres_tsv).open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle, delimiter="\t", lineterminator="\n")
            writer.writerows(rows)
    if args.db:
        store = Store(args.db)
        store.add_sites_bulk(rows)
        store.close()
    print(json.dumps({"ok": True, "entries": len(rows), "domestic_reference_hosts": len(domestic), "mirava_foreign_or_unverified_skipped": skipped, "geosite_binary": "not parsed; provision a reviewed protobuf parser before import", "network_connections": 0}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
