"""
Persian and English text normalizer adapted from hazm and Persian NLP standards.
Unifies Arabic/Persian characters (ی/ي, ک/ك), diacritics, and half-space (ZWNJ).
"""

import re
import unicodedata

# Mapping for Arabic to Persian character conversion
CHAR_MAP = {
    'ي': 'ی',
    'ى': 'ی',
    'ئ': 'ی',
    'ك': 'ک',
    'ڪ': 'ک',
    'ګ': 'ک',
    'ة': 'ه',
    'ۀ': 'ه',
    'ؤ': 'و',
    '١': '۱', '٢': '۲', '٣': '۳', '٤': '۴', '٥': '۵',
    '٦': '۶', '٧': '۷', '٨': '۸', '٩': '۹', '٠': '۰',
}

# Remove Arabic Tashkeel / Diacritics (Fatha, Damma, Kasra, Tanwin, Sukun, Shadda)
DIACRITICS_REGEX = re.compile(r'[\u064B-\u0652\u0670]')

# Zero-Width Non-Joiner (نیم‌فاصله)
ZWNJ = '\u200c'

# Multiple space regex
MULTI_SPACE_REGEX = re.compile(r'[ \t\r\f\v]+')
MULTI_NEWLINE_REGEX = re.compile(r'\n{2,}')


def normalize_persian_text(text: str) -> str:
    """Normalizes Persian/English text for uniform indexing and Aho-Corasick matching."""
    if not text:
        return ""

    # Unicode NFKD normalization
    text = unicodedata.normalize('NFKD', text)

    # Character replacements
    for src, dst in CHAR_MAP.items():
        text = text.replace(src, dst)

    # Remove diacritics
    text = DIACRITICS_REGEX.sub('', text)

    # Standardize half-space
    # Replace alternate ZWNJ or invisible chars
    text = text.replace('\u200b', ZWNJ).replace('\u200e', '').replace('\u200f', '')

    # Remove redundant ZWNJ before or after regular spaces
    text = re.sub(r'[ ]+' + ZWNJ, ' ', text)
    text = re.sub(ZWNJ + r'[ ]+', ' ', text)
    text = re.sub(ZWNJ + r'{2,}', ZWNJ, text)

    # Normalize whitespace
    text = MULTI_SPACE_REGEX.sub(' ', text)
    text = MULTI_NEWLINE_REGEX.sub('\n', text)

    return text.strip().lower()


def extract_search_terms(text: str) -> list[str]:
    """Tokenize normalized text into unique search terms."""
    normalized = normalize_persian_text(text)
    # Split by whitespace or common punctuation
    tokens = re.split(r'[\s,;:!?؟،؛.\-_/\\()\[\]{}"]+', normalized)
    return [t for t in tokens if len(t) > 1]
