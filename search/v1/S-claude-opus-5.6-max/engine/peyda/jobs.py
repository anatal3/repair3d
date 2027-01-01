"""Starts, pauses, resumes and watches deep searches. One runs at a time."""
from __future__ import annotations

import asyncio
import json
import os
import signal
import sys
from pathlib import Path

from . import config
from .db import Database, GateClosed, now
from .egress import Egress
from .text import norm


class Jobs:
    def __init__(self, db: Database, egress: Egress, home: Path, gate_file: Path):
        self.db, self.egress, self.home, self.gate_file = db, egress, home, gate_file
        self.process: asyncio.subprocess.Process | None = None
        self.job_id: int | None = None
        self.crashes: dict[int, int] = {}

    # -- commands ---------------------------------------------------------
    def start(self, term: str) -> int:
        """Continue the unfinished search for this term, or begin a new one."""
        key = norm(term)
        with self.db.write() as c:
            c.execute("UPDATE jobs SET state='paused', updated_at=? WHERE state='running' AND term_norm<>?", (now(), key))
            row = c.execute("SELECT id, state FROM jobs WHERE term_norm=? AND state IN('running','paused') "
                            "ORDER BY id DESC LIMIT 1", (key,)).fetchone()
            if row:
                c.execute("UPDATE jobs SET state='running', updated_at=? WHERE id=?", (now(), row["id"]))
                return row["id"]
            return c.execute(
                "INSERT INTO jobs(term,term_norm,state,settings,created_at,updated_at) VALUES(?,?,'running',?,?,?)",
                (term.strip(), key, json.dumps(self.db.settings()), now(), now())).lastrowid

    def deeper(self, job_id: int) -> int:
        """Go on after a limit was reached: same queue, limits raised by one more helping."""
        with self.db.write() as c:
            row = c.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
            base, conf = self.db.settings(), json.loads(row["settings"])
            conf["max_pages"] = row["scanned"] + base["max_pages"]
            conf["stop_after_sites"] = row["sites_hit"] + base["stop_after_sites"]
            conf["max_depth"] = max(conf["max_depth"], base["max_depth"])
            c.execute("UPDATE jobs SET state='paused' WHERE state='running'")
            c.execute("UPDATE jobs SET state='running', note=NULL, ended_at=NULL, settings=?, updated_at=? WHERE id=?",
                      (json.dumps(conf), now(), job_id))
        return job_id

    def set_state(self, job_id: int, state: str) -> None:
        with self.db.write() as c:
            if state == "running":
                c.execute("UPDATE jobs SET state='paused' WHERE state='running' AND id<>?", (job_id,))
            c.execute("UPDATE jobs SET state=?, updated_at=?, ended_at=? WHERE id=? AND state IN('running','paused','failed')",
                      (state, now(), now() if state == "stopped" else None, job_id))
            if state == "stopped":
                c.execute("DELETE FROM queue WHERE job_id=?", (job_id,))
        self.crashes.pop(job_id, None)

    # -- views ------------------------------------------------------------
    def view(self, row) -> dict:
        waiting = self.db.value("SELECT COUNT(*) FROM queue WHERE job_id=? AND state=0", (row["id"],))
        conf = json.loads(row["settings"])
        alive = self.process is not None and self.job_id == row["id"]
        return {
            "id": row["id"], "term": row["term"], "state": row["state"], "note": row["note"], "alive": alive,
            "scanned": row["scanned"], "waiting": waiting, "errors": row["errors"], "robots": row["robots"],
            "sitesHit": row["sites_hit"], "pagesHit": row["pages_hit"], "bertina": row["bertina"],
            "current": row["current"] or "", "maxPages": conf["max_pages"], "maxDepth": conf["max_depth"],
            "stopAfter": conf["stop_after_sites"], "createdAt": row["created_at"], "updatedAt": row["updated_at"],
            "endedAt": row["ended_at"],
        }

    def for_term(self, term: str) -> dict | None:
        row = self.db.one("SELECT * FROM jobs WHERE term_norm=? ORDER BY id DESC LIMIT 1", (norm(term),))
        return self.view(row) if row else None

    def latest(self, limit: int = 30) -> list[dict]:
        return [self.view(r) for r in self.db.all("SELECT * FROM jobs ORDER BY updated_at DESC, id DESC LIMIT ?", (limit,))]

    # -- supervision ------------------------------------------------------
    async def run(self) -> None:
        """A job marked "running" without a process is (re)started: after a crash, a
        reboot, or when the shutdown is confirmed again."""
        while True:
            await asyncio.sleep(0.7)
            try:
                if self.process is not None:
                    if self.process.returncode is not None:
                        self._ended()
                    continue
                if self.db.gate() != "shutdown":
                    continue
                row = self.db.one("SELECT id FROM jobs WHERE state='running' ORDER BY updated_at DESC LIMIT 1")
                if row:
                    await self._spawn(row["id"])
            except GateClosed:
                continue
            except Exception as error:
                print(f"jobs: {error!r}", flush=True)
                await asyncio.sleep(5)

    async def _spawn(self, job_id: int) -> None:
        browsers = config.runtime() / "browsers"
        env = {**os.environ, "PYTHONPATH": str(config.ENGINE_DIR), "PYTHONUNBUFFERED": "1",
               "PLAYWRIGHT_BROWSERS_PATH": str(browsers)}
        log = open(self.home / "crawler.log", "ab")
        self.process = await asyncio.create_subprocess_exec(
            sys.executable, "-W", "ignore", "-m", "peyda.spider", "--job", str(job_id), "--db", str(self.db.path),
            "--gate", str(self.gate_file), "--home", str(self.home), "--proxy", self.egress.url("crawler"),
            "--bertina", config.BERTINA, *(["--browser"] if browsers.exists() else []),
            stdout=log, stderr=log, env=env)
        log.close()
        self.job_id = job_id
        asyncio.ensure_future(self.process.wait())

    def _ended(self) -> None:
        job_id, code = self.job_id, self.process.returncode
        self.process, self.job_id = None, None
        if code == 0 or job_id is None:
            return
        self.crashes[job_id] = self.crashes.get(job_id, 0) + 1
        if self.crashes[job_id] >= 3:
            with self.db.write() as c:
                c.execute("UPDATE jobs SET state='failed', note=?, updated_at=? WHERE id=?",
                          (f"crawler exited with code {code}; see crawler.log", now(), job_id))

    async def stop(self) -> None:
        if self.process is not None and self.process.returncode is None:
            self.process.send_signal(signal.SIGINT)
            try:
                await asyncio.wait_for(self.process.wait(), 15)
            except asyncio.TimeoutError:
                self.process.kill()
