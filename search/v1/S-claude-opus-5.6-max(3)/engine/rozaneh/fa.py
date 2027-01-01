"""Persian text normalisation, shared by the index, the queries and the tagger.

The character map comes from hazm (roshan-research/hazm, MIT) and is stored in
config/hazm_charmap.json. The full hazm package is not a runtime dependency: it
pulls in NLTK, gensim and CRF models that this app does not need.
"""

from __future__ import annotations

import re
import unicodedata

from .config import load_json

ZWNJ = "\u200c"

_charmap = load_json("hazm_charmap.json")
_TABLE = str.maketrans(_charmap["src"], _charmap["dst"])
_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_ALEF = str.maketrans("آأإٱ", "اااا")
# Harakat, superscript alef and tatweel carry no meaning for search.
_DIACRITICS = re.compile("[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]")
# Zero-width and bidi control characters, except ZWNJ which is meaningful.
_INVISIBLE = re.compile("[\u200b\u200d-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]")
_WORD = re.compile(r"[^\W_]+", re.UNICODE)
_ZWNJ_WORD = re.compile(rf"[^\W_]+(?:{ZWNJ}+[^\W_]+)+", re.UNICODE)
_HAS_PERSIAN = re.compile("[\u0600-\u06ff]")


def clean(text: str) -> str:
    """Unify characters (ي->ی, ك->ک, digits) but keep the half-space."""
    text = unicodedata.normalize("NFKC", text)
    text = _DIACRITICS.sub("", _INVISIBLE.sub("", text))
    return text.translate(_TABLE).translate(_DIGITS)


def normalize(text: str) -> str:
    """Form stored in the index: like clean(), with half-spaces as spaces."""
    return clean(text).replace(ZWNJ, " ")


def words(text: str) -> list[str]:
    return _WORD.findall(text)


def alternate_forms(cleaned: str) -> str:
    """Extra spellings so that کتاب‌خانه, کتابخانه and کتاب خانه all match, and
    اموزش finds آموزش."""
    extra: set[str] = set()
    for match in _ZWNJ_WORD.finditer(cleaned):
        extra.add(match.group().replace(ZWNJ, ""))
    for word in set(_WORD.findall(cleaned)):
        if word[0] in "آأإٱ" or "آ" in word:
            extra.add(word.translate(_ALEF))
    return " ".join(sorted(extra))


def is_persian(text: str) -> bool:
    return bool(_HAS_PERSIAN.search(text))


def _quoted(tokens: list[str]) -> str:
    phrase = '"' + " ".join(tokens) + '"'
    last = tokens[-1]
    # Latin names are matched by prefix (pytorch -> pytorch3d). Persian is not:
    # short stems would match far too much.
    if len(last) >= 4 and last.isascii():
        phrase += " *"
    return phrase


def match_queries(term: str) -> tuple[str, str]:
    """(exact phrase query, all-words query) in FTS5 syntax. Empty if no words."""
    cleaned = clean(term).lower()
    spaced = words(cleaned.replace(ZWNJ, " "))
    if not spaced:
        return "", ""
    variants = [_quoted(spaced)]
    if ZWNJ in cleaned or (len(spaced) > 1 and is_persian(cleaned)):
        joined = words(cleaned.replace(ZWNJ, "").replace(" ", "") if len(spaced) <= 3 else "")
        if joined:
            variants.append(_quoted(joined))
    folded = [w.translate(_ALEF) for w in spaced]
    if folded != spaced:
        variants.append(_quoted(folded))
    exact = " OR ".join(dict.fromkeys(variants))
    every = " AND ".join(_quoted([w]) for w in dict.fromkeys(spaced))
    return exact, every


def contains(haystack: str, term: str) -> bool:
    """Cheap test used to rank links: does the text mention the term?"""
    flat = " ".join(words(normalize(haystack).lower()))
    needle = " ".join(words(normalize(term).lower()))
    if not needle:
        return False
    if needle.isascii():
        return needle in flat or needle.replace(" ", "") in flat.replace(" ", "")
    return f" {needle} " in f" {flat} "
