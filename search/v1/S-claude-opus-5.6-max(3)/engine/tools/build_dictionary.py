"""Builds seed/dictionary.tsv.gz, the tag dictionary. Run while still online.

    python engine/tools/build_dictionary.py --raw /tmp/dictionary-sources

Expected files in the folder (docs/REUSE.md lists the addresses and licences):
  hazm-words.dat, ner.parquet, topics/, so_*.json, top-pypi.json, Packages.xz,
  english.txt, begard-lexicon.json

Output columns: normalised term, tag, kind (tech | name | word), weight.
Names of persons are left out on purpose: this tool should not index people.
"""

from __future__ import annotations

import argparse
import collections
import gzip
import json
import lzma
import math
import re
import sys
from pathlib import Path

ENGINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ENGINE))

from rozaneh import fa  # noqa: E402
from rozaneh.tagger import key_of  # noqa: E402

ENTITY_KINDS = {"GPE", "ORG", "WORK_OF_ART", "NORP", "PRODUCT", "FAC", "MED", "DISEASE", "EVENT", "LAW",
                "LANGUAGE", "MISC"}
# Words of menus, footers and directory listings. They describe no site.
INTERFACE = """صفحه اصلی خانه تماس درباره ما ورود ثبت نام جستجو سایت وب بیشتر ادامه مطلب مشاهده همه حقوق
محفوظ کلیه دسته بندی منو لینک نظر نظرات پاسخ ارسال دانلود رایگان خرید فروش قیمت تومان ریال سبد کاربری حساب
شماره تلفن همراه ایمیل نشانی آدرس روز ماه سال ساعت دقیقه تاریخ امروز دیروز فردا شنبه یکشنبه دوشنبه سه‌شنبه
چهارشنبه پنجشنبه جمعه فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند شما آنها خود کنید
شده کرد باشد جدید جدیدترین آخرین محبوب محبوبترین برچسب نویسنده منتشر انتشار بازدید اشتراک گذاری قبلی بعدی
صفحات محصول محصولات خدمات شرکت مقاله مقالات اخبار خبر پشتیبانی راهنما سوالات متداول قوانین مقررات حریم
خصوصی index parent directory home login search menu contact about copyright rights reserved name last modified
size description read more privacy terms policy cookie cookies submit next previous click page pages site website
web online new news free view all here back top post posts comment comments share email phone address date time
day month year today sign register account user users password help support faq blog home version file files
list item items total show hide open close yes no true false null none default other test example general
data info information get set use used using one two three first second work make see like need also may""".split()


def english_words(path: Path) -> set[str]:
    words = set()
    for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        word = line.strip()
        if word.isascii() and word.isalpha() and word.islower():
            words.add(word)
    return words


def topics(folder: Path):
    for index in folder.glob("*/index.md"):
        text = index.read_text(encoding="utf-8", errors="ignore")
        yield index.parent.name
        for key in ("display_name", "aliases"):
            found = re.search(rf"^{key}:\s*(.+)$", text, re.M)
            if found:
                yield from (part.strip().strip("'\"") for part in found.group(1).split(","))


