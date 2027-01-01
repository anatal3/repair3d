"""Builds seed/sites.tsv.gz, the initial database. Run while still online.

    python engine/tools/build_seed.py --cache /tmp/seed-cache

Files already in the cache folder are not downloaded again. A source that cannot
be reached is reported and skipped; the others still count.
"""

from __future__ import annotations

import argparse
import gzip
import html
import json
import re
import sys
import urllib.request
from pathlib import Path

import yaml

ENGINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ENGINE))

from rozaneh import config, urls  # noqa: E402

RAW = "https://raw.githubusercontent.com"
RELEASE = "https://github.com/bootmortis/iran-hosted-domains/releases/latest/download"
FILES = {
    "domains.txt": f"{RELEASE}/domains.txt",
    "ads.txt": f"{RELEASE}/clash_rules_ads.txt",
    "category-ir.txt": f"{RAW}/chocolate4u/Iran-v2ray-rules/release/category-ir.txt",
    "mirava.yaml": f"{RAW}/MiravaOrg/Mirava/main/mirrors_list.yaml",
    "rahyab.json": f"{RAW}/Ali30mhi/rahyab/main/mirrors.json",
    "awesome-iran.json": f"{RAW}/Ali-F-Harandi/awesome-iran/main/data/sites.json",
    "begard-1.txt": f"{RAW}/iamnotmamad/begard-search-engine/main/seeds/persian-sites.txt",
    "begard-2.txt": f"{RAW}/iamnotmamad/begard-search-engine/main/seeds/persian-sites-extra.txt",
    "begard-3.txt": f"{RAW}/iamnotmamad/begard-search-engine/main/seeds/persian-sites-more.txt",
    "chabokan.html": "https://iran.chabokan.net/",
}
FOREIGN_MIRRORS = {"goproxy.cn", "goproxy.io", "archive.ubuntu.com", "security.ubuntu.com"}
_LINK = re.compile(r"""(?:href=["']|\b)(https?://[^\s"'<>،)]+)""")


def fetch(cache: Path) -> dict[str, str]:
    texts = {}
    cache.mkdir(parents=True, exist_ok=True)
    for name, url in FILES.items():
        path = cache / name
        if not path.exists():
            try:
                request = urllib.request.Request(url, headers={"User-Agent": "rozaneh-bundle"})
                with urllib.request.urlopen(request, timeout=60) as reply:
                    path.write_bytes(reply.read())
            except OSError as exc:
                print(f"  skipped {name}: {exc}")
                continue
        texts[name] = path.read_text(encoding="utf-8", errors="replace")
    return texts


