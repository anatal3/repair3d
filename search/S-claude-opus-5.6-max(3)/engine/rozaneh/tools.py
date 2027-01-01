"""Runs httpx, dnsx and katana with the project's hard rules on every call:

-duc   no update check, ever
-r     explicit resolver: the gateway's own, which asks domestic servers only
-proxy everything through the logging gateway (egress.py)
"""

from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import signal
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

from .config import USER_AGENT

_DURATION = re.compile(r"([\d.]+)(h|ms|µs|us|ns|m|s)")
_UNIT_MS = {"h": 3.6e6, "m": 6e4, "s": 1e3, "ms": 1, "µs": 1e-3, "us": 1e-3, "ns": 1e-6}


@dataclass
class Response:
    url: str
    final_url: str = ""
    status: int = 0
    headers: dict[str, str] = field(default_factory=dict)
    body: bytes = b""
    ms: int | None = None
    ip: str = ""
    error: str = ""
    via: str = "httpx"

    @property
    def content_type(self) -> str:
        return self.headers.get("content-type", "")

    @property
    def gateway_error(self) -> str:
        """Set when our own gateway answered instead of the site."""
        return self.headers.get("x-rozaneh-egress", "")


def duration_ms(text: str) -> int | None:
    parts = _DURATION.findall(text or "")
    return round(sum(float(n) * _UNIT_MS[u] for n, u in parts)) if parts else None


def _headers(raw: dict | None) -> dict[str, str]:
    out = {}
    for key, value in (raw or {}).items():
        if isinstance(value, list):
            value = ", ".join(map(str, value))
        out[key.lower().replace("_", "-")] = str(value)
    return out


