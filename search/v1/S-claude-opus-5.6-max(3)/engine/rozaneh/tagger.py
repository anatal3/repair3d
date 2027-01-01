"""#keywords from a large Persian and English dictionary (pyahocorasick).

The automaton is built once from seed/dictionary.tsv.gz, saved to disk, and
loaded directly afterwards. Each entry is stored as "<normalised term> " with a
trailing space; the character before a match must be a space too, which gives
whole-word matching without a second automaton.
"""

from __future__ import annotations

import gzip
import hashlib
import math
import pickle
import sqlite3
import threading
import time
from pathlib import Path

from . import fa

MAX_TAGS = 12
_ZONES = (("title", 6.0), ("section", 3.0), ("url", 3.0), ("main", 1.0), ("body", 0.6))


def key_of(term: str) -> str:
    return " ".join(fa.words(fa.normalize(term).lower()))


class Tagger:
    def __init__(self, dictionary: Path | None, data_dir: Path):
        self.source = dictionary
        self.folder = Path(data_dir)
        self.size = 0
        self.load_ms = 0
        self.error = ""
        self._automaton = None
        self._db: sqlite3.Connection | None = None
        self._lock = threading.Lock()

    @property
    def ready(self) -> bool:
        return self._automaton is not None

    def load(self) -> None:
        """Load the saved automaton, building it first when it is missing."""
        if not self.source or not Path(self.source).exists():
            self.error = "dictionary file is missing"
            return
        try:
            import ahocorasick
        except ImportError:
            self.error = "pyahocorasick is not installed"
            return
        stamp = hashlib.sha256(Path(self.source).read_bytes()).hexdigest()[:16]
        saved = self.folder / f"automaton-{stamp}.bin"
        terms = self.folder / f"dictionary-{stamp}.sqlite3"
        if not saved.exists() or not terms.exists():
            self._build(ahocorasick, saved, terms)
        started = time.monotonic()
        automaton = ahocorasick.load(str(saved), pickle.loads)
        self._db = sqlite3.connect(f"{terms.resolve().as_uri()}?mode=ro", uri=True,
                                   check_same_thread=False)
        self.size = len(automaton)
        self.load_ms = round((time.monotonic() - started) * 1000)
        self._automaton = automaton

    def _build(self, ahocorasick, saved: Path, terms: Path) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)
        for old in [*self.folder.glob("automaton-*.bin"), *self.folder.glob("dictionary-*.sqlite3")]:
            old.unlink()
        automaton = ahocorasick.Automaton(ahocorasick.STORE_INTS)
        rows = []
        with gzip.open(self.source, "rt", encoding="utf-8") as lines:
            for line in lines:
                key, tag, kind, weight = line.rstrip("\n").split("\t")
                if not key or len(key) > 120:
                    continue
                index = len(rows)
                # The key length travels inside the value: no second lookup.
                automaton.add_word(f"{key} ", index * 256 + len(key) + 1)
                rows.append((index, tag, kind, float(weight)))
        automaton.make_automaton()
        partial = terms.with_suffix(".tmp")
        partial.unlink(missing_ok=True)
        db = sqlite3.connect(partial)
        db.execute("CREATE TABLE terms (id INTEGER PRIMARY KEY, tag TEXT, kind TEXT, weight REAL)")
        db.executemany("INSERT INTO terms VALUES (?,?,?,?)", rows)
        db.commit()
        db.close()
        partial.rename(terms)
        automaton.save(str(saved))

    def is_technical(self, term: str) -> bool:
        """Is this the name of a tool, package or technology?"""
        value = self._automaton.get(f"{key_of(term)} ", None) if self._automaton else None
        if value is None:
            return False
        with self._lock:
            row = self._db.execute("SELECT kind FROM terms WHERE id=?", (value >> 8,)).fetchone()
        return bool(row) and row[0] == "tech"

    def _matches(self, text: str) -> dict[int, int]:
        """Leftmost-longest whole-word matches: term id -> count."""
        padded = f" {' '.join(fa.words(text.lower()))} "
        spans = []
        for end, value in self._automaton.iter(padded):
            length = value & 255
            start = end - length + 1
            if padded[start - 1] == " ":
                spans.append((start, -length, value >> 8))
        spans.sort()
        counts: dict[int, int] = {}
        free_from = 0
        for start, negative, index in spans:
            if start >= free_from:
                counts[index] = counts.get(index, 0) + 1
                free_from = start - negative - 1
        return counts

    def tag(self, *, title: str, section: str, url: str, main: str, body: str) -> list[tuple[str, float]]:
        if not self._automaton:
            return []
        texts = {"title": title, "section": section, "url": url, "main": main[:200_000],
                 "body": "" if main else body[:200_000]}
        strong: dict[int, float] = {}
        weak: dict[int, int] = {}
        in_url: set[int] = set()
        for zone, weight in _ZONES:
            if not texts[zone]:
                continue
            for index, count in self._matches(texts[zone]).items():
                if zone in ("title", "section", "url"):
                    strong[index] = strong.get(index, 0.0) + weight
                    if zone == "url":
                        in_url.add(index)
                else:
                    weak[index] = weak.get(index, 0) + count
        ids = list({*strong, *weak})
        if not ids:
            return []
        info: dict[int, tuple[str, str, float]] = {}
        with self._lock:
            for i in range(0, len(ids), 500):
                part = ids[i:i + 500]
                marks = ",".join("?" * len(part))
                for index, tag, kind, weight in self._db.execute(
                    f"SELECT id, tag, kind, weight FROM terms WHERE id IN ({marks})", part
                ):
                    info[index] = (tag, kind, weight)
        scored: dict[str, float] = {}
        for index in ids:
            tag, kind, weight = info[index]
            count = weak.get(index, 0)
            if kind == "word" and not count and strong.get(index) == 3.0 and index in in_url:
                continue  # an everyday word that appears in the address only
            # Everyday words need repetition; technical and proper names do not.
            enough = count >= (3 if kind == "word" else 2)
            if index not in strong and not enough:
                continue
            score = weight * (strong.get(index, 0.0) + (1 + math.log(count) if count else 0.0))
            scored[tag] = max(scored.get(tag, 0.0), score)
        best = sorted(scored.items(), key=lambda item: -item[1])[:MAX_TAGS]
        return [(tag, round(score, 2)) for tag, score in best if score >= 1.5]
