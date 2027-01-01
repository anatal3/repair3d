"""#tags by dictionary look-up (pyahocorasick), no model at runtime.

The automaton is built once from dictionary.tsv.gz and saved next to the
database, keyed by the dictionary's checksum, so later starts only load it.
"""
from __future__ import annotations

import gzip
import hashlib
import math
import pickle
from collections import Counter
from pathlib import Path

import ahocorasick

from . import config
from .text import tag_stream

KEEP = 12


class Tagger:
    def __init__(self, folder: Path, source: Path | None = None):
        source = source or config.DATA_DIR / "dictionary.tsv.gz"
        raw = source.read_bytes()
        self.entries: list[tuple[str, str, float]] = []
        phrases: list[str] = []
        for line in gzip.decompress(raw).decode("utf-8").splitlines():
            phrase, tag, category, weight = line.split("\t")
            phrases.append(phrase)
            self.entries.append((tag, category, float(weight)))
        path = folder / f"automaton-{hashlib.sha256(raw).hexdigest()[:16]}.bin"
        self.loaded_from_disk = path.exists()
        if self.loaded_from_disk:
            self.automaton = ahocorasick.load(str(path), pickle.loads)
        else:
            self.automaton = ahocorasick.Automaton(ahocorasick.STORE_INTS)
            for index, phrase in enumerate(phrases):
                self.automaton.add_word(f" {phrase} ", index)
            self.automaton.make_automaton()
            folder.mkdir(parents=True, exist_ok=True)
            for old in folder.glob("automaton-*.bin"):
                old.unlink()
            self.automaton.save(str(path))

    def __len__(self) -> int:
        return len(self.entries)

    def _hits(self, text: str) -> Counter[int]:
        return Counter(index for _, index in self.automaton.iter(tag_stream(text))) if text else Counter()

    def tag(self, *, title: str, heads: str, body: str, path: str) -> list[tuple[str, str, float]]:
        """(tag, category, score), strongest first."""
        scores: Counter[int] = Counter()
        short = len(body) < 1200
        for index, count in self._hits(body[:120_000]).items():
            # One passing mention on a long page says little about the page.
            scores[index] += math.log2(1 + count) if count > 1 or short else 0.25
        for text, factor in ((title, 5.0), (path, 4.0), (heads[:20_000], 2.0)):
            for index, count in self._hits(text).items():
                scores[index] += factor * min(count, 3)
        by_tag: dict[str, list] = {}
        for index, score in scores.items():
            tag, category, weight = self.entries[index]
            row = by_tag.setdefault(tag, [category, 0.0])
            row[1] += score * weight
        ranked = sorted(((t, c, round(s, 2)) for t, (c, s) in by_tag.items() if s >= 1), key=lambda r: -r[2])
        return ranked[:KEEP]
