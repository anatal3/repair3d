#!/usr/bin/env python3
"""Build data/seed/seed.tsv.gz: the initial database (online, before a shutdown).

Line: url <TAB> source <TAB> priority <TAB> note <TAB> kind
Every entry becomes "unverified"; nothing here claims that a site works.
"""

from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))

from rozaneh.urls import is_foreign_service, normalize, site_key  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--src", type=Path, required=True, help="folder with the downloaded lists")
    parser.add_argument("--out", type=Path, default=ROOT / "data/seed/seed.tsv.gz")
    args = parser.parse_args()
    src: Path = args.src
    rows: dict[str, tuple[str, int, str, str]] = {}
    counts: dict[str, int] = {}

    def add(url: str, source: str, priority: int, note: str = "", kind: str = "") -> None:
        clean = normalize(url)
        if not clean or is_foreign_service(site_key(clean)):
            return
        note = re.sub(r"\s+", " ", note).strip()
        counts[source] = counts.get(source, 0) + 1
        old = rows.get(clean)
        if old is None:
            rows[clean] = (source, priority, note, kind)
        elif priority > old[1]:
            rows[clean] = (source, priority, note or old[2], kind or old[3])

    # The two live pages you named, read again by the app itself in a shutdown.
    add("https://iran.chabokan.net/", "chabokan", 700, "فهرست میرورها و ابزارهای داخلی توسعه‌دهندگان", "directory")
    add("https://radio.9craft.ir/", "9craft", 700, "رادیو آنلاین ناین‌کرفت، پخش زنده موسیقی", "directory")
    for line in (ROOT / "data/seed/chabokan-links.txt").read_text("utf8").splitlines():
        if line.strip() and not line.startswith("#"):
            url, _, note = line.partition(" ")
            add(url, "chabokan", 650, note)

    # Your own list, if you made one before building the bundle.
    own = ROOT / "data/seed/my-sources.txt"
    if own.exists():
        for line in own.read_text("utf8").splitlines():
            if line.strip() and not line.startswith("#"):
                parts = line.split(None, 1)
                kind = "directory" if len(parts) > 1 and parts[1].startswith("directory") else ""
                add(parts[0], "user", 800, "", kind)

    # Mirava: package mirrors. Small, regular YAML, so no YAML package needed.
    mirrors = (src / "mirrors_list.yaml").read_text("utf8").split("\ndns_servers:")[0]
    for block in re.split(r"\n- name: ", mirrors)[1:]:
        name = block.split("\n", 1)[0].strip("'\" ")
        packages = " ".join(re.findall(r"^  - (.+)$", block, re.M))
        about = re.search(r"description: (.+?)(?=\n  \w+:|\Z)", block, re.S)
        for url in re.findall(r"url: (\S+)", block):
            add(url.strip("'\""), "mirava", 600, f"میرور {name}: {packages}. {about.group(1) if about else ''}")

    # awesome-iran: addresses and short names only (the list has no licence file).
    curated = src / "sites.json"
    if curated.exists():
        labels = {}
        tags_file = src / "tags.json"
        if tags_file.exists():
            raw = json.loads(tags_file.read_text("utf8"))
            items = raw if isinstance(raw, list) else raw.get("tags", [])
            labels = {item.get("id"): item.get("name", "") for item in items if isinstance(item, dict)}
        for site in json.loads(curated.read_text("utf8")):
            words = " ".join(filter(None, (labels.get(tag, "") for tag in site.get("tags", []))))
            add(site.get("mainLink") or "", "awesome-iran", 500, f"{site.get('name', '')} {words}")

    # Large domain lists.
    second = {
        line.split(":", 1)[1].strip()
        for line in (src / "chocolate4u-ir.txt").read_text("utf8").splitlines()
        if ":" in line
    }
    hosts = {site_key(url) for url in rows}
    for domain in (src / "bootmortis-domains.txt").read_text("utf8").split():
        if "." in domain and site_key(domain) not in hosts:
            add(f"https://{domain}/", "bootmortis", 60 if domain in second else 40)
    for domain in sorted(second):
        if "." in domain and normalize(f"https://{domain}/") not in rows and site_key(domain) not in hosts:
            add(f"https://{domain}/", "chocolate4u", 60)

    lines = [
        "\t".join((url, source, str(priority), note.replace("\t", " "), kind))
        for url, (source, priority, note, kind) in sorted(rows.items(), key=lambda item: (-item[1][1], item[0]))
    ]
    with gzip.GzipFile(args.out, "wb", compresslevel=9, mtime=0) as target:
        target.write("\n".join(lines).encode("utf8"))
    print(f"{len(lines)} entries -> {args.out}", counts)


if __name__ == "__main__":
    main()
