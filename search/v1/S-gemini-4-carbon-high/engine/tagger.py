"""Fast Aho-Corasick bilingual keyword tagger using pyahocorasick (BSD-3-Clause).

Builds an automaton over normalized Persian & English surface phrases and persists
it to disk (`data/tagger_automaton.pkl`) for instant zero-rebuild loading.
Applies Unicode word-boundary checks so short tokens never match substrings inside larger words,
and enforces permanent `wrong_tag` suppressions from `user_overrides`.
"""

from __future__ import annotations
import os
import pickle
from pathlib import Path
from typing import Iterable

import ahocorasick

from engine.dictionary_data import BILINGUAL_TAG_DICTIONARY
from engine.normalizer import normalize_persian_english, normalize_zwnj_variants

DEFAULT_AUTOMATON_PATH = Path(__file__).resolve().parent.parent / "data" / "tagger_automaton.pkl"
DICTIONARY_VERSION = "v1.3-fa-en-enriched"


def _is_word_char(ch: str) -> bool:
    """Return True if character is part of a word (ASCII alnum, Persian/Arabic letters, ZWNJ)."""
    if not ch:
        return False
    if ch == "\u200c":
        return True
    return ch.isalnum() or ("\u0600" <= ch <= "\u06ff")


def build_and_save_automaton(target_path: Path | str = DEFAULT_AUTOMATON_PATH) -> ahocorasick.Automaton:
    """Compile the normalized bilingual dictionary into a pyahocorasick Automaton and pickle to disk."""
    path = Path(target_path)
    path.parent.mkdir(parents=True, exist_ok=True)

    automaton = ahocorasick.Automaton()
    added_keys: dict[str, set[str]] = {}

    for canonical_tag, phrases in BILINGUAL_TAG_DICTIONARY.items():
        clean_tag = normalize_persian_english(canonical_tag).replace(" ", "-")
        # Also include the tag name itself as a surface form if >= 3 chars
        all_surfaces = list(phrases) + [canonical_tag.replace("-", " "), canonical_tag]
        for phrase in all_surfaces:
            for variant in normalize_zwnj_variants(phrase):
                if len(variant) < 2:
                    continue
                added_keys.setdefault(variant, set()).add(clean_tag)

    for surface, tags_set in added_keys.items():
        automaton.add_word(surface, (surface, tuple(sorted(tags_set))))

    automaton.make_automaton()

    payload = {
        "version": DICTIONARY_VERSION,
        "pattern_count": len(added_keys),
        "tag_count": len(BILINGUAL_TAG_DICTIONARY),
        "automaton": automaton,
    }
    tmp_path = path.with_suffix(".pkl.tmp")
    with open(tmp_path, "wb") as fh:
        pickle.dump(payload, fh, protocol=pickle.HIGHEST_PROTOCOL)
    os.replace(tmp_path, path)
    return automaton


class BilingualTagger:
    """Cached Aho-Corasick tagger backed by on-disk pickle."""

    def __init__(self, automaton_path: Path | str = DEFAULT_AUTOMATON_PATH) -> None:
        self.automaton_path = Path(automaton_path)
        self.automaton: ahocorasick.Automaton | None = None
        self.pattern_count: int = 0
        self.tag_count: int = 0
        self._load_or_build()

    def _load_or_build(self) -> None:
        if self.automaton_path.exists():
            try:
                with open(self.automaton_path, "rb") as fh:
                    payload = pickle.load(fh)
                if isinstance(payload, dict) and payload.get("version") == DICTIONARY_VERSION:
                    self.automaton = payload["automaton"]
                    self.pattern_count = int(payload.get("pattern_count", 0))
                    self.tag_count = int(payload.get("tag_count", 0))
                    return
            except Exception:
                pass
        self.automaton = build_and_save_automaton(self.automaton_path)
        self.pattern_count = len(self.automaton)
        self.tag_count = len(BILINGUAL_TAG_DICTIONARY)

    def extract_tags(
        self,
        text: str,
        suppressed_tags: Iterable[str] = (),
        max_tags: int = 18,
    ) -> list[str]:
        """Run single-pass Aho-Corasick search over normalized text with word-boundary validation."""
        if not text or self.automaton is None:
            return []

        norm_text = normalize_persian_english(text)
        if not norm_text:
            return []

        suppressed = {normalize_persian_english(t).lstrip("#").replace(" ", "-") for t in suppressed_tags if t}
        tag_hits: dict[str, int] = {}
        n = len(norm_text)

        for end_idx, (surface, canonical_tags) in self.automaton.iter(norm_text):
            start_idx = end_idx - len(surface) + 1
            if start_idx < 0:
                continue
            # Check left and right word boundaries so 'go' doesn't match 'google' or 'category'
            left_ok = (start_idx == 0) or (not _is_word_char(norm_text[start_idx - 1]))
            right_ok = (end_idx + 1 >= n) or (not _is_word_char(norm_text[end_idx + 1]))
            if not (left_ok and right_ok):
                continue
            for tag in canonical_tags:
                if tag not in suppressed:
                    tag_hits[tag] = tag_hits.get(tag, 0) + 1

        ranked = sorted(tag_hits.items(), key=lambda kv: (-kv[1], kv[0]))
        return [tag for tag, _count in ranked[:max_tags]]


_SINGLETON_TAGGER: BilingualTagger | None = None


def get_tagger(automaton_path: Path | str = DEFAULT_AUTOMATON_PATH) -> BilingualTagger:
    global _SINGLETON_TAGGER
    if _SINGLETON_TAGGER is None or Path(automaton_path) != _SINGLETON_TAGGER.automaton_path:
        _SINGLETON_TAGGER = BilingualTagger(automaton_path)
    return _SINGLETON_TAGGER
