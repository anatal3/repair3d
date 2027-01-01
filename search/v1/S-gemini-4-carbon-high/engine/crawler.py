"""Deep Search Crawler, Bertina Discovery, Katana Integration & Directory Extractor.

Rules enforced:
- Discovery sources ONLY: initial DB, links on verified pages, user-added sources, and https://search.bertina.ir/search?q={query}
- Configurable `max_depth` and `max_pages`
- Loop avoidance (URL canonicalization, path-segment repetition guard, binary-file exclusion)
- Pause & Resume backed by SQLite `crawl_jobs` + `crawl_queue`
- Opportunistic full-page FTS5 + Aho-Corasick `#keyword` indexing of EVERY visited page
- Returns exact deep page or section URL (e.g. `/repos/python/wheelhouse/pytorch/index.html`), never just the homepage
"""

from __future__ import annotations
import json
import subprocess
import tempfile
import time
import urllib.parse
import uuid
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

from bs4 import BeautifulSoup

from engine.db import IntranetDB, canonicalize_url, extract_domain, utc_now_iso
from engine.normalizer import normalize_persian_english, normalize_zwnj_variants
from engine.shutdown_guard import write_resolvers_file
from engine.verifier import BIN_DIR, SiteVerifier, is_binary_url

KATANA_BIN = BIN_DIR / "katana"

REPO_HINT_TOKENS = (
    "mirror", "repo", "pypi", "simple", "package", "packages", "wheel", "wheelhouse",
    "python", "ai", "ml", "dl", "archive", "docs", "pool", "dist", "pub", "share",
)


def has_crawler_trap_loop(url: str) -> bool:
    """Detect endless calendar/symlink/path-repetition crawler traps like /a/b/a/b/a/."""
    parsed = urlparse(url)
    path = parsed.path or "/"
    if len(url) > 512:
        return True
    segments = [seg.lower() for seg in path.split("/") if seg]
    if len(segments) > 12:
        return True
    counts = Counter(segments)
    if any(cnt >= 3 for cnt in counts.values()):
        return True
    return False


