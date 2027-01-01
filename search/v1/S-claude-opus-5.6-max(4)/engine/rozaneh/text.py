"""Persian-aware normalization and term matching.

Two steps, on purpose:

* ``clean``  runs once when a page is stored (removes marks nobody can see).
* ``fold``   maps every character to exactly one character, so an offset in the
  folded text is the same offset in the stored text. That lets search run on
  folded text while the snippet shows the original spelling.
"""

from __future__ import annotations

import re
import unicodedata

from .hazm_tables import TRANSLATION_DST, TRANSLATION_SRC

ZWNJ = "\u200c"

_INVISIBLE = dict.fromkeys(
    [
        *range(0x0610, 0x061B),
        *range(0x064B, 0x0660),
        *range(0x06D6, 0x06DD),
        *range(0x202A, 0x202F),
        *range(0x2066, 0x206A),
        0x0640,
        0x0670,
        0x00AD,
        0x200B,
        0x200D,
        0x200E,
        0x200F,
        0x2060,
        0xFEFF,
        0x0000,
    ]
)


def _build_fold() -> dict[int, str]:
    table: dict[int, str] = {}
    for code in range(0x10000):
        char = chr(code)
        lower = char.lower()
        if lower != char and len(lower) == 1:
            table[code] = lower
    for source, target in zip(TRANSLATION_SRC, TRANSLATION_DST):
        table[ord(source)] = target
    table.update(
        {
            ord("آ"): "ا",
            ord("أ"): "ا",
            ord("إ"): "ا",
            ord("ٱ"): "ا",
            ord("ة"): "ه",
            ord("ۀ"): "ه",
            ord("ؤ"): "و",
            ord("ئ"): "ی",
            ord("ي"): "ی",
            ord("ى"): "ی",
            ord("ك"): "ک",
            ord(ZWNJ): " ",
        }
    )
    for index in range(10):
        table[0x06F0 + index] = str(index)
        table[0x0660 + index] = str(index)
    return table


_FOLD = _build_fold()
_SPACES = re.compile(r"\s+")
_WORD = re.compile(r"[^\W_]+")
_ZWNJ_WORD = re.compile(rf"[^\W_]+(?:{ZWNJ}+[^\W_]+)+")
_PERSIAN = re.compile(r"[\u0600-\u06ff]")


def clean(text: str) -> str:
    """Text as it is stored and shown: readable, without invisible marks."""
    text = unicodedata.normalize("NFKC", text).translate(_INVISIBLE)
    return _SPACES.sub(" ", text).strip()


def fold(text: str) -> str:
    """Same length as the input, comparable form of each character."""
    return text.translate(_FOLD)


def tokens(text: str) -> list[str]:
    return _WORD.findall(fold(text))


def joined_forms(text: str) -> str:
    """Words written with a half-space, also in their glued form.

    «کتاب‌خانه» is indexed as «کتاب خانه» and as «کتابخانه».
    """
    if ZWNJ not in text:
        return ""
    found = {fold(word.replace(ZWNJ, "")) for word in _ZWNJ_WORD.findall(text)}
    return " ".join(sorted(found)[:4000])


def fa(number: int) -> str:
    """Persian digits, for numbers inside Persian sentences."""
    return str(number).translate({48 + index: 0x06F0 + index for index in range(10)})


def is_persian(text: str) -> bool:
    return bool(_PERSIAN.search(text))


class Term:
    """What the user typed, in every spelling that should count as a match."""

    EXACT = 3
    ALL_WORDS = 2
    PREFIX = 1

    def __init__(self, raw: str) -> None:
        self.raw = clean(raw)[:200]
        self.words = tokens(self.raw)[:12]
        self.key = " ".join(self.words)
        self.glued = "".join(self.words) if len(self.words) > 1 and is_persian(self.key) else ""
        start, end = r"(?<![^\W_])", r"(?![^\W_])"
        escaped = [re.escape(word) for word in self.words] or [r"(?!)"]
        forms = [r"[\W_]+".join(escaped)]
        if self.glued:
            forms.append(re.escape(self.glued))
        self._phrase = re.compile(f"{start}(?:{'|'.join(forms)}){end}")
        self._each = [re.compile(f"{start}{word}{end}") for word in escaped]
        long_enough = len(self.words) == 1 and len(self.key) >= 4
        self._prefix = re.compile(start + escaped[0]) if long_enough else None

    def __bool__(self) -> bool:
        return bool(self.words)

    def level(self, text: str) -> int:
        """How well ``text`` contains the term (0 means not at all)."""
        variants = [fold(text)]
        if ZWNJ in text:
            variants.append(fold(text.replace(ZWNJ, "")))
        if any(self._phrase.search(variant) for variant in variants):
            return self.EXACT
        if len(self._each) > 1 and all(
            any(word.search(variant) for variant in variants) for word in self._each
        ):
            return self.ALL_WORDS
        if self._prefix and any(self._prefix.search(variant) for variant in variants):
            return self.PREFIX
        return 0

    def fts(self) -> str:
        """FTS5 query; every user word is quoted, so no operator can leak in."""
        phrase = '"' + " ".join(self.words) + '"'
        parts = [phrase]
        if self.glued:
            parts.append(f'"{self.glued}"')
        if len(self.words) > 1:
            parts.append("(" + " AND ".join(f'"{word}"' for word in self.words) + ")")
        elif self._prefix:
            parts.append(phrase + "*")
        return " OR ".join(parts)

    def snippet(self, text: str, width: int = 130) -> dict[str, str] | None:
        folded = fold(text)
        spots = [self._phrase, *([self._each[0]] if len(self._each) > 1 else [])]
        if self._prefix:
            spots.append(self._prefix)
        match = next((found for spot in spots if (found := spot.search(folded))), None)
        if match is None and ZWNJ in text:
            letters = [re.escape(char) for char in "".join(self.words)]
            match = re.search(" ?".join(letters), folded)
        if match is None:
            return None
        begin, end = match.span()
        left = max(0, begin - width)
        right = min(len(text), end + width)
        if left:
            left = text.find(" ", left, begin) + 1 or left
        if right < len(text):
            cut = text.rfind(" ", end, right)
            right = cut if cut > 0 else right
        return {
            "before": ("… " if left else "") + text[left:begin],
            "hit": text[begin:end],
            "after": text[end:right] + (" …" if right < len(text) else ""),
        }