class Toolbox:
    def __init__(self, runtime: Path, work_dir: Path, egress):
        self.bin = Path(runtime) / "bin"
        self.work = Path(work_dir)
        self.work.mkdir(parents=True, exist_ok=True)
        self.egress = egress
        self._running: dict[asyncio.subprocess.Process, str] = {}

    def path(self, name: str) -> Path | None:
        candidate = self.bin / name
        return candidate if os.access(candidate, os.X_OK) else None

    def available(self) -> dict[str, bool]:
        return {name: self.path(name) is not None for name in ("httpx", "dnsx", "katana")}

    def kill_all(self, name: str | None = None) -> None:
        for proc, tool in list(self._running.items()):
            if name is None or tool == name:
                self._kill(proc)

    @staticmethod
    def _kill(proc) -> None:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            pass

    async def _lines(self, args: list[str], timeout: float):
        """Yield the JSON objects a tool prints, one per line."""
        proc = await asyncio.create_subprocess_exec(
            *args,
            stdin=asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            start_new_session=True,
            limit=2**28,
            # A clean environment: no inherited proxy variables, private HOME.
            env={"HOME": str(self.work), "PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"},
        )
        self._running[proc] = Path(args[0]).name
        deadline = asyncio.get_running_loop().time() + timeout
        try:
            while True:
                left = deadline - asyncio.get_running_loop().time()
                if left <= 0:
                    return
                try:
                    line = await asyncio.wait_for(proc.stdout.readline(), left)
                except (asyncio.TimeoutError, TimeoutError):
                    return
                except ValueError:  # a single line above the buffer limit
                    continue
                if not line:
                    return
                if line.startswith(b"{"):
                    try:
                        yield json.loads(line)
                    except ValueError:
                        continue
        finally:
            self._kill(proc)
            await proc.wait()
            self._running.pop(proc, None)

    def _files(self, folder: str, **lists) -> dict[str, str]:
        out = {}
        for name, items in lists.items():
            path = Path(folder) / f"{name}.txt"
            path.write_text("\n".join(items) + "\n", encoding="utf-8")
            out[name] = str(path)
        return out

    async def httpx(self, urls: list[str], *, timeout: int, retries: int = 0, threads: int = 40,
                    max_bytes: int = 4_000_000) -> list[Response]:
        """GET every URL, following redirects."""
        tool = self.path("httpx")
        if not tool or not urls:
            return []
        out: list[Response] = []
        with tempfile.TemporaryDirectory(dir=self.work) as folder:
            files = self._files(folder, urls=urls)
            args = [
                str(tool), "-l", files["urls"], "-json", "-irrb", "-silent", "-duc", "-nc",
                "-nfs", "-fr", "-maxr", "8", "-timeout", str(timeout), "-retries", str(retries),
                "-t", str(min(threads, max(1, len(urls)))), "-rl", "60",
                "-rstr", str(max_bytes), "-rsts", str(max_bytes),
                "-r", self.egress.resolver, "-proxy", self.egress.url("httpx"),
                "-random-agent=false", "-H", f"User-Agent: {USER_AGENT}",
                "-H", "Accept-Language: fa,en;q=0.6",
            ]
            rounds = -(-len(urls) // max(1, min(threads, len(urls))))
            limit = (timeout + 5) * (retries + 1) * rounds * 2 + 30
            async for item in self._lines(args, limit):
                headers = _headers(item.get("header"))
                try:
                    body = base64.b64decode(item.get("body") or "")
                except ValueError:
                    body = b""
                response = Response(
                    url=item.get("input") or item.get("url", ""),
                    final_url=item.get("final_url") or item.get("url", ""),
                    status=int(item.get("status_code") or 0),
                    headers=headers,
                    body=body,
                    ms=duration_ms(item.get("time", "")),
                    ip=item.get("host_ip") or item.get("host") or "",
                    error=str(item.get("error") or ("failed" if item.get("failed") else "")),
                )
                if response.gateway_error:
                    response.error, response.status = response.gateway_error, 0
                out.append(response)
        return out

    async def dnsx(self, hosts: list[str]) -> dict[str, dict]:
        """Bulk A lookups: host -> {ips, code}. Hosts without an answer are absent."""
        tool = self.path("dnsx")
        if not tool or not hosts:
            return {}
        out: dict[str, dict] = {}
        with tempfile.TemporaryDirectory(dir=self.work) as folder:
            files = self._files(folder, hosts=hosts)
            args = [
                str(tool), "-l", files["hosts"], "-json", "-a", "-silent", "-duc", "-nc",
                "-retry", "2", "-t", "50", "-r", self.egress.resolver,
            ]
            async for item in self._lines(args, 60 + len(hosts) / 5):
                out[item.get("host", "")] = {
                    "ips": item.get("a") or [], "code": item.get("status_code", "")
                }
        return out

    async def katana(self, urls: list[str], *, timeout: int, per_host: int, max_bytes: int,
                     retries: int = 0) -> list[Response]:
        """Fetch exactly these URLs, politely.

        The scope file lists the batch itself, so katana cannot wander off: the
        crawl order, depth and limits stay in SQLite where they can be paused.
        Redirects are returned instead of followed because katana does not
        report the final address, which would break relative links.
        """
        tool = self.path("katana")
        if not tool or not urls:
            return []
        out: list[Response] = []
        with tempfile.TemporaryDirectory(dir=self.work) as folder:
            files = self._files(
                folder, urls=urls, scope=[f"^{re.escape(u)}$" for u in urls],
            )
            args = [
                str(tool), "-list", files["urls"], "-d", "1", "-cs", files["scope"], "-dr", "-duf",
                "-jsonl", "-or", "-silent", "-duc", "-nc", "-timeout", str(timeout), "-retry", str(retries),
                "-c", "10", "-p", "10", "-rl", "20", "-hrl", str(per_host),
                "-mrs", str(max_bytes), "-r", self.egress.resolver,
                "-proxy", self.egress.url("katana"),
                "-H", f"User-Agent: {USER_AGENT}", "-H", "Accept-Language: fa,en;q=0.6",
            ]
            async for item in self._lines(args, timeout * 3 * (retries + 1) + len(urls) * 2):
                request, answer = item.get("request") or {}, item.get("response") or {}
                headers = _headers(answer.get("headers"))
                response = Response(
                    url=request.get("endpoint", ""), final_url=request.get("endpoint", ""),
                    status=int(answer.get("status_code") or 0), headers=headers,
                    body=(answer.get("body") or "").encode("utf-8", "surrogatepass"),
                    error=str(item.get("error") or ""), via="katana",
                )
                if response.gateway_error:
                    response.error, response.status = response.gateway_error, 0
                out.append(response)
        return out
