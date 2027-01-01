"""Pre-Shutdown Initial Database & Automaton Builder.

Builds `data/intranet_search.db` and `data/tagger_automaton.pkl` strictly from
`offline_bundle/seeds/` with ZERO network calls:
1. `bootmortis/iran-hosted-domains` (`bootmortis_domains.txt`)
2. `MiravaOrg/Mirava` (`mirava_mirrors_list.yaml` — Iranian mirrors only)
3. `chocolate4u/Iran-v2ray-rules` (`chocolate4u_v2ray_category_ir.txt`)
4. `https://iran.chabokan.net/` and `https://radio.9craft.ir/` (`iran_chabokan_and_9craft.json`)
5. Enriched Persian titles/descriptions from `Ali-F-Harandi/awesome-iran` (`awesome_iran_sites.json`)

Every entry starts with `status = 'unverified'`.
"""

from __future__ import annotations
import json
from pathlib import Path
from urllib.parse import urlparse

import yaml

from engine.db import DEFAULT_SQLITE_PATH, IntranetDB, canonicalize_url, extract_domain, utc_now_iso
from engine.tagger import DEFAULT_AUTOMATON_PATH, build_and_save_automaton, get_tagger

ROOT_DIR = Path(__file__).resolve().parent.parent
SEEDS_DIR = ROOT_DIR / "offline_bundle" / "seeds"

# Exclude non-Iranian global mirrors listed in Mirava's global section
FOREIGN_MIRROR_DOMAINS = {
    "mirrors.mit.edu",
    "mirror.freedif.org",
    "mirror.nyist.edu.cn",
    "mirror.nju.edu.cn",
    "mirrors.huaweicloud.com",
    "mirrors.ustc.edu.cn",
    "mirror.yandex.ru",
    "mirrors.tuna.tsinghua.edu.cn",
    "mirrors.bfsu.edu.cn",
}