class DeepSearchCrawler:
    """Pause/resume capable BFS + best-first intranet deep crawler."""

    def __init__(
        self,
        db: IntranetDB,
        verifier: SiteVerifier,
        per_host_delay_sec: float = 0.25,
        bertina_base_url: str = "https://search.bertina.ir/search?q={query}",
    ) -> None:
        self.db = db
        self.verifier = verifier
        self.per_host_delay_sec = per_host_delay_sec
        self.bertina_base_url = bertina_base_url
        self._last_host_access: dict[str, float] = {}

    def _respect_rate_limit(self, url: str) -> None:
        host = (urlparse(url).hostname or "").lower()
        delay = 0.01 if host in ("127.0.0.1", "localhost") else self.per_host_delay_sec
        last_t = self._last_host_access.get(host, 0.0)
        elapsed = time.monotonic() - last_t
        if elapsed < delay:
            time.sleep(delay - elapsed)
        self._last_host_access[host] = time.monotonic()

    def _discover_from_bertina(self, query: str) -> tuple[list[str], str]:
        """Query https://search.bertina.ir/search?q={query} using explicit domestic resolvers + headless Chromium."""
        if not self.bertina_base_url:
            return [], ""
        encoded_q = urllib.parse.quote_plus(query)
        target_url = self.bertina_base_url.replace("{query}", encoded_q)

        # Resolve bertina domain using domestic resolvers first
        host = urlparse(target_url).hostname or "search.bertina.ir"
        dns_res = self.verifier.resolve_domain_domestic(host)
        if dns_res["all_filtered"]:
            return [], "موتور برتینا روی این شبکه فیلتر گزارش شد."

        hl = self.verifier._probe_headless_chromium(target_url)
        html = hl.get("html") or ""
        if not html:
            http_fallback = self.verifier._fetch_http_python(target_url)
            html = http_fallback.get("html") or ""
            if not http_fallback.get("ok"):
                return [], "دسترسی به search.bertina.ir در این لحظه برقرار نشد؛ جستجو از پایگاه‌دادهٔ داخلی ادامه یافت."

        soup = BeautifulSoup(html, "lxml")
        found_urls: list[str] = []
        for a_tag in soup.find_all("a", href=True):
            href = (a_tag.get("href") or "").strip()
            if not href.startswith(("http://", "https://")):
                continue
            canon = canonicalize_url(href)
            dom = extract_domain(canon)
            if not canon or not dom or "bertina.ir" in dom:
                continue
            if not self.db.is_deleted(canon) and canon not in found_urls:
                found_urls.append(canon)
                self.db.add_site_if_allowed(
                    canon,
                    source_origin="bertina_search",
                    discovered_from=target_url,
                )
        return found_urls[:25], ""

    def _discover_links_katana(self, url: str) -> list[str]:
        """Use bundled `offline_bundle/bin/katana -duc -r <resolvers>` for supplementary link discovery."""
        if not KATANA_BIN.exists():
            return []
        parsed = urlparse(url)
        is_local = (parsed.hostname or "") in ("127.0.0.1", "localhost")
        cmd = [
            str(KATANA_BIN),
            "-duc",
            "-silent",
            "-jsonl",
            "-u", url,
            "-depth", "1",
            "-timeout", "6",
            "-retry", "1",
        ]
        discovered: list[str] = []
        with tempfile.TemporaryDirectory(prefix="intranet_katana_") as tmpd:
            if not is_local and self.verifier.resolvers:
                res_file = write_resolvers_file(self.verifier.resolvers[:6], Path(tmpd) / "resolvers.txt")
                cmd.extend(["-r", str(res_file)])
            t0 = time.monotonic()
            try:
                proc = subprocess.run(cmd, text=True, capture_output=True, timeout=12)
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                for line in (proc.stdout or "").splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        obj = json.loads(line)
                        endpoint = (
                            (obj.get("request") or {}).get("endpoint")
                            or obj.get("endpoint")
                            or ""
                        )
                    except Exception:
                        endpoint = line if line.startswith("http") else ""
                    canon = canonicalize_url(endpoint)
                    if canon and not is_binary_url(canon) and not has_crawler_trap_loop(canon):
                        if canon not in discovered:
                            discovered.append(canon)
                self.db.log_connection(
                    tool="katana",
                    destination=url,
                    resolver_used="explicit-domestic" if not is_local else "loopback",
                    purpose="کشف پیوندهای صفحه با katana (-duc)",
                    status="ok",
                    latency_ms=elapsed_ms,
                    notes=f"links={len(discovered)}",
                )
            except Exception as exc:
                self.db.log_connection(
                    tool="katana",
                    destination=url,
                    purpose="کشف پیوندهای صفحه با katana",
                    status="skipped",
                    notes=type(exc).__name__,
                )
        return discovered[:80]

    def _compute_link_priority(self, parent_domain: str, candidate_url: str, anchor_text: str, query_variants: list[str]) -> int:
        """Rank candidate links so promising subfolders/sections are explored first without dropping others."""
        hay = normalize_persian_english(f"{candidate_url} {anchor_text}")
        if any(v in hay for v in query_variants):
            return 5  # Highest priority: query appears in URL or link text!
        score = 50
        cand_dom = extract_domain(candidate_url)
        if cand_dom == parent_domain:
            score -= 15  # Prefer deeper paths inside current working repository/site
        if any(tok in hay for tok in REPO_HINT_TOKENS):
            score -= 15
        return max(10, score)

    def create_deep_crawl_job(
        self,
        query: str,
        max_depth: int = 4,
        max_pages: int = 35,
        seed_urls: list[str] | None = None,
        enable_bertina: bool = True,
        stop_on_first_exact: bool = False,
    ) -> str:
        """Initialize a persistent crawl job and populate initial frontier queue."""
        if self.db.readonly:
            raise PermissionError("شروع خزش در زمان برقراری اینترنت بین‌الملل مسدود است.")

        job_id = uuid.uuid4().hex[:12]
        norm_q = normalize_persian_english(query)
        variants = normalize_zwnj_variants(query)
        now = utc_now_iso()
        warnings: list[str] = []

        initial_candidates: list[tuple[str, int, str]] = []

        # 1. Explicit seed URLs if supplied
        for su in seed_urls or []:
            cu = canonicalize_url(su)
            if cu and not self.db.is_deleted(cu):
                initial_candidates.append((cu, 1, "explicit_seed"))

        # 2. Bertina search (`https://search.bertina.ir/search?q={query}`) unless disabled (e.g., loopback test)
        bertina_checked = 0
        if enable_bertina:
            bertina_checked = 1
            bertina_urls, b_warn = self._discover_from_bertina(query)
            if b_warn:
                warnings.append(b_warn)
            for bu in bertina_urls:
                initial_candidates.append((bu, 8, "bertina"))

        # 3. Initial database + verified sites + previously discovered links
        if not seed_urls:
            with self.db.connect() as conn:
                # Prefer sites matching query or directory/mirror sites first, then general sites
                site_rows = conn.execute(
                    """
                    SELECT url, title, description, is_directory, status
                    FROM sites
                    WHERE status IN ('working', 'unverified', 'unknown')
                    ORDER BY
                      CASE status WHEN 'working' THEN 0 WHEN 'unverified' THEN 1 ELSE 2 END,
                      is_directory DESC,
                      id ASC
                    LIMIT 60
                    """
                ).fetchall()
                for r in site_rows:
                    u = r["url"]
                    if self.db.is_deleted(u, conn=conn):
                        continue
                    hay = normalize_persian_english(f"{u} {r['title']} {r['description']}")
                    prio = 6 if any(v in hay for v in variants) else (18 if r["is_directory"] else 35)
                    initial_candidates.append((u, prio, "sites_db"))

                # Also enqueue unvisited outbound links from already verified pages whose anchor/URL looks relevant
                link_rows = conn.execute(
                    """
                    SELECT to_url, anchor_text FROM links
                    ORDER BY id DESC LIMIT 80
                    """
                ).fetchall()
                for lr in link_rows:
                    tu = lr["to_url"]
                    if self.db.is_deleted(tu, conn=conn):
                        continue
                    hay = normalize_persian_english(f"{tu} {lr['anchor_text']}")
                    prio = 7 if any(v in hay for v in variants) else 45
                    initial_candidates.append((tu, prio, "verified_links"))

        with self.db.connect() as conn:
            conn.execute(
                """
                INSERT INTO crawl_jobs(
                    id, query, normalized_query, status, max_depth, max_pages,
                    pages_scanned, matches_found, stop_on_first_exact,
                    bertina_checked, warnings_json, created_at, updated_at
                )
                VALUES(?, ?, ?, 'running', ?, ?, 0, 0, ?, ?, ?, ?, ?)
                """,
                (
                    job_id,
                    query,
                    norm_q,
                    max(0, int(max_depth)),
                    max(1, int(max_pages)),
                    1 if stop_on_first_exact else 0,
                    bertina_checked,
                    json.dumps(warnings, ensure_ascii=False),
                    now,
                    now,
                ),
            )
            for cand_url, prio, origin in initial_candidates:
                if not is_binary_url(cand_url) and not has_crawler_trap_loop(cand_url):
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO crawl_queue(job_id, url, depth, priority, discovered_from, visited)
                        VALUES(?, ?, 0, ?, ?, 0)
                        """,
                        (job_id, cand_url, prio, origin),
                    )
            conn.commit()

        return job_id

    def set_job_status(self, job_id: str, new_status: str) -> dict:
        if new_status not in ("running", "paused", "stopped"):
            raise ValueError("وضعیت نامعتبر است.")
        with self.db.connect() as conn:
            conn.execute(
                "UPDATE crawl_jobs SET status = ?, updated_at = ? WHERE id = ?",
                (new_status, utc_now_iso(), job_id),
            )
            conn.commit()
        return self.get_job_state(job_id)

    def get_job_state(self, job_id: str) -> dict:
        with self.db.connect() as conn:
            row = conn.execute("SELECT * FROM crawl_jobs WHERE id = ?", (job_id,)).fetchone()
            if not row:
                raise ValueError(f"شناسهٔ خزش {job_id} یافت نشد.")
            pending = int(
                conn.execute(
                    "SELECT COUNT(*) AS c FROM crawl_queue WHERE job_id = ? AND visited = 0",
                    (job_id,),
                ).fetchone()["c"]
            )
            visited_rows = conn.execute(
                """
                SELECT url, depth, matched, visited_at
                FROM crawl_queue
                WHERE job_id = ? AND visited = 1
                ORDER BY visited_at DESC, id DESC
                LIMIT 20
                """,
                (job_id,),
            ).fetchall()

        job_dict = dict(row)
        try:
            job_dict["warnings"] = json.loads(job_dict.get("warnings_json") or "[]")
        except Exception:
            job_dict["warnings"] = []
        job_dict["pending_queue"] = pending
        job_dict["recent_visited"] = [dict(r) for r in visited_rows]
        job_dict["search_snapshot"] = self.db.search_fts(job_dict["query"])
        return job_dict

    def run_crawl_steps(self, job_id: str, step_budget: int = 8, use_katana: bool = True) -> dict:
        """Execute up to `step_budget` crawl pages for `job_id`, respecting pause/resume & depth/page limits."""
        if self.db.readonly:
            raise PermissionError("اجرای خزش در زمان برقراری اینترنت بین‌الملل مسدود است.")

        steps_done = 0
        while steps_done < step_budget:
            with self.db.connect() as conn:
                job = conn.execute("SELECT * FROM crawl_jobs WHERE id = ?", (job_id,)).fetchone()
                if not job:
                    raise ValueError(f"شناسهٔ خزش {job_id} یافت نشد.")

                if job["status"] != "running":
                    break

                max_depth = int(job["max_depth"])
                max_pages = int(job["max_pages"])
                pages_scanned = int(job["pages_scanned"])
                matches_found = int(job["matches_found"])
                stop_first = bool(job["stop_on_first_exact"])
                query = job["query"]

                if pages_scanned >= max_pages:
                    conn.execute(
                        "UPDATE crawl_jobs SET status = 'completed', updated_at = ? WHERE id = ?",
                        (utc_now_iso(), job_id),
                    )
                    conn.commit()
                    break

                next_item = conn.execute(
                    """
                    SELECT id, url, depth
                    FROM crawl_queue
                    WHERE job_id = ? AND visited = 0
                    ORDER BY priority ASC, depth ASC, id ASC
                    LIMIT 1
                    """,
                    (job_id,),
                ).fetchone()

                if not next_item:
                    conn.execute(
                        "UPDATE crawl_jobs SET status = 'completed', updated_at = ? WHERE id = ?",
                        (utc_now_iso(), job_id),
                    )
                    conn.commit()
                    break

                queue_id = int(next_item["id"])
                target_url = next_item["url"]
                cur_depth = int(next_item["depth"])

                # Mark visited immediately to prevent duplicate cycles
                conn.execute(
                    "UPDATE crawl_queue SET visited = 1, visited_at = ? WHERE id = ?",
                    (utc_now_iso(), queue_id),
                )
                conn.commit()

            if self.db.is_deleted(target_url):
                continue

            self._respect_rate_limit(target_url)
            variants = normalize_zwnj_variants(query)

            ver_res = self.verifier.verify_and_index_url(
                target_url,
                save_page_content=True,
                use_headless_for_assets=False,
                depth=cur_depth,
            )
            steps_done += 1

            matched_here = False
            child_links: list[dict] = []

            if ver_res.get("status") == "working":
                ext = ver_res.get("extracted") or {}
                child_links = list(ext.get("links") or [])

                # Supplement with Katana on depth 0..1 when enabled
                if use_katana and cur_depth <= 1:
                    katana_urls = self._discover_links_katana(ver_res.get("effective_url") or target_url)
                    existing_set = {c["url"] for c in child_links}
                    for ku in katana_urls:
                        if ku not in existing_set:
                            child_links.append({"url": ku, "anchor": ""})

                # Check if current page matched query in FTS / normalized text / URL
                eff_url = canonicalize_url(ver_res.get("effective_url") or target_url)
                with self.db.connect() as conn:
                    prow = conn.execute(
                        "SELECT title, normalized_text, sections_json FROM pages WHERE url = ?",
                        (eff_url,),
                    ).fetchone()
                    if prow:
                        hay = normalize_persian_english(
                            f"{eff_url} {prow['title']} {prow['normalized_text']} {prow['sections_json']}"
                        )
                        if any(v in hay for v in variants):
                            matched_here = True

            # Update job counters & enqueue children if depth < max_depth
            parent_dom = extract_domain(target_url)
            with self.db.connect() as conn:
                conn.execute(
                    "UPDATE crawl_queue SET matched = ? WHERE id = ?",
                    (1 if matched_here else 0, queue_id),
                )
                new_scanned = pages_scanned + 1
                new_matches = matches_found + (1 if matched_here else 0)

                if cur_depth < max_depth and child_links:
                    for cl in child_links:
                        cu = canonicalize_url(cl.get("url", ""))
                        if not cu or is_binary_url(cu) or has_crawler_trap_loop(cu):
                            continue
                        if self.db.is_deleted(cu, conn=conn):
                            continue
                        prio = self._compute_link_priority(
                            parent_dom, cu, cl.get("anchor", ""), variants
                        )
                        conn.execute(
                            """
                            INSERT OR IGNORE INTO crawl_queue(job_id, url, depth, priority, discovered_from, visited)
                            VALUES(?, ?, ?, ?, ?, 0)
                            """,
                            (job_id, cu, cur_depth + 1, prio, target_url),
                        )

                next_status = "completed" if (stop_first and matched_here) or (new_scanned >= max_pages) else None
                if next_status:
                    conn.execute(
                        """
                        UPDATE crawl_jobs
                        SET pages_scanned = ?, matches_found = ?, status = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (new_scanned, new_matches, next_status, utc_now_iso(), job_id),
                    )
                    conn.commit()
                    break
                else:
                    # Keep whatever status user may have toggled (e.g. paused), updating counters
                    conn.execute(
                        """
                        UPDATE crawl_jobs
                        SET pages_scanned = ?, matches_found = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (new_scanned, new_matches, utc_now_iso(), job_id),
                    )
                    conn.commit()

        return self.get_job_state(job_id)

    def extract_directory_page(self, directory_url: str) -> dict:
        """Open a user-supplied directory page and extract all outbound links into `sites` as `unverified`."""
        if self.db.readonly:
            raise PermissionError("استخراج صفحهٔ فهرست در زمان برقراری اینترنت بین‌الملل مسدود است.")

        canon = canonicalize_url(directory_url)
        self.db.add_site_if_allowed(canon, source_origin="user_directory", is_directory=True)
        ver = self.verifier.verify_and_index_url(canon, save_page_content=True, use_headless_for_assets=False)

        added_count = 0
        extracted_links = (ver.get("extracted") or {}).get("links") or []
        with self.db.connect() as conn:
            for item in extracted_links:
                lu = canonicalize_url(item.get("url", ""))
                if not lu or is_binary_url(lu):
                    continue
                sid = self.db.add_site_if_allowed(
                    lu,
                    title=item.get("anchor") or "",
                    source_origin="directory_extracted",
                    discovered_from=canon,
                    conn=conn,
                )
                if sid is not None:
                    added_count += 1
            conn.commit()

        return {
            "directory_url": canon,
            "verification": ver,
            "links_found": len(extracted_links),
            "sites_registered_unverified": added_count,
        }
