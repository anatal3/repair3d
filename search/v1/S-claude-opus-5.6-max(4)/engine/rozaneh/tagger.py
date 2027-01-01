"""#keyword tagging with pyahocorasick over the normalized dictionary."""

from __future__ import annotations

import gzip
import hashlib
import math
import pickle
import re
import sys
from collections import defaultdict
from pathlib import Path

import ahocorasick

from .text import clean, tokens

MAX_WORDS = 15_000


_ARABIC = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک"})


def _tag(display: str) -> str:
    return re.sub(r"[\s\u200c]+", "_", clean(display).translate(_ARABIC)).strip("_")


class Tagger:
    def __init__(self, dictionary: Path, topics: Path, cache: Path) -> None:
        self.dictionary = dictionary
        self.topics = topics
        self.cache = cache
        self.tag_names: list[str] = []
        self.weights: list[int] = []
        self.sizes: list[int] = []
        self.automaton: ahocorasick.Automaton | None = None

    def load(self) -> None:
        digest = hashlib.sha1(b"v4" + sys.version.encode())
        for path in (self.dictionary, self.topics):
            digest.update(path.read_bytes())
        name = digest.hexdigest()[:12]
        saved = self.cache / f"automaton-{name}.bin"
        words = self.cache / f"terms-{name}.bin"
        if saved.exists() and words.exists():
            self.automaton = ahocorasick.load(str(saved), pickle.loads)
            self.tag_names, self.weights, self.sizes = pickle.loads(words.read_bytes())
            return
        self._build()
        self.cache.mkdir(parents=True, exist_ok=True)
        for old in [*self.cache.glob("automaton-*.bin"), *self.cache.glob("terms-*.bin")]:
            old.unlink(missing_ok=True)
        assert self.automaton is not None
        self.automaton.save(str(saved))
        words.write_bytes(pickle.dumps((self.tag_names, self.weights, self.sizes), protocol=5))

    def _build(self) -> None:
        # A space on both sides makes every hit a whole-word hit.
        automaton = ahocorasick.Automaton(ahocorasick.STORE_INTS)

        def add(key: str, weight: int, tag: str) -> None:
            automaton.add_word(f" {key} ", len(self.tag_names))
            self.tag_names.append(tag)
            self.weights.append(weight)
            self.sizes.append(len(key) + 2)

        taken: set[str] = set()
        for line in self.topics.read_text("utf8").splitlines():
            if not line.strip() or line.startswith("#"):
                continue
            forms = [part.strip() for part in line.split("|")]
            tag = _tag(forms[0])
            for form in forms:
                key = " ".join(tokens(clean(form)))
                if key and key not in taken:
                    taken.add(key)
                    add(key, 100, tag)
        with gzip.open(self.dictionary, "rt", encoding="utf8") as lines:
            for line in lines:
                key, weight, display = line.rstrip("\n").split("\t")
                if key not in taken:
                    add(key, int(weight), _tag(display or key))
        automaton.make_automaton()
        self.automaton = automaton

    def __len__(self) -> int:
        return len(self.tag_names)

    def tag(self, fields: list[tuple[str, float]], limit: int = 10) -> list[tuple[str, float]]:
        """fields: (text, boost). Longest match wins inside an overlap."""
        if self.automaton is None:
            return []
        amounts: dict[str, float] = defaultdict(float)
        weights: dict[str, int] = {}
        for text, boost in fields:
            words = tokens(text)[:MAX_WORDS]
            if not words:
                continue
            hits = [
                (end - self.sizes[index] + 1, end, index)
                for end, index in self.automaton.iter(f" {' '.join(words)} ")
            ]
            hits.sort(key=lambda hit: (hit[0], -hit[1]))
            covered = -1
            for _, end, index in hits:
                if end <= covered and self.weights[index] < 100:
                    continue  # part of a longer name; only topics count twice
                covered = max(covered, end)
                tag = self.tag_names[index]
                amounts[tag] += boost
                weights[tag] = max(weights.get(tag, 0), self.weights[index])
        scored = [
            (tag, round(weights[tag] * math.log1p(min(amount, 40)), 1))
            for tag, amount in amounts.items()
            if len(tag) > 1
        ]
        scored.sort(key=lambda item: -item[1])
        # A tag has to stand out on its own and next to the best tag of the page.
        floor = max(30.0, scored[0][1] * 0.35) if scored else 0.0
        return [item for item in scored if item[1] >= floor][:limit]
