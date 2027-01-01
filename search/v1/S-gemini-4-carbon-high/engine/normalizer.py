"""Persian & English text normalizer adapted from roshan-research/hazm (MIT License).

Handles:
- Arabic/Urdu Yeh & Kaf variants (ي, ى, ئ, ۍ, ێ, ې, ے, ۓ, ﯼ, ﯽ -> ی and ك, ڪ, ګ, ڬ, ڭ, ڮ, ﮐ, ﮏ, ﮎ, ﮑ -> ک)
- Arabic Alef/Waw/Heh variants & presentation forms (NFKC-safe mapping without stripping ZWNJ \u200c)
- Arabic diacritics (tashdid, fatha, kasra, tanwin, tatweel/keshide)
- Persian/Arabic/ASCII digit unification so queries like 'python3' or 'پایتون ۳' match seamlessly
- Zero-Width Non-Joiner (ZWNJ / half-space \u200c) normalization + dual token expansion for SQLite FTS5
"""

from __future__ import annotations
import re
import unicodedata

# Explicit 1-to-1 character normalization pairs adapted from hazm/constants.py (MIT License)
_EXPLICIT_CHAR_GROUPS: list[tuple[str, str]] = [
    ("يىئۍێېےۓﯼﯽﯾﯿﻱﻲﻳﻴﻯﻰﺉﺊﺋﺌؠ", "ی"),
    ("كڪګڬڭڮﮎﮏﮐﮑﻙﻚﻛﻜ", "ک"),
    ("أإٱٲٳٵﺁﺃﺄﺇﺈﺍﺎ", "ا"),
    ("ؤٶٷۄۅۆۇۈۉۊۋۏﺅﺆﻭﻮ", "و"),
    ("ةۀھہۂۃەﮦﮧﮨﮩﮪﮫﮬﮭﻩﻪﻫﻬ", "ه"),
    ("پﭗﭘﭙ", "پ"),
    ("چﭻﭼﭽڅڇ", "چ"),
    ("ژﮊﮋڗ", "ژ"),
    ("گﮓﮔﮕڰڱڲڳڴ", "گ"),
    ("\u00a0\u2007\u202f", " "),
    ("“”„‟", '"'),
    ("’‘‚‛", "'"),
]

_CHAR_DICT: dict[int, str] = {}
for src_chars, dst_char in _EXPLICIT_CHAR_GROUPS:
    for ch in src_chars:
        _CHAR_DICT[ord(ch)] = dst_char

# Normalize Persian/Arabic digits to ASCII digits inside canonical index so both '۳' and '3' match
_DIGIT_MAP = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_PERSIAN_DIGIT_MAP = str.maketrans("0123456789٠١٢٣٤٥٦٧٨٩", "۰۱۲۳۴۵۶۷۸۹۰۱۲۳۴۵۶۷۸۹")

# Arabic diacritics, tatweel/keshide, zero-width marks (preserving ZWNJ \u200c)
_DIACRITICS_RE = re.compile(r"[\u064b-\u065f\u0670\u0640\u200b\u200d\u200e\u200f\ufeff]")
_MULTI_ZWNJ_RE = re.compile(r"\u200c{2,}")
_EDGE_ZWNJ_RE = re.compile(r"(?:\u200c+\s+|\s+\u200c+)")
_MULTI_SPACE_RE = re.compile(r"[ \t\r\f\v]+")
_AFFIX_ZWNJ_RE = re.compile(r"([آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی]{2,})\s+(ها|های|هایی|تر|ترین)\b")
_MI_PREFIX_RE = re.compile(r"\b(ن?می)\s+([آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی]{2,})")


def _normalize_arabic_presentation(text: str) -> str:
    """Decompose Arabic presentation forms (U+FB50..U+FDFF, U+FE70..U+FEFF) while keeping ZWNJ intact."""
    parts = text.split("\u200c")
    norm_parts = [unicodedata.normalize("NFKC", p) for p in parts]
    return "\u200c".join(norm_parts)


def normalize_persian_english(text: str, unify_digits_ascii: bool = True) -> str:
    """Normalize Persian & English text preserving ZWNJ (half-space) canonically."""
    if not text:
        return ""
    out = _normalize_arabic_presentation(text)
    out = out.translate(_CHAR_DICT)
    if unify_digits_ascii:
        out = out.translate(_DIGIT_MAP)
    out = _DIACRITICS_RE.sub("", out)
    out = out.lower()
    out = _MULTI_ZWNJ_RE.sub("\u200c", out)
    out = _EDGE_ZWNJ_RE.sub(" ", out)
    out = _AFFIX_ZWNJ_RE.sub("\\1\u200c\\2", out)
    out = _MI_PREFIX_RE.sub("\\1\u200c\\2", out)
    out = _MULTI_SPACE_RE.sub(" ", out)
    return out.strip()


def normalize_zwnj_variants(term: str) -> list[str]:
    """Generate canonical half-space variants for dictionary keys or user queries.

    Example: 'نرم‌افزار' -> ['نرم‌افزار', 'نرم افزار', 'نرمافزار']
    """
    base = normalize_persian_english(term)
    if not base:
        return []
    variants = [base]
    if "\u200c" in base:
        spaced = _MULTI_SPACE_RE.sub(" ", base.replace("\u200c", " ")).strip()
        joined = base.replace("\u200c", "")
        for v in (spaced, joined):
            if v and v not in variants:
                variants.append(v)
    elif " " in base and any("\u0600" <= ch <= "\u06ff" for ch in base):
        zwnj_form = base.replace(" ", "\u200c")
        if zwnj_form not in variants:
            variants.append(zwnj_form)
    return variants


def build_fts_index_text(text: str) -> str:
    """Build SQLite FTS5 indexable text where ZWNJ words are also emitted with spaces and joined."""
    norm = normalize_persian_english(text)
    if not norm:
        return ""
    extra_tokens: list[str] = []
    for token in norm.split():
        if "\u200c" in token:
            extra_tokens.append(token.replace("\u200c", " "))
            extra_tokens.append(token.replace("\u200c", ""))
    if extra_tokens:
        return norm + " " + " ".join(extra_tokens)
    return norm


def to_persian_digits(value: str | int | float) -> str:
    """Format digits into Persian numerals for RTL display."""
    return str(value).translate(_PERSIAN_DIGIT_MAP)