class Seeds:
    def __init__(self):
        self.rows: dict[str, dict] = {}
        self.blocked = config.blocked_suffixes()
        self.per_source: dict[str, int] = {}

    def add(self, url: str, source: str, priority: int, title="", description="", keywords="") -> None:
        url = urls.normalize(url if "://" in url else f"https://{url}")
        if not url:
            return
        host = urls.host_of(url).split(":")[0]
        labels = host.split(".")
        if len(labels) < 2 or urls.is_ip(host) or host in FOREIGN_MIRRORS:
            return
        if any(".".join(labels[i:]) in self.blocked for i in range(len(labels) - 1)):
            return
        self.per_source[source] = self.per_source.get(source, 0) + 1
        old = self.rows.get(url)
        if old:
            for key, value in (("title", title), ("description", description), ("keywords", keywords)):
                if value and value not in old[key]:
                    old[key] = f"{old[key]} {value}".strip() if key == "keywords" else old[key] or value
            old["priority"] = max(old["priority"], priority)
            return
        self.rows[url] = {"title": title, "description": description, "keywords": keywords,
                          "source": source, "priority": priority}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, required=True)
    args = parser.parse_args()
    texts = fetch(args.cache)
    seeds = Seeds()

    if "mirava.yaml" in texts:
        for mirror in yaml.safe_load(texts["mirava.yaml"])["mirrors"]:
            seeds.add(mirror["url"], "MiravaOrg/Mirava", 100, mirror["name"], mirror.get("description") or "",
                      " ".join(mirror.get("packages") or []) + " mirror میرور مخزن")
    if "rahyab.json" in texts:
        for kind, mirrors in json.loads(texts["rahyab.json"]).items():
            for mirror in mirrors:
                seeds.add(mirror["url"], "Ali30mhi/rahyab", 100, mirror["name"], "", f"{kind} mirror میرور")
    captured = ENGINE / "seed" / "chabokan-links.txt"
    page = texts.get("chabokan.html", "") or captured.read_text(encoding="utf-8")
    for link in dict.fromkeys(_LINK.findall(html.unescape(page))):
        if not urls.is_binary(link):
            seeds.add(link.split("?utm_")[0], "iran.chabokan.net", 100)
    seeds.add("https://iran.chabokan.net/", "iran.chabokan.net", 100, "ابزارهای برنامه‌نویسی چابکان",
              "فهرست سرویس‌ها و میرورهای داخلی برای زمان قطع اینترنت", "میرور مخزن برنامه‌نویسی mirror")
    seeds.add("https://radio.9craft.ir/", "radio.9craft.ir", 100, "رادیو آنلاین ناین‌کرفت",
              "پخش زنده موسیقی پاپ، رپ، راک، لوفای، فانک، بلوز، کانتری و موسیقی متن", "رادیو موسیقی آهنگ")
    extra = ENGINE / "seed" / "extra_urls.txt"
    if extra.exists():
        for line in extra.read_text(encoding="utf-8").splitlines():
            if line.strip() and not line.startswith("#"):
                seeds.add(line.strip(), "افزوده‌ی شما", 100)
    if "awesome-iran.json" in texts:
        for site in json.loads(texts["awesome-iran.json"]):
            seeds.add(site["mainLink"], "Ali-F-Harandi/awesome-iran", 75 if site.get("recommended") else 70,
                      site["name"], site.get("description") or "")
            for link in site.get("customLinks") or []:
                address = link.get("url") or link.get("link") if isinstance(link, dict) else link
                if address:
                    seeds.add(address, "Ali-F-Harandi/awesome-iran", 65, site["name"])
    for name in ("begard-1.txt", "begard-2.txt", "begard-3.txt"):
        for line in texts.get(name, "").splitlines():
            line = line.split("#")[0].strip()
            if line:
                seeds.add(line.split()[0], "begard-search-engine", 60)

    ads = {line.strip().lstrip("+.") for line in texts.get("ads.txt", "").splitlines() if not line.startswith("#")}
    shared = {line.split(":", 1)[1].split(":@")[0].strip()
              for line in texts.get("category-ir.txt", "").splitlines() if line.startswith("domain:")}
    listed = {line.strip() for line in texts.get("domains.txt", "").splitlines() if line.strip()}
    for host in sorted(listed | shared):
        if host in ads:
            continue
        both = host in listed and host in shared
        source = "bootmortis/iran-hosted-domains" if host in listed else "chocolate4u/Iran-v2ray-rules"
        seeds.add(host, source, 25 if both else 20)

    out = ENGINE / "seed" / "sites.tsv.gz"
    ordered = sorted(seeds.rows.items(), key=lambda item: (-item[1]["priority"], item[0]))
    with gzip.GzipFile(out, "wb", mtime=0) as raw:
        for url, row in ordered:
            cells = [url, row["title"], row["description"], row["keywords"], row["source"], str(row["priority"])]
            raw.write(("\t".join(" ".join(c.split()) for c in cells) + "\n").encode("utf-8"))
    print(f"{len(ordered)} addresses -> {out} ({out.stat().st_size // 1024} KB)")
    for source, count in sorted(seeds.per_source.items(), key=lambda i: -i[1]):
        print(f"  {count:>7}  {source}")


if __name__ == "__main__":
    main()
