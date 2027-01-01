"""Builds the tag dictionary BEFORE a shutdown (no model, plain counting).

    python tools/build_dictionary.py --work DIR

Persian nouns come from hazm, names and phrases from Persian Wikipedia titles
that really occur in the pn_summary news corpus, English nouns from WordNet, and
package names from PyPI and Debian. The news corpus also supplies document
frequencies, so rare words outrank common ones.
Output: engine/seed/dictionary.tsv.gz  (term, category, weight 0..1)
"""
import argparse
import csv
import gzip
import io
import json
import math
import multiprocessing as mp
import re
import sys
import zipfile
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
from roozaneh.text import normalize, tokens  # noqa: E402

csv.field_size_limit(10**9)
EN_STOP = set("""a about above after again all also am an and any are as at be because been before being below between both but by
can could did do does doing down during each few for from further get had has have having he her here hers him his how i if in
into is it its itself just like make many may me more most much must my no nor not now of off on once one only or other our out
over own per same she should so some such than that the their them then there these they this those through to too two under until
up us use used using very via was we well were what when where which while who whom why will with within without would yes you your
new home page site web www http https html php click menu close open next back more info view read name year day time way people
man thing part case lot end work life world hand place number point kind sort line set list item items key value type data file
self main base core common utils util test tests example examples index first last best good great free top left right side order
version total size color login sign register password username user users account search share print comment comments reply post
posts tag tags category categories privacy policy terms contact copyright reserved rights powered loading submit send email
address phone date text image images link links content body title head header footer section""".split())
CANDIDATES: set[str] = set()


