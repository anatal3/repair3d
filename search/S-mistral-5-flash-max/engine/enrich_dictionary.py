#!/usr/bin/env python3
"""Optional connected-preparation dictionary enrichment from local exports.

Export Persian NER/news datasets from Hugging Face on a preparation machine,
then pass the resulting JSON/JSONL/CSV/TXT files here. This script has no HF
client and makes no network request. Review terms and licenses before building
the trusted automaton with `engine.py init`.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
from pathlib import Path

try:
    from .config import normalize_persian
except ImportError:
    from config import normalize_persian


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from strings(item)
    elif isinstance(value, dict):
        for key in ("text", "sentence", "content", "title", "tokens", "words", "ner_tags"):
            if key in value:
                yield from strings(value[key])


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("inputs", nargs="+", help="local JSON/JSONL/CSV/TXT exports")
    parser.add_argument("--output", default="engine/dictionary.enriched.txt")
    parser.add_argument("--min-length", type=int, default=3)
    args = parser.parse_args()
    terms: set[str] = set()
    for filename in args.inputs:
        path = Path(filename)
        text = path.read_text(encoding="utf-8", errors="replace")
        values = []
        if path.suffix.lower() == ".csv":
            values = list(csv.DictReader(text.splitlines()))
        elif path.suffix.lower() in {".jsonl", ".ndjson"}:
            values = [json.loads(line) for line in text.splitlines() if line.strip()]
        elif path.suffix.lower() == ".json":
            values = [json.loads(text)]
        else:
            values = [text]
        for value in values:
            for string in strings(value):
                for token in re.findall(r"[\w\u0600-\u06ff][\w\u0600-\u06ff\u200c-]+", string, re.UNICODE):
                    normalized = normalize_persian(token)
                    if len(normalized) >= args.min_length and not normalized.isnumeric():
                        terms.add(normalized)
    output = Path(args.output)
    output.write_text("# Locally reviewed enrichment; verify dataset license before distribution\n" + "\n".join(f"{term}|{term}" for term in sorted(terms)) + "\n", encoding="utf-8")
    print(json.dumps({"ok": True, "terms": len(terms), "output": str(output), "network_connections": 0}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