def entities(path: Path):
    import pyarrow.parquet as parquet

    table = parquet.read_table(path, columns=["tokens", "ner_tags"]).to_pydict()
    counts: collections.Counter = collections.Counter()
    for tokens, labels in zip(table["tokens"], table["ner_tags"]):
        current: list[str] = []
        kind = None
        for token, label in [*zip(tokens, labels), ("", "O")]:
            if current and (label[:2] != "I-" or label[2:] != kind):
                if kind in ENTITY_KINDS:
                    counts[" ".join(current)] += 1
                current = []
            if label != "O":
                current.append(token)
                kind = label[2:]
    return counts


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw", type=Path, required=True)
    raw = parser.parse_args().raw

    stop = {key_of(w) for w in INTERFACE}
    stop |= {key_of(w) for w in (ENGINE / "config" / "hazm_stopwords.txt").read_text(encoding="utf-8").split()}
    english = english_words(raw / "english.txt")
    best: dict[str, tuple[str, str, float]] = {}
    totals: collections.Counter = collections.Counter()

    def add(term: str, kind: str, weight: float, origin: str) -> None:
        term = " ".join(fa.clean(term).strip(" .,:;«»\"'()[]").split())
        key = key_of(term)
        if not key or key in stop or key.replace(" ", "").isdigit() or len(key) < 3 or len(key) > 80:
            return
        parts = key.split()
        if len(parts) > 5 or all(p in stop for p in parts):
            return
        if not re.fullmatch(r"[a-z0-9 \u0600-\u06ff]+", key):
            return
        old = best.get(key)
        if old is None:
            totals[origin] += 1
        if old is None or weight > old[2]:
            best[key] = (term.replace(" ", "_"), kind, round(weight, 2))

    known_tech: set[str] = set()
    for name in topics(raw / "topics"):
        known_tech.add(key_of(name))
        add(name, "tech", 3.0, "GitHub topics")
    for file in sorted(raw.glob("so_*.json")):
        for tag in json.loads(file.read_text(encoding="utf-8")).get("items", []):
            key = key_of(tag["name"])
            generic = key in english and key not in known_tech
            add(tag["name"], "word" if generic else "tech", 0.8 if generic else 3.0, "Stack Overflow tags")
            if not generic:
                known_tech.add(key)
    for rank, row in enumerate(json.loads((raw / "top-pypi.json").read_text(encoding="utf-8"))["rows"]):
        if key_of(row["project"]) not in english:
            add(row["project"], "tech", 2.6 if rank < 4000 else 2.0, "PyPI")
    skipped = ("lib", "fonts-", "golang-", "node-", "r-cran-", "ruby-", "haskell-", "task-", "linux-image")
    ends = ("-dev", "-doc", "-data", "-dbg", "-common", "-dbgsym", "-examples", "-l10n")
    with lzma.open(raw / "Packages.xz", "rt", encoding="utf-8") as lines:
        for line in lines:
            if line.startswith("Package: "):
                name = line[9:].strip()
                if not name.startswith(skipped) and not name.endswith(ends) and key_of(name) not in english:
                    add(name, "tech", 1.7, "Debian packages")
    lexicon = json.loads((raw / "begard-lexicon.json").read_text(encoding="utf-8"))["entries"]
    for word, entry in lexicon.items():
        add(word, "tech" if word.isascii() else "name", 1.8, "begard lexicon")
        for other in entry.get("translations", []) + entry.get("synonyms", []):
            add(other, "name", 1.5, "begard lexicon")
    for term, count in entities(raw / "ner.parquet").items():
        if count >= 2 and fa.is_persian(term):
            add(term, "name", (2.2 if " " in term or fa.ZWNJ in term else 1.6), "Persian NER")
    top = math.log(6e8)
    for line in (raw / "hazm-words.dat").read_text(encoding="utf-8").splitlines():
        word, count, kinds = line.split("\t")
        if "V" in kinds.split(",") or kinds in ("ADV", "PRO", "CONJ", "P", "DET", "NUM", "INT"):
            continue
        rarity = 1 - math.log(int(count) + 1) / top if int(count) else 0.35
        add(word, "word", 0.6 + 1.2 * rarity, "hazm words")
    for word in english:
        if len(word) > 3 and not word.endswith(("ing", "ed", "ly", "est")):
            add(word, "word", 0.7, "SCOWL English")

    out = ENGINE / "seed" / "dictionary.tsv.gz"
    with gzip.GzipFile(out, "wb", mtime=0) as target:
        for key in sorted(best):
            tag, kind, weight = best[key]
            target.write(f"{key}\t{tag}\t{kind}\t{weight}\n".encode("utf-8"))
    print(f"{len(best)} terms -> {out} ({out.stat().st_size // 1024} KB)")
    for origin, count in totals.most_common():
        print(f"  {count:>7}  {origin}")


if __name__ == "__main__":
    main()
