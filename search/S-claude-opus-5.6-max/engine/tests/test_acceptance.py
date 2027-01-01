"""The acceptance tests from the brief, plus the cases most likely to go wrong.

    python -m unittest -v tests.test_acceptance

Real dnsx, httpx, katana, Chromium, Scrapy and SQLite against local mock pages.
"""
from __future__ import annotations

import hashlib
import unittest

from peyda import config
from peyda.db import GateClosed, connect
from peyda.search import search
from tests.lab import Lab
from tests.mockweb import SLOW_SECONDS


def dump(path) -> str:
    conn = connect(path)
    digest = hashlib.sha256()
    tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND sql NOT LIKE '%fts5%' ORDER BY name")]
    for table in tables:
        for row in conn.execute(f'SELECT * FROM "{table}"'):
            digest.update(repr(tuple(row)).encode())
    conn.close()
    return digest.hexdigest()


class Verification(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab = Lab()

    @classmethod
    def tearDownClass(cls):
        cls.lab.close()

    def look(self, name, status, secure=False, **flags):
        site = self.lab.check(self.lab.web.url(name, secure=secure))
        self.assertEqual(site["status"], status, f"{name}: {site['reason']}")
        for flag, value in flags.items():
            self.assertEqual(bool(site[flag]), value, f"{name}.{flag}: {site['reason']}")
        self.assertTrue(site["reason"])
        self.assertIsNotNone(site["checked_at"])
        return site

    # -- required by the brief --------------------------------------------
    def test_healthy_page_is_working(self):
        site = self.look("healthy", "working", slow=False, incomplete=False)
        self.assertGreaterEqual(site["load_ms"], 0)

    def test_very_slow_page_is_working(self):
        site = self.look("slow", "working", slow=True)
        self.assertGreaterEqual(site["load_ms"], SLOW_SECONDS * 1000)

    def test_page_with_broken_assets_is_working(self):
        self.look("broken", "working", incomplete=True)

    def test_captcha_page_is_unknown(self):
        self.look("captcha", "unknown")

    def test_filter_page_with_http_200_is_filtered(self):
        self.look("filterpage", "filtered")

    # -- false "dead" and false "filtered" ---------------------------------
    def test_article_quoting_the_filter_address_is_working(self):
        self.look("article", "working")

    def test_shop_with_login_box_and_captcha_widget_is_working(self):
        self.look("shop", "working")

    def test_full_page_with_wrong_status_code_is_working(self):
        self.look("oddstatus", "working", incomplete=True)

    def test_expired_certificate_is_working(self):
        site = self.look("expired", "working", secure=True, incomplete=True)
        self.assertIn("گواهی", site["reason"])

    def test_one_lying_resolver_does_not_hide_a_site(self):
        self.look("halffiltered", "working")

    def test_javascript_page_is_working(self):
        self.look("app", "working")

    # -- the other verdicts -------------------------------------------------
    def test_dns_filtering_is_filtered(self):
        self.look("dnsfiltered", "filtered")

    def test_login_403_and_500_are_unknown(self):
        for name in ("login", "forbidden", "servererror"):
            with self.subTest(name):
                self.look(name, "unknown")

    def test_unreachable_is_kept_and_rechecked(self):
        for name in ("dead", "missing"):
            with self.subTest(name):
                site = self.look(name, "unreachable")
                self.assertGreater(site["next_check"], site["checked_at"])
                self.assertIn({"dead": "اتصال", "missing": "دی‌ان‌اس"}[name], site["reason"])

    def test_manual_working_wins_over_the_engine(self):
        site = self.look("dead", "unreachable")
        self.lab.engine.index.override("mark_working", "domain", site["url"])
        self.look("dead", "unreachable")  # the engine still says so in its history
        shown = search(self.lab.db, self.lab.engine.index, "dead")["results"]
        self.assertEqual([(s["host"].split(":")[0], s["status"]) for s in shown], [("dead.test", "working")])

    def test_history_keeps_reason_time_and_every_attempt(self):
        site = self.look("forbidden", "unknown")
        row = self.lab.db.one("SELECT * FROM check_history WHERE site_id=? ORDER BY id DESC", (site["id"],))
        self.assertIn("403", row["reason"])
        self.assertIn("httpx", row["attempts"])

    def test_foreign_asset_is_refused_by_the_gateway(self):
        self.lab.engine.call(self.lab.engine.browser.open(self.lab.web.url("broken"), 30), 60)
        google = [r for r in self.lab.engine.egress.recent if r["host"].endswith("googleapis.com")]
        self.assertTrue(google)
        self.assertEqual({(r["outcome"], r["ip"]) for r in google}, {("blocked-foreign-service", "")})

    def test_incomplete_names_never_reach_dns(self):
        from peyda import tools

        asked = {s: n for s, (n, _) in self.lab.engine.resolver.stats.items()}
        gate = self.lab.engine.egress
        self.lab.engine.call(tools.katana(self.lab.web.url("app"), proxy=gate.url("katana"),
                                          resolvers=self.lab.engine.resolver.servers, seconds=20), 60)
        probes = [r for r in gate.recent if "." not in r["host"]]
        self.assertEqual({r["outcome"] for r in probes} - {"incomplete-name"}, set())
        self.assertTrue(all(self.lab.engine.resolver.stats[s][0] - n <= 2 for s, n in asked.items()))

    def test_everyday_words_do_not_become_tags(self):
        found = {t for t, _, _ in self.lab.engine.tagger.tag(
            title="", heads="", body="این متن نشان می‌دهد که بله، سمت راست دیوار در تاریخ ۱۰ دی رنگ شد", path="")}
        self.assertFalse(found & {"نقشه", "پیام‌رسان", "راست", "بازار", "تاریخ"}, found)
        found = {t for t, _, _ in self.lab.engine.tagger.tag(title="نصب PyTorch روی اوبونتو", heads="", body="", path="")}
        self.assertLessEqual({"پای‌تورچ", "اوبونتو"}, found)


class DeepSearch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab = Lab(max_pages=60, stop_after_sites=1)

    @classmethod
    def tearDownClass(cls):
        cls.lab.close()

    def find(self, term):
        return search(self.lab.db, self.lab.engine.index, term)

    def test_1_not_found_is_qualified_by_pages_scanned(self):
        result = self.find("pytorch")
        self.assertEqual((result["results"], result["scanned"]["pages"]), ([], 0))

    def test_2_term_four_links_deep_is_found_at_its_exact_address(self):
        self.lab.add(self.lab.web.url("deep"))
        job = self.lab.crawl("pytorch")
        self.assertEqual((job["state"], job["note"]), ("done", "found"), job)
        exact = self.lab.web.url("deep", "/packages/science/learning/frameworks/")
        page = self.find("pytorch")["results"][0]["pages"][0]  # the page itself, ahead of the file it links to
        self.assertEqual(page["url"], exact)
        self.assertEqual(page["depth"], 4)
        self.assertEqual(page["section"], {"title": "پای‌تورچ", "url": exact + "#torch"})
        self.assertTrue(any(run.get("hit") and run["t"] == "pytorch" for run in page["snippet"]))

    def test_3_next_search_answers_from_storage(self):
        before = sum(self.lab.web.seen.values())
        self.assertEqual(self.find("PyTorch")["found"]["sites"], 1)
        self.assertGreater(self.find("علمی")["found"]["pages"], 0)  # seen while looking for pytorch
        self.assertEqual(sum(self.lab.web.seen.values()), before)

    def test_4_files_are_listed_but_never_downloaded(self):
        files = [p for s in self.find("pytorch")["results"] for p in s["pages"] if p["kind"] == "file"]
        self.assertTrue(files and files[0]["url"].endswith(".whl"))
        self.assertFalse([p for p in self.lab.web.seen if p.endswith(".whl")])

    def test_5_robots_rules_are_respected_and_counted(self):
        self.assertFalse([p for p in self.lab.web.seen if "/private/" in p])

    def test_6_endless_calendar_stops_at_the_limits(self):
        self.lab.db.save_settings({"max_pages": 40, "stop_after_sites": 5})
        job = self.lab.crawl("واژه‌ای‌که‌نیست")
        self.assertEqual(job["state"], "done", job)
        self.assertLessEqual(job["scanned"], 45)
        result = self.find("واژه‌ای‌که‌نیست")
        self.assertEqual(result["results"], [])
        self.assertGreater(result["scanned"]["pages"], 0)

    def test_7_bertina_results_are_followed(self):
        self.lab.db.save_settings({"use_bertina": True, "stop_after_sites": 1})
        job = self.lab.crawl("glorytex")
        self.assertEqual((job["note"], job["bertina"]), ("found", "ok:1"), job)
        self.assertEqual(self.find("glorytex")["results"][0]["pages"][0]["url"], self.lab.web.url("bybertina", "/docs/install"))
        self.assertEqual(sum(n for p, n in self.lab.web.seen.items() if p.startswith("bertina.test/search")), 1)
        self.lab.db.save_settings({"use_bertina": False})

    def test_7b_text_drawn_by_scripts_is_found(self):
        self.lab.add(self.lab.web.url("app"))
        job = self.lab.crawl("مخزن دوم")
        self.assertEqual(job["note"], "found", job)
        self.assertEqual(self.find("مخزن دوم")["results"][0]["pages"][0]["url"], self.lab.web.url("app"))

    def test_8_persian_spelling_variants_match(self):
        for term in ("یادگيري", "چارچوب ها", "چارچوب‌ها", "چارچوبها", "بسته ها", "پاي‌تورچ"):
            with self.subTest(term):
                self.assertGreater(self.find(term)["found"]["pages"], 0)

    def test_9_deleted_sites_and_wrong_tags_never_return(self):
        index, db = self.lab.engine.index, self.lab.db
        url = self.lab.web.url("deep", "/packages/science/")
        host = url.split("/")[2]
        tag = db.value("SELECT t.name FROM site_tags x JOIN tags t ON t.id=x.tag_id JOIN sites s ON s.id=x.site_id WHERE s.host=? LIMIT 1", (host,))
        self.assertIsNotNone(tag)
        index.override("wrong_tag", "domain", url, tag)
        with db.write() as c:  # force the page to be indexed again
            c.execute("UPDATE pages SET hash=''")
        self.lab.crawl("بازی‌ناموجود")
        self.assertIsNone(db.one("SELECT 1 FROM site_tags x JOIN tags t ON t.id=x.tag_id JOIN sites s ON s.id=x.site_id "
                                 "WHERE s.host=? AND t.name=?", (host, tag)))
        index.override("delete", "domain", url)
        self.assertEqual(self.find("pytorch")["results"], [])
        self.assertIsNone(self.lab.add(url))
        self.assertEqual(db.value("SELECT COUNT(*) FROM pages WHERE url LIKE ?", (f"%{host}%",)), 0)


class PauseAndGate(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab = Lab(max_pages=500, per_host=2, max_depth=20)

    @classmethod
    def tearDownClass(cls):
        cls.lab.close()

    def test_1_pause_keeps_the_queue_and_resume_reads_nothing_twice(self):
        import time

        lab = self.lab
        lab.check(lab.web.url("filterpage"))  # a filtered site must not keep an exhausted search alive
        lab.add(lab.web.url("wide"))
        job = lab.engine.jobs.start("نایافتنی")
        while lab.db.value("SELECT scanned FROM jobs WHERE id=?", (job,)) < 15:
            time.sleep(0.1)
        lab.engine.jobs.set_state(job, "paused")
        paused = lab.wait(job, 30, ("paused",))
        waiting = lab.db.value("SELECT COUNT(*) FROM queue WHERE job_id=? AND state=0", (job,))
        self.assertGreater(waiting, 0)
        self.assertLess(paused["scanned"], 121)
        lab.engine.jobs.set_state(job, "running")
        done = lab.wait(job, 90)
        self.assertEqual((done["state"], done["note"]), ("done", "exhausted"), done)
        numbered = {p: n for p, n in lab.web.seen.items() if p.startswith("wide.test/") and p != "wide.test/robots.txt"}
        self.assertEqual(len(numbered), 121)
        self.assertLessEqual(max(numbered.values()), 2)  # only a page cut off by the pause is asked again

    def test_2_nothing_is_recorded_while_international_internet_is_up(self):
        lab, index = self.lab, self.lab.engine.index
        site = lab.add(lab.web.url("healthy"))
        lab.engine.egress.flush(lab.db)
        lab.gate.set("international")
        try:
            before = dump(lab.home / "peyda.db")
            lab.engine.call(lab.engine.verifier.check(site, "manual"), 200)
            for change in (lambda: lab.engine.jobs.start("x"), lambda: index.override("delete", "domain", lab.web.url("healthy")),
                           lambda: lab.engine.add_source("http://other.test/", "url"), lambda: lab.db.save_settings({"delay": 3}),
                           lambda: lab.add(lab.web.url("another"))):
                self.assertRaises(GateClosed, change)
            lab.engine.egress.flush(lab.db)
            self.assertEqual(dump(lab.home / "peyda.db"), before)
        finally:
            lab.gate.set("shutdown")

    def test_3_crawl_stops_by_itself_when_the_internet_returns(self):
        import time

        lab = self.lab
        lab.add(lab.web.url("deep"))
        job = lab.engine.jobs.start("هیچ‌جا‌نیست")
        while lab.db.value("SELECT scanned FROM jobs WHERE id=?", (job,)) < 3:
            time.sleep(0.05)
        lab.gate.set("international")
        end = time.time() + 30
        while lab.engine.jobs.process is not None and time.time() < end:
            time.sleep(0.1)
        self.assertIsNone(lab.engine.jobs.process)
        frozen = lab.db.value("SELECT COUNT(*) FROM pages")
        time.sleep(1.5)
        self.assertEqual(lab.db.value("SELECT COUNT(*) FROM pages"), frozen)
        lab.gate.set("shutdown")  # and it carries on once the shutdown is confirmed again
        while lab.engine.jobs.process is None and time.time() < end + 20:
            time.sleep(0.1)
        self.assertIsNotNone(lab.engine.jobs.process)
        lab.engine.jobs.set_state(job, "stopped")

    def test_4_directory_pages_are_extracted_even_when_drawn_by_scripts(self):
        lab = self.lab
        for name, expected in (("directory", 5), ("app", 2)):
            with self.subTest(name):
                lab.engine.add_source(lab.web.url(name), "directory")
                lab.engine.call(self._source_done(name), 200)
                row = lab.db.one("SELECT * FROM sources WHERE url=?", (lab.web.url(name),))
                self.assertEqual((row["state"], row["found"]), ("done", expected), dict(row))

    async def _source_done(self, name):
        import asyncio

        while self.lab.db.value("SELECT state FROM sources WHERE url=?", (self.lab.web.url(name),)) == "waiting":
            await asyncio.sleep(0.3)


class RealDatabase(unittest.TestCase):
    def test_real_database_refuses_test_names(self):
        import tempfile
        from pathlib import Path

        from peyda.db import Database
        from peyda.index import Index
        from peyda.seed import install

        path = Path(tempfile.mkdtemp()) / "peyda.db"
        self.assertGreater(install(path), 100_000)
        db = Database(path, lambda: "shutdown")
        with db.write() as c:
            self.assertIsNone(Index(db, None).ensure_site(c, "http://healthy.test:8080/", "x", rank=90))
            self.assertIsNotNone(Index(db, None).ensure_site(c, "https://a-new-site.ir/", "x"))
        self.assertEqual(db.value("SELECT COUNT(*) FROM sites WHERE status<>'unverified'"), 0)

    def test_newer_lists_add_sites_and_respect_decisions(self):
        import gzip
        import tempfile
        from pathlib import Path

        from peyda.db import Database
        from peyda.index import Index
        from peyda.seed import install

        folder = Path(tempfile.mkdtemp())

        def lists(*hosts: str) -> None:
            with gzip.open(folder / "seed.tsv.gz", "wt", encoding="utf-8") as out:
                out.writelines(f"{h}\thttps://{h}/\tmirava\t90\t{h}\t\tلینوکس\n" for h in hosts)

        lists("one.ir", "two.ir")
        self.assertEqual(install(folder / "peyda.db", folder), 2)
        db = Database(folder / "peyda.db", lambda: "shutdown")
        with db.write() as c:
            c.execute("UPDATE sites SET status='working' WHERE host='one.ir'")
        Index(db, None).override("delete", "domain", "https://two.ir/")
        lists("one.ir", "two.ir", "three.ir")
        self.assertEqual(install(folder / "peyda.db", folder), 1)
        self.assertEqual({r["host"]: r["status"] for r in db.all("SELECT host, status FROM sites")},
                         {"one.ir": "working", "three.ir": "unverified"})

    def test_every_resolver_is_domestic(self):
        from peyda.resolver import acceptable

        self.assertEqual([s for s in config.DOMESTIC_RESOLVERS if not acceptable(s)], [])
        self.assertEqual([s for s in ("8.8.8.8", "1.1.1.1", "9.9.9.9") if acceptable(s)], [])


if __name__ == "__main__":
    unittest.main()
