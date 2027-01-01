"""Build the tag dictionary. RUN BEFORE A SHUTDOWN.

    python build_dictionary.py --cache DIR

No model is trained or shipped; the output is a plain word list. A Persian
Wikipedia title is only kept when real news text uses it, which removes most of
the three million titles that would never help anyone search.
"""
from __future__ import annotations

import argparse
import collections
import csv
import gzip
import io
import json
import lzma
import re
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from peyda.text import norm, tag_stream  # noqa: E402

HF = "https://huggingface.co/datasets"
FILES = {
    "fawiki-titles.gz": "https://dumps.wikimedia.org/fawiki/latest/fawiki-latest-all-titles-in-ns0.gz",
    "pn_summary.zip": f"{HF}/HooshvareLab/pn_summary/resolve/main/data/pn_summary.zip",
    "arman.parquet": f"{HF}/hezarai/arman-ner/resolve/main/data/train-00000-of-00001.parquet",
    "parstwiner.parquet": f"{HF}/hezarai/parstwiner/resolve/main/data/train-00000-of-00001.parquet",
    "pypi.json": "https://raw.githubusercontent.com/hugovk/top-pypi-packages/main/top-pypi-packages.min.json",
    "linguist.yml": "https://raw.githubusercontent.com/github-linguist/linguist/main/lib/linguist/languages.yml",
    "debian.xz": "https://deb.debian.org/debian/dists/stable/main/binary-amd64/Packages.xz",
    "hazm-words.dat": "https://raw.githubusercontent.com/roshan-research/hazm/master/hazm/data/words.dat",
    "hazm-stop.dat": "https://raw.githubusercontent.com/roshan-research/hazm/master/hazm/data/stopwords.dat",
    "npm.js": "https://raw.githubusercontent.com/wooorm/npm-high-impact/main/lib/top-download.js",
    "en_50k.txt": "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt",
}
PERSIAN = re.compile(r"[آ-ی]")
ARTICLES = 100_000


def get(name: str, cache: Path) -> Path:
    path = cache / name
    if not path.exists():
        request = urllib.request.Request(FILES[name], headers={"User-Agent": "peyda-build/1.0"})
        with urllib.request.urlopen(request, timeout=300) as response:
            path.write_bytes(response.read())
    return path


def hashtag(text: str) -> str:
    """Old Wikipedia redirects still use Arabic ي and ك; tags are shown with Persian letters."""
    return re.sub(r"\s+", "_", text.strip()).translate(str.maketrans("يىك", "ییک"))


class Dictionary:
    def __init__(self) -> None:
        self.rows: dict[str, tuple[str, str, float]] = {}

    def add(self, phrase: str, tag: str, category: str, weight: float) -> None:
        key = tag_stream(phrase).strip()
        if len(key) >= 2 and key not in self.rows and not key.replace(" ", "").isdigit():
            self.rows[key] = (hashtag(tag), category, weight)


def wiki_titles(path: Path, stop: set[str]) -> dict[str, str]:
    titles: dict[str, str] = {}
    with gzip.open(path, "rt", encoding="utf-8") as lines:
        next(lines)
        for line in lines:
            title = line.rstrip("\n").replace("_", " ")
            if "ابهام" in title:
                continue
            title = re.sub(r"\s*\(.*?\)\s*$", "", title)
            if not 3 <= len(title) <= 45 or not PERSIAN.search(title) or "،" in title:
                continue
            key = norm(title)
            if key.count(" ") > 3 or key[0].isdigit() or key in stop:
                continue
            titles.setdefault(key, title)
    return titles


def news_counts(path: Path, titles: dict[str, str]) -> collections.Counter:
    counts: collections.Counter = collections.Counter()
    csv.field_size_limit(10_000_000)
    with zipfile.ZipFile(path) as archive, archive.open("pn_summary/train.csv") as raw:
        reader = csv.DictReader(io.TextIOWrapper(raw, "utf-8"), delimiter="\t")
        column = "article" if "article" in (reader.fieldnames or []) else reader.fieldnames[-1]
        for index, row in enumerate(reader):
            if index >= ARTICLES:
                break
            tokens = tag_stream((row[column] or "")[:6000]).split()
            seen = set()
            for i in range(len(tokens)):
                phrase = tokens[i]
                seen.add(phrase)
                for j in range(i + 1, min(i + 4, len(tokens))):
                    phrase += " " + tokens[j]
                    seen.add(phrase)
            counts.update(p for p in seen if p in titles)
    return counts


def label_names(metadata: dict):
    """Number -> "B-pers". Without published names, odd numbers begin an entity and even ones continue it."""
    info = json.loads(metadata.get(b"huggingface", b"{}")).get("info", {}).get("features", {})
    column = info.get("ner_tags") or {}
    listed = (column.get("feature") or column).get("names") if isinstance(column, dict) else None

    def name(tag) -> str:
        if not isinstance(tag, int):
            return str(tag)
        if listed:
            return listed[tag] if 0 <= tag < len(listed) else "O"
        return "O" if tag <= 0 else f"{'B' if tag % 2 else 'I'}-{(tag + 1) // 2}"

    return name


def entities(path: Path) -> collections.Counter:
    import pyarrow.parquet as pq

    found: collections.Counter = collections.Counter()
    table = pq.read_table(path)
    names = label_names(table.schema.metadata or {})
    for row in table.to_pylist():
        tokens, tags = row["tokens"], [names(t) for t in row.get("ner_tags") or row.get("tags") or []]
        current: list[str] = []
        kind = ""
        for token, tag in [*zip(tokens, tags), ("", "O")]:
            tag = str(tag)
            if tag.startswith("I-") and current:
                current.append(token)
                continue
            if len(current) >= 1 and kind:
                found[(" ".join(current), kind)] += 1
            current, kind = ([token], tag[2:].lower()) if tag.startswith("B-") else ([], "")
    return found


