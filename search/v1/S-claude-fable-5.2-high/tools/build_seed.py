"""Builds the initial database BEFORE a shutdown, from the public lists.

    python tools/build_seed.py --work DIR [--with-irwatch]

DIR holds the downloaded inputs (see bundle/fetch-inputs.sh). Every site is
written as "unverified". Output: engine/seed/seed.db.gz, engine/seed/ir-cidr.txt,
engine/roozaneh/chars.json.
"""
import argparse
import ast
import glob
import gzip
import ipaddress
import json
import re
import shutil
import sqlite3
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
SEED = ROOT / "engine/seed"


# --- the four protobuf messages v2ray's .dat files use, read by hand ---------
def fields(buf: bytes):
    i = 0
    while i < len(buf):
        key, i = varint(buf, i)
        if key & 7 == 2:
            size, i = varint(buf, i)
            yield key >> 3, buf[i:i + size]
            i += size
        elif key & 7 == 0:
            value, i = varint(buf, i)
            yield key >> 3, value
        else:
            raise ValueError("unexpected wire type")


def varint(buf: bytes, i: int):
    out = shift = 0
    while True:
        byte = buf[i]
        i += 1
        out |= (byte & 0x7F) << shift
        if byte < 0x80:
            return out, i
        shift += 7


def dat_entries(path: Path, wanted: set[str]):
    for _, entry in fields(path.read_bytes()):
        name, items = "", []
        for number, value in fields(entry):
            if number == 1:
                name = value.decode().lower()
            elif number == 2:
                items.append(value)
        if name in wanted:
            for item in items:
                yield name, dict(fields(item))


def write_chars(repos: Path) -> None:
    source = (repos / "roshan-research_hazm/hazm/constants.py").read_text("utf-8")
    table = {t.targets[0].id: ast.literal_eval(t.value) for t in ast.parse(source).body
             if isinstance(t, ast.Assign) and t.targets[0].id.startswith("TRANSLATION_")}
    letters = {a: b for a, b in zip(table["TRANSLATION_SRC"], table["TRANSLATION_DST"]) if a != b}
    letters.update({"أ": "ا", "إ": "ا", "ٱ": "ا", "ة": "ه", "ۀ": "ه", "ؤ": "و", "ئ": "ی", "ي": "ی", "ك": "ک", "ى": "ی"})
    digits = {c: str(i) for row in ("۰۱۲۳۴۵۶۷۸۹", "٠١٢٣٤٥٦٧٨٩") for i, c in enumerate(row)}
    remove = "ـ" + "".join(map(chr, [*range(0x610, 0x61B), *range(0x64B, 0x660), 0x670,
                                      *range(0x6D6, 0x6DD), *range(0x6DF, 0x6E5), 0x6E7, 0x6E8, *range(0x6EA, 0x6EE)]))
    out = {"_source": "letters: hazm constants.py, MIT, (c) 2013 Alireza Nourian / Roshan Research; hamza forms added",
           "letters": letters, "digits": digits, "remove": remove}
    (ROOT / "engine/roozaneh/chars.json").write_text(json.dumps(out, ensure_ascii=False, indent=0), "utf-8")


def write_ranges(work: Path) -> int:
    nets = []
    for _, cidr in dat_entries(work / "geoip-lite.dat", {"ir"}):
        ip = cidr[1]
        if len(ip) == 4:
            nets.append(ipaddress.ip_network((ip, cidr.get(2, 0)), strict=False))
    merged = sorted(ipaddress.collapse_addresses(nets))
    head = "# Iranian IPv4 ranges, geoip:ir from chocolate4u/Iran-v2ray-rules (GPL-3.0)\n"
    (SEED / "ir-cidr.txt").write_text(head + "\n".join(map(str, merged)) + "\n")
    return len(merged)


PACKAGE_TAGS = [  # Mirava "packages" value -> our tag
    (r"python|pypi|\bpip\b|conda", "پایتون"), (r"npm|yarn|node", "جاوااسکریپت"),
    (r"docker|registry|quay|k8s|kube", "داکر"), (r"maven|gradle|java", "جاوا"),
    (r"composer|packagist|php", "پی اچ پی"), (r"nuget|dotnet", "دات نت"), (r"android", "اندروید"),
    (r"ubuntu|debian|kali|centos|fedora|rocky|alma|arch|alpine|mint|suse|apt|rpm|yum|dnf|linux|manjaro|epel", "لینوکس"),
]


