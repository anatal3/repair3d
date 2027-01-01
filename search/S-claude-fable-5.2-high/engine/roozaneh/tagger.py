"""#keywords by dictionary lookup: one Aho-Corasick pass, no model."""
import gzip
import hashlib
import marshal
import math
import os
from collections import defaultdict

import ahocorasick

from . import paths
from .text import tokens

VERSION = "2"
FIELD_WEIGHT = {"title": 6.0, "address": 4.0, "headings": 3.0, "body": 1.0}
CATEGORY_WEIGHT = {"topic": 1.6, "name": 1.0, "en": 0.7, "word": 0.6, "brand": 0.5,
                   "drug": 0.8, "food": 0.8, "pypi": 0.55, "deb": 0.4}
# A term of this category is worth looking for on sites carrying these tags.
ROUTES = {"pypi": ("پایتون", "مخزن"), "deb": ("لینوکس", "مخزن"), "brand": ("فروشگاه",), "drug": ("دارو", "پزشکی"),
          "food": ("اشپزی", "آشپزی")}


class Tagger:
    """Keys are stored as ' term ' so a match is always a whole word."""

    def __init__(self) -> None:
        source = paths.SEED / "dictionary.tsv.gz"
        stamp = hashlib.sha1(source.read_bytes() + VERSION.encode()).hexdigest()[:12]
        self.file = paths.CACHE / f"dictionary-{stamp}.ac"
        meta = self.file.with_suffix(".meta")
        if self.file.exists() and meta.exists():
            self.auto = ahocorasick.load(str(self.file), marshal.loads)
            self.terms, self.cats, self.weights = marshal.loads(meta.read_bytes())
            self.built = False
        else:
            self._build(source, meta)
            self.built = True
        self.index = None

    def _build(self, source, meta) -> None:
        self.terms, self.cats, self.weights = [], [], []
        self.auto = ahocorasick.Automaton(ahocorasick.STORE_INTS)
        with gzip.open(source, "rt", encoding="utf-8") as handle:
            for i, line in enumerate(handle):
                term, category, weight = line.rstrip("\n").split("\t")
                self.terms.append(term)
                self.cats.append(category)
                self.weights.append(float(weight))
                self.auto.add_word(f" {term} ", i)
        self.auto.make_automaton()
        paths.CACHE.mkdir(parents=True, exist_ok=True)
        for old in paths.CACHE.glob("dictionary-*"):
            old.unlink(missing_ok=True)
        temp = f"{self.file}.{os.getpid()}"
        self.auto.save(temp)
        os.replace(temp, self.file)
        meta.write_bytes(marshal.dumps((self.terms, self.cats, self.weights)))

    def category(self, phrase: str) -> str:
        if self.index is None:
            self.index = {t: i for i, t in enumerate(self.terms)}
        i = self.index.get(phrase)
        return self.cats[i].split(":")[0] if i is not None else ""

    def routes(self, phrase: str) -> tuple[str, ...]:
        """Site tags worth trying first for this term."""
        return ROUTES.get(self.category(phrase), ())

    def tag(self, title: str, headings: str, body: str, address: str, limit: int = 12) -> list[tuple[str, float]]:
        fields = {"title": title, "headings": headings, "address": address, "body": body[:120_000]}
        score: dict[int, float] = defaultdict(float)
        for name, value in fields.items():
            words = f" {' '.join(tokens(value))} "
            counts: dict[int, int] = defaultdict(int)
            for _, i in self.auto.iter(words):
                counts[i] += 1
            for i, n in counts.items():
                score[i] += FIELD_WEIGHT[name] * (1 + math.log(n))
        merged: dict[str, float] = defaultdict(float)
        for i, raw in score.items():
            kind, _, topic = self.cats[i].partition(":")
            merged[topic or self.terms[i]] += raw * self.weights[i] * CATEGORY_WEIGHT[kind]
        ranked = sorted(((t, s) for t, s in merged.items() if s >= 2.2), key=lambda x: -x[1])
        kept: list[tuple[str, float]] = []
        for tag, value in ranked:
            # "هوش مصنوعی" already says "هوش"
            if not any(f" {tag} " in f" {other} " and value <= s * 1.3 for other, s in kept):
                kept.append((tag, round(value, 2)))
            if len(kept) == limit:
                break
        return kept
