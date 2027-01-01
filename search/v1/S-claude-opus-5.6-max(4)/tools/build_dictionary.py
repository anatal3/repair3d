#!/usr/bin/env python3
"""Build data/dictionary/terms.tsv.gz (runs online, before the shutdown).

Sources (downloaded by the caller into --src):
  words.dat, stopwords.dat   hazm, MIT
  fawiki.gz                  Persian Wikipedia titles, CC BY-SA 4.0
  ner.parquet                mansoorhamidzadeh/Persian-NER-Dataset-500k, Apache-2.0
  pn/                        HooshvareLab/pn_summary news corpus, MIT
  wn.zip                     Princeton WordNet 3.1, WordNet license
  so.json                    Stack Overflow tag names, CC BY-SA 4.0
  pypi.json                  names of the most downloaded PyPI packages
  en10k.txt                  common English words, used only to lower weights

The weight of a term (1..100) comes from how rare it is in real Persian news,
so everyday words do not become tags. Nothing here is needed at runtime.
"""

from __future__ import annotations

import argparse
import csv
import glob
import gzip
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

from rozaneh.text import clean, is_persian, tokens  # noqa: E402

MAX_WORDS = 4
VOCABULARY: set[str] = set()


def normal(text: str) -> str:
    return " ".join(tokens(clean(text)))


def count_documents(chunk: list[str]) -> Counter:
    seen: Counter = Counter()
    for document in chunk:
        words = tokens(clean(document))
        found = set()
        for size in range(1, MAX_WORDS):
            for index in range(len(words) - size + 1):
                gram = " ".join(words[index : index + size])
                if gram in VOCABULARY:
                    found.add(gram)
        seen.update(found)
    return seen


