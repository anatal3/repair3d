"""Runs the real engine against the mock web, in a throw-away folder.

The gate, the resolvers and permission to use loopback addresses are passed as
Python objects. The installed program has no flag or variable for any of them.
"""
from __future__ import annotations

import json
import shutil
import tempfile
import time
from pathlib import Path

from peyda import config, db as store
from peyda.engine import Engine
from tests.mockweb import MockWeb


class Gate:
    def __init__(self, path: Path, state: str = "shutdown"):
        self.path = path
        self.set(state)

    def __call__(self) -> str:
        return self.state

    def set(self, state: str) -> None:
        self.state = state
        self.path.write_text(json.dumps({"state": state, "at": time.time() + 10**6}))


class Lab:
    def __init__(self, **settings):
        self.web = MockWeb()
        self.home = Path(tempfile.mkdtemp(prefix="peyda-lab-"))
        store.create(self.home / "peyda.db").close()
        self.gate = Gate(self.home / "gate.json")
        config.BERTINA = self.web.url("bertina", "/search?q={query}")
        self.engine = Engine(self.home, gate=self.gate, resolvers=self.web.resolvers, allow_private=True)
        self.db = self.engine.db
        self.db.save_settings({"auto_verify": False, "delay": 0, "use_bertina": False, **settings})
        self.engine.start()

    def add(self, url: str, rank: int = 70) -> int:
        with self.db.write() as c:
            return self.engine.index.ensure_site(c, url, "lab", rank=rank)

    def check(self, url: str) -> dict:
        site = self.add(url)
        self.engine.call(self.engine.verifier.check(site, "manual"), 400)
        return dict(self.db.one("SELECT * FROM sites WHERE id=?", (site,)))

    def crawl(self, term: str, seconds: float = 90, until=("done", "failed", "stopped")) -> dict:
        job = self.engine.jobs.start(term)
        return self.wait(job, seconds, until)

    def wait(self, job: int, seconds: float = 90, until=("done", "failed", "stopped")) -> dict:
        end = time.time() + seconds
        while time.time() < end:
            row = self.db.one("SELECT * FROM jobs WHERE id=?", (job,))
            if row["state"] in until and self.engine.jobs.process is None:
                return dict(row)
            time.sleep(0.2)
        log = self.home / "crawler.log"
        raise AssertionError(f"job still {row['state']} after {seconds}s: {dict(row)}\n{log.read_text()[-3000:] if log.exists() else ''}")

    def close(self) -> None:
        self.engine.stop()
        self.web.close()
        shutil.rmtree(self.home, ignore_errors=True)
