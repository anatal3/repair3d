#!/usr/bin/env python3
"""Connected-preparation step: local downloads -> offline_bundle/dictionary.tsv (kind, term, tag).

Sources: hazm words.dat (MIT), WordNet nouns (WordNet licence), Persian Wikipedia article titles,
most-downloaded PyPI package names, and the hand-written engine/dictionary.txt.
"""
from __future__ import annotations

import gzip
import json
import re
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import BUNDLE, ROOT, normalize  # noqa: E402

# Words of every menu and listing page; as tags they say nothing about a site.
NOISE = set("""index simple home page pages link links file files website site about contact help terms faq service support search login
register menu name size date modified parent directory copyright email telephone comment comments""".split())
FA = re.compile(r"^[\u0621-\u06cc ]+$")


def main(src: Path):
    out: dict[str, tuple[str, str]] = {}
    for line in (ROOT / "engine/dictionary.txt").read_text("utf-8").splitlines():
        term, _, tag = line.partition("|")
        if term.strip() and not line.startswith("#"):
            out[normalize(term)] = ("k", (tag or term).strip())

    freq, nouns = {}, set()
    for line in (src / "hazm_words2.dat").read_text("utf-8").splitlines():
        word, n, pos = (line.split("\t") + ["0", ""])[:3]
        w = normalize(word)
        freq[w] = max(freq.get(w, 0), int(n or 0))
        if set(pos.split(",")) & {"N", "Ne"}:
            nouns.add(w)
    common = set(sorted(freq, key=freq.get, reverse=True)[:2500])     # too general to be a useful #tag
    for w in nouns - common:
        if len(w) > 2 and freq[w] > 50:
            out.setdefault(w, ("w", w))

    titles = []
    with gzip.open(src / "fawiki.gz", "rt", encoding="utf-8") as fh:
        for line in fh:
            t = normalize(line.strip().replace("_", " "))
            words = t.split()
            if 2 <= len(words) <= 3 and 7 <= len(t) <= 32 and FA.match(t) and all(len(w) > 1 and freq.get(w, 0) > 2000 for w in words) and not all(w in common for w in words):
                titles.append((min(freq[w] for w in words), t))
    for _, t in sorted(set(titles), reverse=True)[:250000]:
        out.setdefault(t, ("t", t))

    english = set()
    with zipfile.ZipFile(src / "wordnet.zip") as z:
        for line in z.read("wordnet/index.noun").decode().splitlines():
            if line.startswith(" "):
                continue
            f = line.split()
            tagged = int(f[4 + int(f[3]) + 1])      # how often the word occurs in tagged text
            t = normalize(f[0].replace("_", " "))
            english.add(t)
            if re.fullmatch(r"[a-z][a-z0-9 +.'-]{3,40}", t) and tagged < 15:
                out.setdefault(t, ("t" if " " in t else "w", t))
    for r in json.loads((src / "pypi.json").read_text())["rows"]:
        name = r["project"].lower()
        if len(name) > 3 and name not in english and not name.startswith("types-"):
            for form in {normalize(name), normalize(name.replace("-", " "))}:
                out.setdefault(form, ("p", name))

    out = {t: v for t, v in out.items() if t not in NOISE and normalize(v[1]) not in NOISE}
    target = BUNDLE / "dictionary.tsv"
    target.write_text("".join(f"{k}\t{t}\t{tag}\n" for t, (k, tag) in sorted(out.items())), "utf-8")
    kinds: dict[str, int] = {}
    for k, _ in out.values():
        kinds[k] = kinds.get(k, 0) + 1
    print(json.dumps({"terms": len(out), "kinds": kinds, "persian": sum(bool(FA.match(t)) for t in out), "bytes": target.stat().st_size}))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