def main() -> None:
    global VOCABULARY
    parser = argparse.ArgumentParser()
    parser.add_argument("--src", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=ROOT / "data/dictionary/terms.tsv.gz")
    args = parser.parse_args()
    src: Path = args.src

    # term -> (display, base weight, origin)
    terms: dict[str, tuple[str, float, str]] = {}

    def add(raw: str, weight: float, origin: str, display: str | None = None) -> None:
        key = normal(raw)
        if not key or len(key) < 2 or len(key) > 48 or key.count(" ") >= MAX_WORDS:
            return
        if key.replace(" ", "").isdigit():
            return
        previous = terms.get(key)
        if previous is None or weight > previous[1]:
            terms[key] = (display or clean(raw), weight, origin)

    stop = {normal(line) for line in (src / "stopwords.dat").read_text("utf8").split("\n")}
    english = [normal(line) for line in (src / "en10k.txt").read_text("utf8").split("\n")]
    english_rank = {word: rank for rank, word in enumerate(english) if word}

    # 1. Persian nouns and adjectives from hazm.
    frequency: dict[str, int] = {}
    for line in (src / "words.dat").read_text("utf8").split("\n"):
        parts = line.split("\t")
        if len(parts) < 3:
            continue
        key = normal(parts[0])
        frequency[key] = max(frequency.get(key, 0), int(parts[1] or 0))
        if len(key) >= 3 and key not in stop and ("N" in parts[2].split(",") or "AJ" in parts[2]):
            add(parts[0], 30 if "N" in parts[2].split(",") else 12, "hazm")

    # 2. Persian Wikipedia titles.
    allowed = re.compile(r"^[\u0600-\u06ff\u200c ]+$")
    with gzip.open(src / "fawiki.gz", "rt", encoding="utf8") as titles:
        for line in titles:
            title = line.strip().replace("_", " ")
            if not allowed.match(title) or not 3 <= len(title) <= 34:
                continue
            words = title.count(" ") + title.count("\u200c") + 1
            if words > 3:
                continue
            key = normal(title)
            if any(word in stop for word in key.split()) or any(char.isdigit() for char in key):
                continue
            single = " " not in key
            if single and frequency.get(key, 0) > 0:
                continue
            add(title, 28 if single else 34, "wiki")

    # 3. Named entities from the Hugging Face NER set (seen at least twice).
    try:
        import pyarrow.parquet as parquet

        entities: Counter = Counter()
        table = parquet.read_table(src / "ner.parquet", columns=["tokens", "ner_tags"])
        sentences: list[str] = []
        for batch in table.to_batches():
            for words, labels in zip(batch[0].to_pylist(), batch[1].to_pylist()):
                sentences.append(" ".join(words))
                current: list[str] = []
                for word, label in zip([*words, ""], [*labels, "O"]):
                    if label.startswith("I-") and current:
                        current.append(word)
                        continue
                    if current:
                        entities[" ".join(current)] += 1
                    current = [word] if label.startswith("B-") else []
        for entity, count in entities.items():
            key = normal(entity)
            if count >= 2 and len(key) >= 3 and not any(word in stop for word in key.split()) and is_persian(key):
                add(entity, 38 if " " in key else 26, "ner")
    except ImportError:
        sentences = []
        print("pyarrow missing: NER enrichment skipped", file=sys.stderr)

    # 4. English nouns from WordNet.
    with zipfile.ZipFile(src / "wn.zip") as archive:
        name = next(item for item in archive.namelist() if item.endswith("index.noun"))
        for line in archive.read(name).decode("utf8", "ignore").split("\n"):
            if not line or line.startswith(" "):
                continue
            lemma = line.split(" ", 1)[0].replace("_", " ")
            key = normal(lemma)
            if len(key) < 4 or any(char.isdigit() for char in key):
                continue
            common = english_rank.get(key, 99999)
            add(lemma, 6 if common < 4000 else 14 if common < 10000 else 20, "wordnet")

    # 5. Technical vocabulary.
    for rank, (tag, _count) in enumerate(json.loads((src / "so.json").read_text("utf8"))):
        key = normal(tag)
        if len(key) < 3:
            continue
        common = english_rank.get(key, 99999) < 5000
        add(tag.replace("-", " "), 9 if common else 74 - rank / 125, "stackoverflow", tag)
    rows = json.loads((src / "pypi.json").read_text("utf8"))["rows"]
    for rank, row in enumerate(rows):
        key = normal(row["project"])
        if len(key) < 4 or english_rank.get(key, 99999) < 9000:
            continue
        add(row["project"], 48 if rank < 3000 else 34, "pypi", row["project"].lower())

    # 6. Rarity in 93k news articles replaces guessed weights.
    VOCABULARY = set(terms)
    documents: list[str] = []
    csv.field_size_limit(10**8)
    for path in glob.glob(str(src / "pn/**/*.csv"), recursive=True):
        with open(path, encoding="utf8", errors="ignore", newline="") as handle:
            for row in csv.reader(handle, delimiter="\t"):
                if len(row) > 3:
                    documents.append(max(row, key=len)[:6000])
    documents += sentences[:200000]
    chunks = [documents[index::64] for index in range(64)]
    seen: Counter = Counter()
    with mp.get_context("fork").Pool(4) as pool:
        for part in pool.imap_unordered(count_documents, chunks):
            seen.update(part)
    total = max(1, len(documents))

    lines: list[str] = []
    origins: Counter = Counter()
    for key, (display, weight, origin) in terms.items():
        hits = seen.get(key, 0)
        single = " " not in key
        if is_persian(key):
            share = hits / total
            if key in stop or (single and share > 0.03):
                continue
            if hits:
                rarity = math.log(total / hits) / math.log(total)
                weight = weight * (0.45 + 0.95 * rarity)
            elif origin == "wiki":
                # Never seen in the corpus: keep the plausible ones, lower weight.
                if single and len(key) < 5:
                    continue
                weight *= 0.62
            else:
                weight *= 0.7
        weight = max(1, min(90, round(weight)))
        origins[origin] += 1
        lines.append(f"{key}\t{weight}\t{'' if display == key else display}")

    # Unseen Wikipedia titles are the long tail; cap them to bound memory.
    if len(lines) > 720_000:
        lines.sort(key=lambda line: -int(line.split("\t")[1]))
        lines = lines[:720_000]
    lines.sort()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with gzip.GzipFile(args.out, "wb", compresslevel=9, mtime=0) as target:
        target.write("\n".join(lines).encode("utf8"))
    print(f"{len(lines)} terms from {total} documents -> {args.out}", dict(origins))


if __name__ == "__main__":
    main()
