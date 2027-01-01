"""Persian-aware normalisation and matching.

The character tables follow hazm (MIT, github.com/roshan-research/hazm,
hazm/constants.py). hazm itself is not imported: it pulls in nltk, gensim and
trained models, none of which are needed to fold ی/ي, ک/ك and half-spaces.
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

# Letters that must be treated as the same letter.
FOLD = {
    "ی": "يىئېے",
    "ک": "كڪ",
    "ه": "ةۀەہھ",
    "و": "ؤۆ",
    "ا": "أإآٱ",
}
_DIGITS = ("۰۱۲۳۴۵۶۷۸۹", "٠١٢٣٤٥٦٧٨٩")
_MARKS = [*range(0x064B, 0x0660), 0x0670, 0x0640]  # diacritics, superscript alef, tatweel
_BIDI = [0x200D, 0x200E, 0x200F, *range(0x202A, 0x202F), *range(0x2066, 0x206A), 0xFEFF, 0x00AD]

_TABLE: dict[int, str | None] = {ord(c): base for base, same in FOLD.items() for c in same}
_TABLE.update({ord(c): str(i) for digits in _DIGITS for i, c in enumerate(digits)})
_TABLE.update({c: None for c in _MARKS + _BIDI})
_TABLE[0x200C] = " "  # half-space: "می‌شود" and "می شود" are the same words

_SPACE = re.compile(r"\s+")
_WORD = re.compile(r"[^\W_]+")
_TAG_WORD = re.compile(r"[^\W_]+(?:\.[^\W_]+)*[+#]*")


def norm(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).translate(_TABLE).lower()
    return _SPACE.sub(" ", text).strip()


def words(text: str) -> list[str]:
    return _WORD.findall(norm(text))


_HALF_SPACED = re.compile(r"[^\W_]+(?:\u200c[^\W_]+)+")


def joined_forms(text: str) -> str:
    """"چارچوب‌ها" is also typed "چارچوبها"; index that spelling as well."""
    found = dict.fromkeys(m.replace("\u200c", "") for m in _HALF_SPACED.findall(text))
    return norm(" ".join(list(found)[:5000]))


def tag_stream(text: str) -> str:
    """Space-padded words, so ' word ' in the automaton means a whole-word hit."""
    return " " + " ".join(_TAG_WORD.findall(norm(text))) + " "


def fts_exact(term: str) -> str:
    """FTS5 query: the term as typed, as a phrase, matching from a word start."""
    parts = words(term)
    if not parts:
        return ""
    query = f'"{" ".join(parts)}"*'
    if len(parts) > 1:
        query += f' OR "{"".join(parts)}"*'
    return query


def fts_scattered(term: str) -> str:
    """FTS5 query: every word of the term, anywhere on the page."""
    parts = words(term)
    return " AND ".join(f'"{p}"*' for p in parts) if len(parts) > 1 else ""


_GAP = "[\u064b-\u065f\u0670\u0640\u200c\u200d]*"


def _variants(char: str) -> str:
    if char in FOLD:
        return f"[{char}{FOLD[char]}]"
    if char.isdigit() and char.isascii():
        i = int(char)
        return f"[{char}{_DIGITS[0][i]}{_DIGITS[1][i]}]"
    return re.escape(char)


@lru_cache(maxsize=256)
def finder(term: str) -> re.Pattern[str]:
    """Regex that finds the term in *original* text, whatever its spelling variant."""
    parts = [_GAP.join(_variants(c) for c in word) for word in words(term)]
    if not parts:
        return re.compile(r"(?!x)x")
    return re.compile(r"(?<![^\W_])" + r"[\W_]*".join(parts), re.IGNORECASE)


def snippet(text: str, term: str, width: int = 220) -> list[dict]:
    """A short excerpt around the first hit, split into plain and matching runs."""
    pattern = finder(term)
    hit = pattern.search(text)
    if not hit:
        return [{"t": text[:width].strip()}] if text else []
    start = max(0, hit.start() - width // 3)
    end = min(len(text), start + width)
    if start:
        cut = text.find(" ", start, hit.start())
        start = cut + 1 if cut != -1 else start
    if end < len(text):
        cut = text.rfind(" ", hit.end(), end)
        end = cut if cut != -1 else end
    piece = text[start:end]
    runs: list[dict] = []
    if start:
        runs.append({"t": "… "})
    pos = 0
    for match in pattern.finditer(piece):
        if match.start() > pos:
            runs.append({"t": piece[pos : match.start()]})
        runs.append({"t": match.group(), "hit": True})
        pos = match.end()
    if pos < len(piece):
        runs.append({"t": piece[pos:]})
    if end < len(text):
        runs.append({"t": " …"})
    return runs
