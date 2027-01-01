#!/usr/bin/env python3
"""Aho-Corasick tagger built on pyahocorasick.

  tagger.py build <dictionary.tsv> <automaton.bin>
  tagger.py serve <dictionary.tsv> <automaton.bin>   (JSON lines on stdin/stdout)

Dictionary lines: term<TAB>tag. Normalisation mirrors src/engine/normalize.ts;
text sent by the app is already normalised.
"""
import json
import os
import pickle
import re
import sys
import unicodedata

import ahocorasick

CHARS = str.maketrans({"ي": "ی", "ى": "ی", "ئ": "ی", "ك": "ک", "ة": "ه", "ۀ": "ه",
                       "أ": "ا", "إ": "ا", "ٱ": "ا", "آ": "ا", "ؤ": "و"})


def normalize(text):
    text = unicodedata.normalize("NFKC", text).translate(CHARS)
    text = re.sub("[\u064b-\u065f\u0670\u0640]", "", text)
    text = re.sub("[۰-۹٠-٩]", lambda m: str(unicodedata.digit(m.group())), text)
    text = re.sub("[\u200b-\u200f\u2028\u2029\ufeff]", " ", text).lower()
    text = "".join(c if c in "+#" or unicodedata.category(c)[0] in "LN" else " " for c in text)
    return " ".join(text.split())


def build(dictionary, target):
    automaton = ahocorasick.Automaton()
    with open(dictionary, encoding="utf-8") as handle:
        for line in handle:
            if line.startswith("#") or "\t" not in line:
                continue
            term, tag = line.rstrip("\n").split("\t")[:2]
            term = normalize(term)
            if len(term) >= 2:
                # Padding with spaces makes every match a whole word / phrase.
                key = f" {term} "
                if key not in automaton:
                    automaton.add_word(key, tag)
    automaton.make_automaton()
    os.makedirs(os.path.dirname(target) or ".", exist_ok=True)
    automaton.save(target + ".tmp", pickle.dumps)
    os.replace(target + ".tmp", target)
    return automaton


def load(dictionary, target):
    if os.path.exists(target) and os.path.getmtime(target) >= os.path.getmtime(dictionary):
        return ahocorasick.load(target, pickle.loads)
    return build(dictionary, target)


def tag(automaton, text):
    counts = {}
    # Doubled spaces let two adjacent words both match with their padding.
    padded = "  ".join(text.split(" "))
    padded = f" {padded} "
    for _, value in automaton.iter(padded):
        counts[value] = counts.get(value, 0) + 1
    # Multi-word terms must be searched on the single-spaced text.
    single = {}
    for _, value in automaton.iter(f" {text} "):
        single[value] = single.get(value, 0) + 1
    for key, number in single.items():
        counts[key] = max(counts.get(key, 0), number)
    return counts


def main():
    command, dictionary, target = sys.argv[1:4]
    if command == "build":
        print(f"{len(build(dictionary, target))} terms -> {target}")
        return
    automaton = load(dictionary, target)
    print(json.dumps({"ready": len(automaton)}), flush=True)
    for line in sys.stdin:
        request = json.loads(line)
        print(json.dumps({"id": request["id"], "tags": tag(automaton, request["text"])}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
