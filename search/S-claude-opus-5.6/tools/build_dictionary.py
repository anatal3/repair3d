#!/usr/bin/env python3
"""Run BEFORE the shutdown (needs international internet). No model is used.

Sources: data/taxonomy.tsv (hand written), ARMAN Persian NER corpus
(CC-BY-4.0, H. Poostchi et al.), github-linguist languages (MIT) and
hugovk/top-pypi-packages (MIT). Writes data/dictionary.tsv (term<TAB>tag).
"""
import collections
import io
import json
import pathlib
import re
import sys
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / "vendor" / "python"), str(ROOT / "tools")]
from tagger import normalize  # noqa: E402  (tags must match the app's normalisation)
ARMAN = "https://github.com/HaniehP/PersianNER/raw/master/ArmanPersoNERCorpus.zip"
LINGUIST = "https://raw.githubusercontent.com/github-linguist/linguist/HEAD/lib/linguist/languages.yml"
PYPI = "https://raw.githubusercontent.com/hugovk/top-pypi-packages/main/top-pypi-packages.min.json"
COMMON = {"text", "shell", "less", "max", "go", "io", "nu", "red", "ring", "click", "pan", "self", "raw", "mask",
          "option list", "public key", "python console", "diff", "git config", "ignore list", "csv", "roff", "ini",
          "json", "html", "xml", "markdown", "batchfile", "makefile", "dockerfile", "svg", "css"}


def fetch(url):
    with urllib.request.urlopen(url, timeout=120) as response:
        return response.read()


def add(terms, term, tag):
    term = term.strip()
    if len(term) >= 2 and "\t" not in term:
        label = tag.strip().lower().replace("\u200c", " ").replace("_", " ")
        if re.search("[\u0600-\u06ff]", label):
            label = normalize(label)
        terms.setdefault(term.lower(), "#" + label.replace(" ", "_"))


def main():
    terms = {}
    for line in (ROOT / "data" / "taxonomy.tsv").read_text(encoding="utf-8").splitlines():
        if line.startswith("#") or "\t" not in line:
            continue
        tag, synonyms = line.split("\t", 1)
        for synonym in synonyms.split(","):
            add(terms, synonym, tag)

    archive = zipfile.ZipFile(io.BytesIO(fetch(ARMAN)))
    entities = collections.Counter()
    for name in archive.namelist():
        if not name.endswith(".txt") or "fold" not in name:
            continue
        current, kind = [], ""
        for line in archive.read(name).decode("utf-8", "ignore").splitlines() + [""]:
            parts = line.split()
            label = parts[-1].upper() if len(parts) >= 2 else "O"
            inside = label.startswith("I-") and current
            if not inside:
                # Single words are kept only for places; others are mostly generic nouns.
                if current and (kind == "LOC" or len(current) > 1):
                    entities[" ".join(current)] += 1
                current = []
            if label.startswith(("B-", "I-")) and label[2:] in {"ORG", "LOC", "PRO", "FAC", "EVENT"}:
                current.append(parts[0])
                kind = label[2:]
    for entity, count in entities.items():
        if count >= 3 and 3 <= len(entity) <= 40 and not re.search(r"[0-9۰-۹()«»\"]", entity):
            add(terms, entity, entity)

    for name in re.findall(r"^([A-Za-z0-9][^:\n]*):\s*$", fetch(LINGUIST).decode(), re.M):
        if name.lower() not in COMMON and len(name) > 2:
            add(terms, name, name)

    for row in json.loads(fetch(PYPI))["rows"][:6000]:
        name = row["project"]
        if "-" in name and len(name) >= 6:
            add(terms, name, name)

    body = "".join(f"{term}\t{tag}\n" for term, tag in sorted(terms.items()))
    (ROOT / "data" / "dictionary.tsv").write_text(body, encoding="utf-8")
    print(f"{len(terms)} dictionary terms")


if __name__ == "__main__":
    main()