def main() -> None:
    args = argparse.ArgumentParser()
    args.add_argument("--work", type=Path, required=True)
    args.add_argument("--with-irwatch", action="store_true",
                      help="also add IrWatch's certificate-log names (that repo has no licence: personal use only)")
    args = args.parse_args()
    repos = args.work / "repos"
    write_chars(repos)
    print("iran ranges:", write_ranges(args.work))

    from roozaneh.netinfo import clean_host, is_foreign_service, is_reserved
    from roozaneh.text import normalize

    sites: dict[str, dict] = {}

    def add(value: str, source: str, priority: int, title: str = "", tags: tuple = ()) -> None:
        url = value if "://" in value else ""
        host = clean_host(urlsplit(value).hostname or "" if url else value)
        if not host or is_reserved(host) or is_foreign_service(host):
            return
        row = sites.setdefault(host, {"source": source, "priority": priority, "title": "", "tags": set(), "urls": set()})
        if priority > row["priority"]:
            row.update(source=source, priority=priority)
        row["title"] = row["title"] or title
        row["tags"].update(tags)
        if url and (urlsplit(url).path.strip("/") or urlsplit(url).query):
            row["urls"].add(url)

    # MiravaOrg/Mirava (Apache-2.0): mirrors with the package types they carry
    text = (repos / "MiravaOrg_Mirava/mirrors_list.yaml").read_text("utf-8").split("\ndns_servers:")[0]
    for block in re.split(r"\n- name: ", text)[1:]:
        lines = block.splitlines()
        url = next((ln.split("url:", 1)[1].strip() for ln in lines if ln.strip().startswith("url:")), "")
        packages = " ".join(ln.strip()[2:] for ln in lines if re.match(r"^\s+- ", ln)).lower()
        tags = {"مخزن"} | {tag for pattern, tag in PACKAGE_TAGS if re.search(pattern, packages)}
        if url:
            add(url, "mirava", 90, lines[0].strip("'\" "), tuple(tags))
    # the two pages named for the initial database, read by hand (see the file)
    for line in (SEED / "extra-sites.tsv").read_text("utf-8").splitlines():
        if line and not line.startswith("#"):
            url, title, tags, source = (line.split("\t") + ["", "", ""])[:4]
            add(url, source, 85, title, tuple(t for t in tags.split("|") if t))
    # awesome-iran has no licence: only the address and the site's name are used
    for site in json.loads((repos / "Ali-F-Harandi_awesome-iran/data/sites.json").read_text("utf-8")):
        add(site["mainLink"], "awesome-iran", 80, site.get("name", ""))
    # bootmortis/iran-hosted-domains (MIT), without its ad servers
    ads = set((args.work / "ads.txt").read_text().split()) if (args.work / "ads.txt").exists() else set()
    for domain in (args.work / "domains.txt").read_text().split():
        if domain not in ads:
            add(domain, "bootmortis", 10)
    # chocolate4u/Iran-v2ray-rules (GPL-3.0): geosite category-ir = inactive names removed
    active = 0
    for _, item in dat_entries(args.work / "geosite.dat", {"category-ir"}):
        if item.get(1, 0) in (2, 3):
            domain = item[2].decode()
            add(domain, "chocolate4u", 20)
            active += 1
    print("geosite category-ir:", active)
    if args.with_irwatch:
        names: set[str] = set()
        for file in glob.glob(str(repos / "GhostFlagged_IrWatch/data/*.json")):
            data = json.load(open(file, encoding="utf-8"))
            names.update(x for x in data if isinstance(x, str))
        for name in names:
            add(".".join(name.replace("*.", "").split(".")[-2:]), "irwatch", 5)

    db_path = SEED / "seed.db"
    db_path.unlink(missing_ok=True)
    db = sqlite3.connect(db_path)
    db.executescript((ROOT / "engine/roozaneh/schema.sql").read_text("utf-8"))
    now = int(time.time() * 1000)
    db.execute("INSERT INTO meta VALUES ('kind','real'),('schema','1'),('seed_built_at',?)", (str(now),))
    for host, row in sorted(sites.items(), key=lambda kv: (-kv[1]["priority"], kv[0])):
        cur = db.execute("INSERT INTO sites (host,title,source,priority,added_at) VALUES (?,?,?,?,?)",
                         (host, row["title"], row["source"], row["priority"], now))
        db.executemany("INSERT OR IGNORE INTO site_urls VALUES (?,?,?)", [(cur.lastrowid, u, row["source"]) for u in row["urls"]])
        db.executemany("INSERT OR IGNORE INTO tags VALUES (?,0,?,5)", [(cur.lastrowid, normalize(t)) for t in row["tags"]])
    db.executemany("INSERT INTO sources (url,kind,title,added_at) VALUES (?,?,?,?)", [
        ("https://search.bertina.ir/search?q={query}", "bertina", "جستجوی برتینا", now),
        ("https://iran.chabokan.net/", "directory", "چابکان", now),
        ("https://radio.9craft.ir/", "directory", "ناین‌کرفت", now),
    ])
    db.commit()
    counts = db.execute("SELECT source, COUNT(*) FROM sites GROUP BY 1 ORDER BY 2 DESC").fetchall()
    db.execute("VACUUM")
    db.close()
    with open(db_path, "rb") as src, gzip.GzipFile(SEED / "seed.db.gz", "wb", 9, mtime=0) as dst:
        shutil.copyfileobj(src, dst)
    print("sites:", len(sites), counts)
    print("seed.db", db_path.stat().st_size, "gz", (SEED / "seed.db.gz").stat().st_size)
    db_path.unlink()


if __name__ == "__main__":
    main()
