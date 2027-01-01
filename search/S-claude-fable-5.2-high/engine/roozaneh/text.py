"""Persian/English normalization and matching.

The character table (chars.json) is hazm's TRANSLATION_SRC/DST (MIT, Roshan
Research). hazm itself is not installed: it needs nltk, crfsuite and
huggingface-hub, and only this table is used. src/lib/text.ts reads the same
JSON file, so the UI and the engine normalize identically.
"""
import json
import re
import unicodedata
from urllib.parse import unquote

from . import paths

_TABLE = json.loads((paths.PKG / "chars.json").read_text("utf-8"))
_MAP = {ord(k): v for k, v in _TABLE["letters"].items()}
_MAP.update({ord(k): v for k, v in _TABLE["digits"].items()})
_MAP.update({ord(c): None for c in _TABLE["remove"]})

ZWNJ = "\u200c"
_BREAKS = re.compile("[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad\\s]+")
_JOINABLE = re.compile(rf"[^\W_]+(?:{ZWNJ}[^\W_]+)+")
_TOKEN = re.compile(r"[^\W_]+")


def normalize(text: str) -> str:
    """ي→ی, ك→ک, Persian/Arabic digits→0-9, half-space→space, lower case."""
    if not text:
        return ""
    if text.isascii():      # package names, addresses: a PyPI index holds 600,000 of them
        return " ".join(text.split()).lower()
    text = unicodedata.normalize("NFKC", text).translate(_MAP)
    return _BREAKS.sub(" ", text).strip().lower()


def joined(text: str) -> str:
    """Half-space words written without the half-space, once each."""
    words = dict.fromkeys(m.group().replace(ZWNJ, "") for m in _JOINABLE.finditer(text or ""))
    return normalize(" ".join(words))


def tokens(text: str) -> list[str]:
    return _TOKEN.findall(normalize(text))


def words(normalized: str) -> str:
    """Tokens of an already normalized string, joined by single spaces."""
    return " ".join(_TOKEN.findall(normalized))


def path_text(url: str) -> str:
    """The readable part of a URL: path and query, decoded, no host."""
    parts = url.split("/", 3)
    rest = f"/{parts[3]}" if len(parts) > 3 else "/"
    return normalize(unquote(rest) if "%" in rest else rest)


class Term:
    """What the user typed. Matches whole words, the last one as a prefix."""

    def __init__(self, raw: str):
        self.raw = raw.strip()
        self.tokens = tokens(raw)
        self.phrase = " ".join(self.tokens)
        variants = [self.phrase]
        if ZWNJ in raw:
            variants.append(" ".join(tokens(raw.replace(ZWNJ, ""))))
        if 2 <= len(self.tokens) <= 3 and all("\u0600" <= t[0] <= "\u06ff" for t in self.tokens):
            variants.append("".join(self.tokens))   # «کتاب خانه» also finds «کتابخانه»
        self.variants = [v for v in dict.fromkeys(variants) if v]
        parts = {t for v in self.variants for t in v.split()}
        self.needles = tuple({t for t in parts if len(t) > 2} or parts)

    def __bool__(self) -> bool:
        return bool(self.variants)

    def near(self, normalized: str) -> bool:
        """Cheap first look: could this string mention the term at all?"""
        return any(n in normalized for n in self.needles)

    def in_words(self, words: str) -> bool:
        """words = space-joined tokens."""
        padded = f" {words}"
        return any(f" {v}" in padded for v in self.variants)

    def exact(self, words: str) -> bool:
        padded = f" {words} "
        return any(f" {v} " in padded for v in self.variants)

    def all_tokens(self, words: str) -> bool:
        padded = f" {words}"
        return len(self.tokens) > 1 and all(f" {t}" in padded for t in self.tokens)

    def fts(self) -> str:
        return " OR ".join(f'"{v}" *' for v in self.variants)