def build_initial_database(
    db_path: Path | str = DEFAULT_SQLITE_PATH,
    bootmortis_limit: int = 2500,
) -> dict:
    """Populate initial SQLite database from offline_bundle/seeds/ with all entries 'unverified'."""
    automaton = build_and_save_automaton(DEFAULT_AUTOMATON_PATH)
    tagger = get_tagger(DEFAULT_AUTOMATON_PATH)

    db = IntranetDB(db_path=db_path, readonly=False)
    db.init_schema()

    now = utc_now_iso()
    records_to_insert: list[tuple] = []
    tags_to_insert: list[tuple] = []
    seen_urls: set[str] = set()
    counts_by_source: dict[str, int] = {
        "chabokan_and_9craft": 0,
        "mirava": 0,
        "chocolate4u_v2ray": 0,
        "awesome_iran": 0,
        "bootmortis": 0,
    }

    def queue_entry(
        raw_url: str,
        title: str,
        description: str,
        origin: str,
        is_dir: bool,
        bucket: str,
    ) -> None:
        canon = canonicalize_url(raw_url)
        dom = extract_domain(canon)
        if not canon or not dom or canon in seen_urls:
            return
        if dom in FOREIGN_MIRROR_DOMAINS:
            return
        seen_urls.add(canon)
        records_to_insert.append(
            (
                canon,
                dom,
                title.strip()[:200],
                description.strip()[:400],
                origin,
                1 if is_dir else 0,
                "unverified",
                "بارگذاری از بستهٔ اولیهٔ پیش از قطعی (بررسی‌نشده)",
                now,
                now,
            )
        )
        counts_by_source[bucket] = counts_by_source.get(bucket, 0) + 1

        # Pre-tag seed metadata using Aho-Corasick automaton if title/description exists
        if title or description:
            found_tags = tagger.extract_tags(f"{title} {description} {canon}", max_tags=8)
            for t in found_tags:
                tags_to_insert.append((canon, dom, t, "seed", now))

    # 1. iran.chabokan.net & radio.9craft.ir
    chabok_file = SEEDS_DIR / "iran_chabokan_and_9craft.json"
    if chabok_file.exists():
        data = json.loads(chabok_file.read_text(encoding="utf-8"))
        for item in data.get("sources", []):
            queue_entry(
                item["url"],
                item.get("title", ""),
                "",
                item.get("origin", "iran.chabokan.net"),
                bool(item.get("is_directory", False)),
                "chabokan_and_9craft",
            )

    # 2. MiravaOrg/Mirava
    mirava_file = SEEDS_DIR / "mirava_mirrors_list.yaml"
    if mirava_file.exists():
        ydata = yaml.safe_load(mirava_file.read_text(encoding="utf-8")) or {}
        for m in ydata.get("mirrors", []):
            m_url = (m.get("url") or "").strip()
            if not m_url:
                continue
            pkgs = ", ".join(m.get("packages") or [])
            desc = f"{m.get('description', '')} — بسته‌ها: {pkgs}".strip(" —")
            queue_entry(
                m_url,
                f"میرور {m.get('name', '')}".strip(),
                desc,
                "MiravaOrg/Mirava",
                True,
                "mirava",
            )

    # 3. chocolate4u/Iran-v2ray-rules (`category-ir`)
    choc_file = SEEDS_DIR / "chocolate4u_v2ray_category_ir.txt"
    if choc_file.exists():
        for raw_line in choc_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw_line.split("#", 1)[0].strip()
            if not line or line.startswith(("include:", "regexp:", "keyword:", "full:ads")):
                continue
            for prefix in ("domain:", "full:"):
                if line.startswith(prefix):
                    line = line[len(prefix):].strip()
            line = line.split("@", 1)[0].strip()
            if "." in line and " " not in line and not line.startswith("."):
                queue_entry(
                    f"https://{line}/",
                    "",
                    "دامنهٔ داخلی از مجموعه قواعد Iran-v2ray-rules",
                    "chocolate4u/Iran-v2ray-rules",
                    False,
                    "chocolate4u_v2ray",
                )

    # 4. Ali-F-Harandi/awesome-iran
    awesome_file = SEEDS_DIR / "awesome_iran_sites.json"
    if awesome_file.exists():
        adata = json.loads(awesome_file.read_text(encoding="utf-8"))
        for site in adata:
            for key in ("mainLink", "unfilteredLink"):
                link = (site.get(key) or "").strip()
                if not link:
                    continue
                host = (urlparse(link).hostname or "").lower()
                if any(s in host for s in ("t.me", "instagram.com", "twitter.com", "youtube.com", "play.google.com", "apps.apple.com", "github.com")):
                    continue
                queue_entry(
                    link,
                    site.get("name", ""),
                    site.get("description", ""),
                    "awesome-iran",
                    False,
                    "awesome_iran",
                )

    # 5. bootmortis/iran-hosted-domains (`domains.txt`)
    boot_file = SEEDS_DIR / "bootmortis_domains.txt"
    if boot_file.exists():
        all_boot_lines = [
            ln.strip()
            for ln in boot_file.read_text(encoding="utf-8", errors="ignore").splitlines()
            if ln.strip() and not ln.startswith("#") and "." in ln
        ]
        # Prioritize .ir academic/tech/mirror/cloud/news domains + evenly sampled slice across the 127k list
        priority_keywords = (
            ".ac.ir", "mirror", "repo", "cloud", "abr", "git", "doc", "dev", "linux",
            "ubuntu", "python", "data", "ai", "ketab", "radio", "news", "irna", "isna",
        )
        prioritized = [d for d in all_boot_lines if any(k in d.lower() for k in priority_keywords)]
        step = max(1, len(all_boot_lines) // max(1, bootmortis_limit))
        sampled = all_boot_lines[::step]

        combined_boot: list[str] = []
        for d in prioritized + sampled:
            if len(combined_boot) >= bootmortis_limit:
                break
            combined_boot.append(d)

        for dom_entry in combined_boot:
            if counts_by_source["bootmortis"] >= bootmortis_limit:
                break
            queue_entry(
                f"https://{dom_entry}/",
                "",
                "",
                "bootmortis/iran-hosted-domains",
                False,
                "bootmortis",
            )

    with db.connect() as conn:
        conn.executemany(
            """
            INSERT OR IGNORE INTO sites(
                url, canonical_domain, title, description, source_origin,
                is_directory, status, status_reason, created_at, updated_at
            )
            VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            records_to_insert,
        )
        conn.executemany(
            """
            INSERT OR IGNORE INTO tags(target_url, domain, tag, source, created_at)
            VALUES(?, ?, ?, ?, ?)
            """,
            tags_to_insert,
        )
        conn.commit()

    stats = db.get_dashboard_stats()
    return {
        "ok": True,
        "db_path": str(db.db_path),
        "automaton_path": str(DEFAULT_AUTOMATON_PATH),
        "automaton_patterns": len(automaton),
        "seeded_by_source": counts_by_source,
        "total_sites": stats["total_sites"],
        "sites_by_status": stats["sites_by_status"],
    }