def count(texts: list[str]) -> Counter:
    seen_in: Counter = Counter()
    for text in texts:
        words = tokens(text)
        found = set(words)
        for size in (2, 3):
            found.update(g for g in (" ".join(words[i:i + size]) for i in range(len(words) - size + 1)) if g in CANDIDATES)
        seen_in.update(found)
    return seen_in


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--work", type=Path, required=True)
    work = parser.parse_args().work
    hazm = work / "repos/roshan-research_hazm/hazm/data"

    articles: list[str] = []
    with zipfile.ZipFile(work / "pn_summary.zip") as archive:
        for name in archive.namelist():
            if name.endswith(".csv") and "__MACOSX" not in name:
                rows = csv.DictReader(io.TextIOWrapper(archive.open(name), "utf-8"), delimiter="\t")
                articles += [f"{r.get('title') or ''} {r.get('article') or ''}" for r in rows]
    print("news articles:", len(articles))

    titles = set()
    with gzip.open(work / "fawiki.gz", "rt", encoding="utf-8") as handle:
        for line in handle:
            words = tokens(line.replace("_", " "))
            if 1 <= len(words) <= 3 and "(" not in line and not all(w.isdigit() for w in words):
                titles.add(" ".join(words))
    print("wikipedia titles:", len(titles))
    CANDIDATES.update(titles)

    chunks = [articles[i::64] for i in range(64)]
    df: Counter = Counter()
    with mp.get_context("fork").Pool() as pool:
        for part in pool.imap_unordered(count, chunks):
            df.update(part)
    total = len(articles)

    def weight(term: str, default: float = 0.8) -> float:
        n = df.get(term, 0)
        return round(math.log((total + 1) / (n + 1)) / math.log(total + 1), 3) if n else default

    stop = {normalize(x) for x in (hazm / "stopwords.dat").read_text("utf-8").split("\n")} | EN_STOP
    common = {w for w, n in df.most_common(1500) if " " not in w}
    entries: dict[str, tuple[str, float]] = {}

    def add(term: str, category: str, value: float | None = None) -> None:
        words = tokens(term)
        term = " ".join(words)
        if not 3 <= len(term) <= 60 or max(map(len, words)) < 3 or term in entries or term in stop or all(w.isdigit() or w in stop for w in words):
            return
        entries[term] = (category, value if value is not None else weight(term))

    # 1. topics written for this project win every tie
    for line in (ROOT / "engine/seed/topics.tsv").read_text("utf-8").splitlines():
        canonical, synonyms = line.split("\t")
        for word in synonyms.split("|"):
            entries[" ".join(tokens(word))] = (f"topic:{canonical}", 1.0)
    # 2. packages: the category later routes a search to mirrors. Names that are
    #    also ordinary words ("simple", "click") keep the route but make poor tags.
    with zipfile.ZipFile(work / "wordnet.zip") as archive:
        ordinary = {line.split(" ", 1)[0].replace("_", " ") for name in archive.namelist() if "/index." in name and "sense" not in name
                    for line in archive.read(name).decode().splitlines()}
    for row in json.loads((work / "pypi.json").read_text())["rows"]:
        name = row["project"]
        if normalize(name) not in EN_STOP:
            add(name, "pypi", 0.2 if normalize(name) in ordinary else 0.95)
    with gzip.open(work / "popcon.gz", "rt", errors="replace") as handle:
        packages = [ln.split()[1] for ln in handle if re.match(r"^\d+\s+[a-z]", ln)]
    for name in packages[:12000]:
        if not re.search(r"^lib|-(dev|doc|data|common|dbg|l10n|locale)\b|\d+$", name):
            add(name, "deb", 0.2 if normalize(name) in ordinary else 0.85)
    # 3. names and phrases people actually write about
    for title in titles:
        n = df.get(title, 0)
        single = " " not in title
        if n >= (2 if not single else 3) and not (single and title in common) and not any(w in stop for w in title.split()[:1]):
            add(title, "name")
    # 3b. named entities from the ARMAN corpus (CC BY 4.0, Poostchi et al. 2016).
    #     Each sentence is in exactly one test fold, so these are true counts.
    spans: Counter = Counter()
    with zipfile.ZipFile(work / "arman.zip") as archive:
        for name in archive.namelist():
            if not name.startswith("test_fold"):
                continue
            current: list[str] = []
            for line in archive.read(name).decode("utf-8").splitlines() + ["- O"]:
                word, _, tag = line.rpartition(" ")
                if tag.startswith("I-") and current:
                    current.append(word)
                    continue
                if 1 <= len(current) <= 4:
                    spans[" ".join(tokens(" ".join(current)))] += 1
                current = [word] if tag.startswith("B-") else []
    for span, seen in spans.items():
        if seen >= 2 and span not in common:
            add(span, "name")
    # 4. brands, medicines, food (MIT datasets)
    with open(work / "manuf.csv", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            for term in (row["name_en"], row["name_fa"]):
                if term and (" " in term.strip() or df.get(normalize(term), 0)) and normalize(term) not in common:
                    add(term, "brand", 0.7)
    with open(work / "drugs.csv", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            for term in (row["drugNameA"], row["drugNameAFa"]):
                if term and len(term) > 4 and len(tokens(term)) <= 3:
                    add(term, "drug", 0.9)
    with open(work / "cooking.csv", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            for term in (row["subcat"], row["name"]):
                if term and len(tokens(term)) <= 3:
                    add(term, "food", 0.8)
    # 5. Persian nouns
    for line in (hazm / "words.dat").read_text("utf-8").splitlines():
        word, _, pos = (line.split("\t") + ["", ""])[:3]
        if "N" in pos.split(",") and normalize(word) not in common:
            add(word, "word", round(weight(" ".join(tokens(word)), 0.55) * 0.75, 3))
    # 6. English nouns
    with zipfile.ZipFile(work / "wordnet.zip") as archive:
        name = next(n for n in archive.namelist() if n.endswith("index.noun"))
        for line in archive.read(name).decode().splitlines():
            if line.startswith(" "):
                continue
            cols = line.split()
            uses = int(cols[5 + int(cols[3])]) if cols[5 + int(cols[3])].isdigit() else 0
            if uses < 6 and re.fullmatch(r"[a-z][a-z_ -]{3,}", cols[0]):
                add(cols[0].replace("_", " "), "en", 0.6 if "_" not in cols[0] else 0.75)

    out = ROOT / "engine/seed/dictionary.tsv.gz"
    body = "".join(f"{t}\t{c}\t{w}\n" for t, (c, w) in sorted(entries.items()))
    with gzip.GzipFile(out, "wb", 9, mtime=0) as handle:
        handle.write(body.encode())
    print("terms:", len(entries), Counter(c.split(":")[0] for c, _ in entries.values()).most_common())
    print("size:", out.stat().st_size)


if __name__ == "__main__":
    main()
