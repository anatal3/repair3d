"""Build the initial database file from public lists. RUN BEFORE A SHUTDOWN.

    python build_seed.py --cache DIR

This is the only code (with build_dictionary.py) that talks to GitHub. It never
runs on the installed machine. Everything it writes is "unverified": being on a
list says nothing about whether a site opens during a shutdown.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import ipaddress
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from peyda.extract import clean_url, host_of, parse  # noqa: E402

RAW = "https://raw.githubusercontent.com"
LISTS = {
    "iran-hosted-domains": ("https://github.com/bootmortis/iran-hosted-domains/releases/latest/download/domains.txt", "MIT"),
    "iran-v2ray-rules": (f"{RAW}/chocolate4u/Iran-v2ray-rules/release/ir.txt", "GPL-3.0"),
    "mirava": (f"{RAW}/MiravaOrg/Mirava/main/mirrors_list.yaml", "Apache-2.0"),
    "awesome-iran": (f"{RAW}/Ali-F-Harandi/awesome-iran/main/data/sites.json", "free to adapt and share (README)"),
    "awesome-iran-tags": (f"{RAW}/Ali-F-Harandi/awesome-iran/main/data/tags.json", "free to adapt and share (README)"),
    "ir-ranges": (f"{RAW}/Danialsamadi/iran-internet-monitor/main/ir.csv", "MIT"),
}
PAGES = {
    "chabokan": "https://iran.chabokan.net/",
    "radio9craft": "https://radio.9craft.ir/",
}
RANK = {"mirava": 90, "chabokan": 85, "awesome-iran": 70, "radio9craft": 40, "list": 10}
FOREIGN = re.compile(r"(^|\.)(google|github|npmjs|chrome|debian|ubuntu|docker|w3)\.(com|org|io)(:|$)")


def fetch(name: str, url: str, cache: Path) -> bytes | None:
    target = cache / name
    if target.exists():
        return target.read_bytes()
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "peyda-build/1.0"})
        with urllib.request.urlopen(request, timeout=60) as response:
            data = response.read()
    except OSError as error:
        print(f"  ! {name}: {error}", file=sys.stderr)
        return None
    target.write_bytes(data)
    return data


class Seed:
    def __init__(self) -> None:
        self.sites: dict[str, dict] = {}
        self.entries: dict[str, tuple[str, str]] = {}
        self.counts: dict[str, int] = {}

    def add(self, url: str, source: str, rank: int, title: str = "", descr: str = "", tags=()) -> None:
        cleaned = clean_url(url if "://" in url else f"https://{url}/")
        if not cleaned:
            return
        host = host_of(cleaned)
        if FOREIGN.search(host) or "." not in host:
            return
        self.counts[source] = self.counts.get(source, 0) + 1
        site = self.sites.get(host)
        if site is None:
            self.sites[host] = {
                "url": cleaned, "title": title, "descr": descr, "source": source,
                "rank": rank, "tags": list(dict.fromkeys(tags)),
            }
        else:
            if rank > site["rank"]:
                site.update(url=cleaned, rank=rank, source=source)
            elif rank == RANK["list"] and site["rank"] == rank:
                site["rank"] = rank + 2  # named by two independent lists
            site["title"] = site["title"] or title
            site["descr"] = site["descr"] or descr
            site["tags"] = list(dict.fromkeys([*site["tags"], *tags]))
        # Curated deep addresses (…/pypi/simple/) are kept beside the home page.
        if rank >= 40 and cleaned.split("/", 3)[3:] not in ([""], []):
            self.entries.setdefault(cleaned, (host, title))


def add_mirava(seed: Seed, text: str) -> None:
    import yaml

    for item in yaml.safe_load(text)["mirrors"]:
        packages = [str(p) for p in item.get("packages") or []]
        descr = f"{item.get('description') or ''} {'، '.join(packages)}".strip()
        for url in re.findall(r"https?://[^\s'\"<>)]+", json.dumps(item)):
            seed.add(url, "mirava", RANK["mirava"], item["name"], descr, ["مخزن_بسته"])


def add_awesome(seed: Seed, sites: str, tags: str) -> None:
    names = {t["id"]: t["name"].replace(" ", "_") for t in json.loads(tags)}
    data = json.loads(sites)
    for item in data if isinstance(data, list) else data["sites"]:
        rank = RANK["awesome-iran"] + (10 if item.get("recommended") else 0)
        own = [names[t] for t in item.get("tags") or [] if t in names]
        seed.add(item["mainLink"], "awesome-iran", rank, item["name"], item.get("description") or "", own)


def add_page(seed: Seed, name: str, url: str, markup: str | None, snapshot: Path) -> None:
    """A directory page: live if reachable from here, else the stored snapshot."""
    seed.add(url, name, RANK[name])
    links = parse(markup, url).links if markup else []
    if markup:
        links += [(u, "") for u in re.findall(r"https?://[\w.\-/:]+", markup)]
    if len(links) < 3 and snapshot.exists():
        links = [tuple((line.split("\t") + [""])[:2]) for line in snapshot.read_text("utf-8").splitlines()
                 if line and not line.startswith("#")]
    for link, title in links:
        seed.add(link, name, RANK[name], title)


def main() -> None:
    args = argparse.ArgumentParser()
    args.add_argument("--cache", type=Path, required=True)
    args.add_argument("--out", type=Path, default=Path(__file__).resolve().parent.parent / "data")
    options = args.parse_args()
    options.cache.mkdir(parents=True, exist_ok=True)
    got = {name: fetch(name, url, options.cache) for name, (url, _) in LISTS.items()}
    missing = [name for name, data in got.items() if data is None]
    if missing:
        sys.exit(f"could not download: {', '.join(missing)}")
    text = {name: data.decode("utf-8", "replace") for name, data in got.items()}

    seed = Seed()
    add_mirava(seed, text["mirava"])
    add_awesome(seed, text["awesome-iran"], text["awesome-iran-tags"])
    for name, url in PAGES.items():
        page = fetch(f"page-{name}", url, options.cache)
        add_page(seed, name, url, page.decode("utf-8", "replace") if page else None,
                 options.out / "snapshots" / f"{name}.tsv")
    for name in ("iran-hosted-domains", "iran-v2ray-rules"):
        for line in text[name].splitlines():
            domain = line.strip().removeprefix("domain:").removeprefix("full:").split("#")[0].strip()
            if domain and not domain.startswith(("regexp:", "keyword:")):
                seed.add(domain, name, RANK["list"])

    with gzip.GzipFile(options.out / "seed.tsv.gz", "wb", mtime=0) as raw:
        for host, s in sorted(seed.sites.items(), key=lambda kv: (-kv[1]["rank"], kv[0])):
            clean = [re.sub(r"[\t\r\n]+", " ", str(v)) for v in
                     (host, s["url"], s["source"], s["rank"], s["title"], s["descr"], ",".join(s["tags"]))]
            raw.write(("\t".join(clean) + "\n").encode())
    with gzip.GzipFile(options.out / "entries.tsv.gz", "wb", mtime=0) as raw:
        for url, (host, title) in sorted(seed.entries.items()):
            raw.write(f"{host}\t{url}\t{title}\n".encode())

    networks = []
    for row in csv.reader(text["ir-ranges"].splitlines()):
        if len(row) >= 2:
            first, last = ipaddress.ip_address(row[0]), ipaddress.ip_address(row[1])
            networks += ipaddress.summarize_address_range(first, last)
    ranges = list(ipaddress.collapse_addresses(networks))
    (options.out / "ir_ranges.txt").write_text("\n".join(map(str, ranges)) + "\n")

    (options.out / "seed.json").write_text(json.dumps({
        "built_at": int(time.time()), "sites": len(seed.sites), "entries": len(seed.entries),
        "listed_by_source": seed.counts, "ir_ranges": len(ranges),
        "origins": {**{n: {"url": u, "license": l} for n, (u, l) in LISTS.items()},
                    **{n: {"url": u} for n, u in PAGES.items()}},
    }, ensure_ascii=False, indent=1))
    print(f"{len(seed.sites):,} sites, {len(seed.entries):,} deep entries, {seed.counts}, {len(ranges)} ranges")


if __name__ == "__main__":
    main()