KINDS = {"pers": "شخص", "per": "شخص", "loc": "مکان", "fac": "مکان", "org": "سازمان", "event": "رویداد",
         "pro": "محصول", "pog": "سازمان", "nat": "ملیت"}


def main() -> None:
    args = argparse.ArgumentParser()
    args.add_argument("--cache", type=Path, required=True)
    args.add_argument("--out", type=Path, default=Path(__file__).resolve().parent.parent / "data")
    options = args.parse_args()
    options.cache.mkdir(parents=True, exist_ok=True)
    started = time.time()
    out = Dictionary()
    stats: dict[str, int] = {}

    def mark(name: str) -> None:
        stats[name] = len(out.rows) - sum(stats.values())
        print(f"{time.time() - started:6.0f}s {name}: +{stats[name]:,}", flush=True)

    for line in (options.out / "core.tsv").read_text("utf-8").splitlines():
        if line and not line.startswith("#"):
            tag, category, spellings = line.split("\t")
            own_name = [] if tag.startswith("~") else [tag.replace("_", " ")]
            for phrase in [*own_name, *spellings.split(",")]:
                out.add(phrase, tag.lstrip("~"), category, 3.0)
    mark("core")

    common_en = {line.split()[0] for line in get("en_50k.txt", options.cache).read_text("utf-8").splitlines()[:25_000]}
    linguist = get("linguist.yml", options.cache).read_text("utf-8")
    for name in re.findall(r"^([A-Z][^:\n]*):$", linguist, re.M):
        if len(name) >= 3 and name.lower() not in common_en:
            out.add(name.strip('"'), name.strip('"'), "زبان_برنامه‌نویسی", 1.6)
    mark("programming languages")

    for row in json.loads(get("pypi.json", options.cache).read_text())["rows"]:
        name = row["project"]
        if len(name) >= 4 and name.lower() not in common_en:
            out.add(name, name.lower(), "بسته‌ی_پایتون", 1.3)
    mark("python packages")

    for name in re.findall(r"^\s+'([a-z0-9@/._-]+)'", get("npm.js", options.cache).read_text("utf-8"), re.M):
        if len(name) >= 4 and "@" not in name and name not in common_en:
            out.add(name, name, "بسته‌ی_جاوااسکریپت", 1.2)
    mark("javascript packages")

    package: dict[str, str] = {}
    with lzma.open(get("debian.xz", options.cache), "rt", encoding="utf-8") as lines:
        for line in lines:
            if line == "\n":
                name = package.get("Package", "")
                if ("role::program" in package.get("Tag", "") and len(name) >= 4 and name not in common_en
                        and not name.startswith("lib")):
                    out.add(name, name, "نرم‌افزار", 1.1)
                package = {}
            elif line[0] not in " \t":
                key, _, value = line.partition(":")
                package[key] = value.strip()
            elif "Tag" in package:
                package["Tag"] += line
    mark("linux software")

    stop = {norm(w) for w in get("hazm-stop.dat", options.cache).read_text("utf-8").split()}
    frequency: dict[str, int] = {}
    for line in get("hazm-words.dat", options.cache).read_text("utf-8").splitlines():
        parts = line.split("\t")
        if len(parts) >= 3:
            frequency[norm(parts[0])] = int(parts[1] or 0)

    for source in ("arman.parquet", "parstwiner.parquet"):
        for (phrase, kind), count in entities(get(source, options.cache)).items():
            key = norm(phrase)
            if len(key) >= 3 and key not in stop and (" " in key or count >= 3 and len(key) >= 4 and frequency.get(key, 0) < 400_000):
                out.add(phrase, phrase, KINDS.get(kind, "نام"), 1.2)
        mark(f"named entities ({source.split('.')[0]})")

    titles = wiki_titles(get("fawiki-titles.gz", options.cache), stop)
    print(f"{time.time() - started:6.0f}s {len(titles):,} candidate titles", flush=True)
    counts = news_counts(get("pn_summary.zip", options.cache), titles)
    for key, count in counts.items():
        if " " in key:
            parts = key.split()
            if parts[0] in stop or parts[-1] in stop or any(p.isdigit() for p in parts):
                continue  # "شماره ۱۰" is a Wikipedia title, not a topic
            keep = True
        else:
            # Single everyday words make useless tags; rare or technical ones are fine.
            keep = 2 <= count <= ARTICLES * 0.01 and len(key) >= 4 and frequency.get(key, 0) < 400_000
        if keep:
            out.add(key, titles[key], "دانشنامه", 1.0 if " " in key else 0.7)
    mark("Persian Wikipedia titles seen in news")

    with gzip.GzipFile(options.out / "dictionary.tsv.gz", "wb", mtime=0) as raw:
        for phrase, (tag, category, weight) in sorted(out.rows.items()):
            raw.write(f"{phrase}\t{tag}\t{category}\t{weight}\n".encode())
    (options.out / "dictionary.json").write_text(json.dumps({
        "built_at": int(time.time()), "phrases": len(out.rows), "added_by_source": stats, "origins": FILES,
        "licenses": "Wikipedia titles CC BY-SA 4.0; pn_summary MIT; ARMAN CC BY 4.0; hazm MIT; linguist MIT; "
                    "ParsTwiNER, top-pypi-packages and Debian metadata: names only",
    }, ensure_ascii=False, indent=1))
    print(f"{len(out.rows):,} phrases")


if __name__ == "__main__":
    main()
