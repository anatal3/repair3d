"""#tags from a large Persian/English dictionary with pyahocorasick (whole words only)."""
from __future__ import annotations

import pickle
import threading
import time
from pathlib import Path

import ahocorasick

from config import BUNDLE, VAR, normalize

WEIGHT = {"k": 3.0, "p": 2.0, "t": 1.5, "w": 1.0}   # curated, package name, multi-word title, single noun


def build(source: Path, target: Path) -> int:
    a, n = ahocorasick.Automaton(), 0
    for line in source.read_text("utf-8").splitlines():
        kind, term, tag = (line.split("\t") + ["", ""])[:3]
        term = normalize(term)
        if kind in WEIGHT and term:
            if term not in a or kind == "k":
                a.add_word(term, (kind, tag or term, len(term)))
                n += 1
    a.make_automaton()
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".tmp")
    a.save(str(tmp), pickle.dumps)
    tmp.replace(target)
    return n


class Tagger:
    """Loaded once, on first use, from the automaton saved on disk (built locally at install time)."""
    def __init__(self, path: Path | None = None, source: Path | None = None):
        self.path, self.source = path or VAR / "dictionary.automaton", source or BUNDLE / "dictionary.tsv"
        self.auto, self.lock, self.load_seconds = None, threading.Lock(), None

    def ready(self):
        with self.lock:
            if self.auto is None:
                if not self.path.is_file() or self.path.stat().st_mtime < self.source.stat().st_mtime:
                    build(self.source, self.path)
                t = time.time()
                self.auto = ahocorasick.load(str(self.path), pickle.loads)
                self.load_seconds = round(time.time() - t, 2)
        return self.auto

    def count(self, text: str) -> dict:
        text, out = normalize(text), {}
        end_of_text = len(text)
        for end, (kind, tag, size) in self.ready().iter(text):
            start = end - size + 1
            if (start and (text[start - 1].isalnum() or text[start - 1] == "_")) or (end + 1 < end_of_text and (text[end + 1].isalnum() or text[end + 1] == "_")):
                continue
            k = (kind, tag)
            out[k] = out.get(k, 0) + 1
        return out

    def tags(self, title: str, headings: str, text: str, limit: int = 12) -> list[tuple[str, float]]:
        scores: dict[str, float] = {}
        for source, boost, cap in ((title, 4, 1), (headings, 2, 2), (text[:200000], 1, 6)):
            for (kind, tag), n in self.count(source).items():
                scores[tag] = scores.get(tag, 0) + WEIGHT[kind] * boost * min(n, cap)
        best = sorted(((t, s) for t, s in scores.items() if s >= 3), key=lambda x: (-x[1], x[0]))
        kept: list[tuple[str, float]] = []
        for tag, score in best:
            low = normalize(tag)
            if not any(f" {low} " in f" {normalize(k)} " for k, _ in kept):
                kept.append((tag.replace(" ", "_"), round(score, 2)))
            if len(kept) >= limit:
                break
        return kept
