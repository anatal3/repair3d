"""Wrappers around dnsx, httpx and katana (ProjectDiscovery, MIT).

All three have 1.1.1.1 and 8.8.8.8 compiled in as defaults and check for
updates on start. Every command built here therefore always carries ``-r`` with
domestic resolvers and ``-duc``. If no resolver is usable nothing is started.
"""

from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import signal
import tempfile
from pathlib import Path
from typing import Any, Awaitable, Callable
from urllib.parse import urlsplit

from .classify import Answer
from .netstate import NetState
from .urls import split_host

# A normal browser string plus our own name: honest, and accepted by servers.
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Rozaneh/1.0"
)
MAX_BODY = 3_000_000
_DURATION = re.compile(r"([\d.]+)(h|ms|µs|us|ns|m|s)")
_UNIT = {"h": 3_600_000, "m": 60_000, "s": 1000, "ms": 1, "µs": 0.001, "us": 0.001, "ns": 1e-6}


def milliseconds(text: str) -> int | None:
    parts = _DURATION.findall(text or "")
    return int(sum(float(value) * _UNIT[unit] for value, unit in parts)) if parts else None


def failure(text: str) -> str:
    """Short Persian reason for a Go network error."""
    lowered = text.lower()
    for needle, reason in (
        ("no address found", "نام دامنه پیدا نشد"),
        ("no such host", "نام دامنه پیدا نشد"),
        ("refused", "اتصال رد شد"),
        ("reset", "اتصال وسط کار قطع شد"),
        ("deadline", "زمان انتظار تمام شد"),
        ("timeout", "زمان انتظار تمام شد"),
        ("tls", "برقراری ارتباط امن شکست خورد"),
        ("unreachable", "مسیر شبکه در دسترس نیست"),
        ("eof", "سرور اتصال را بی‌پاسخ بست"),
    ):
        if needle in lowered:
            return reason
    return "پاسخی نیامد"


class ToolMissing(RuntimeError):
    pass


class Tools:
    def __init__(
        self,
        folder: Path,
        home: Path,
        net: NetState,
        resolvers: Callable[[], list[str]],
        log: Callable[[list[tuple[str, str, str, str, str, bool]]], None],
    ) -> None:
        self.folder = folder
        self.home = home
        self.net = net
        self.resolvers = resolvers
        self.log = log
        home.mkdir(parents=True, exist_ok=True)
        # Each tool is a process of about 100 MB: never more than this many at once.
        self._slots = asyncio.Semaphore(6)

    def path(self, name: str) -> Path:
        return self.folder / name

    def available(self) -> dict[str, bool]:
        return {name: os.access(self.path(name), os.X_OK) for name in ("httpx", "dnsx", "katana")}

    async def _run(
        self, name: str, args: list[str], lines: list[str], limit: float, on_line: Callable[[str], Awaitable[None] | None]
    ) -> None:
        if not os.access(self.path(name), os.X_OK):
            raise ToolMissing(name)
        async with self._slots:
            self.net.require()
            await self._spawn(name, args, lines, limit, on_line)

    async def _spawn(
        self, name: str, args: list[str], lines: list[str], limit: float, on_line: Callable[[str], Awaitable[None] | None]
    ) -> None:
        # Clean environment: no proxy variables, no user config of these tools.
        environment = {"HOME": str(self.home), "PATH": "/usr/bin:/bin", "LANG": "C.UTF-8", "NO_COLOR": "1",
                       "GOMEMLIMIT": "400MiB"}
        process = await asyncio.create_subprocess_exec(
            str(self.path(name)),
            *args,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            env=environment,
            cwd=str(self.home),
            start_new_session=True,
            limit=64 * 1024 * 1024,
        )

        async def pump() -> None:
            assert process.stdin and process.stdout
            process.stdin.write(("\n".join(lines) + "\n").encode())
            await process.stdin.drain()
            process.stdin.close()
            async for raw in process.stdout:
                outcome = on_line(raw.decode("utf8", "replace"))
                if outcome is not None:
                    await outcome
            await process.wait()

        try:
            await asyncio.wait_for(pump(), limit)
        except (asyncio.TimeoutError, BrokenPipeError, ConnectionResetError):
            pass
        finally:
            if process.returncode is None:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                await process.wait()

    def _servers(self) -> list[str]:
        servers = self.resolvers()
        if not servers:
            raise ToolMissing("resolver")
        return servers

    def _log_dns(self, tool: str, servers: list[str], ok: bool = True) -> None:
        self.log([(tool, "پرسش DNS", item, item.split(":")[0], self.net.zones.of(item), ok) for item in servers])

    async def dns(self, hosts: list[str], resolver: str) -> dict[str, list[str]]:
        """A records from one resolver; hosts without an answer are absent."""
        found: dict[str, list[str]] = {}

        def line(text: str) -> None:
            try:
                row = json.loads(text)
            except ValueError:
                return
            if row.get("a"):
                found[row.get("host", "")] = row["a"]

        await self._run(
            "dnsx",
            ["-silent", "-nc", "-duc", "-json", "-a", "-r", resolver, "-retry", "2", "-t", "40"],
            hosts,
            20 + len(hosts) / 4,
            line,
        )
        self._log_dns("dnsx", [resolver], bool(found))
        return found

    async def fetch(
        self,
        urls: list[str],
        *,
        timeout: int,
        retries: int,
        purpose: str,
        threads: int = 30,
        rate: int = 60,
        body: bool = True,
        servers: list[str] | None = None,
        max_body: int = MAX_BODY,
    ) -> dict[str, Answer]:
        """One GET per URL with httpx. Every URL gets an Answer, failed or not."""
        urls = list(dict.fromkeys(urls))
        answers: dict[str, Answer] = {}
        if not urls:
            return answers
        servers = servers or self._servers()

        def line(text: str) -> None:
            try:
                row: dict[str, Any] = json.loads(text)
            except ValueError:
                return
            url = row.get("input") or row.get("url") or ""
            if row.get("failed") and not row.get("status_code"):
                answers[url] = Answer(url=url, error=failure(row.get("error", "")))
                return
            chain = [hop.get("request-url") or hop.get("request_url") or "" for hop in row.get("chain") or []]
            location = row.get("location") or (row.get("header") or {}).get("location") or ""
            content = base64.b64decode(row["body"]).decode("utf8", "replace") if row.get("body") else ""
            answers[url] = Answer(
                url=url,
                final_url=row.get("final_url") or url,
                status=int(row.get("status_code") or 0),
                headers={str(key).lower(): str(value) for key, value in (row.get("header") or {}).items()},
                body=content,
                ip=row.get("host_ip") or "",
                ms=milliseconds(row.get("time", "")),
                chain=[*chain, location],
            )

        await self._run(
            "httpx",
            [
                "-silent", "-nc", "-duc", "-json", *(["-irrb"] if body else ["-ob"]), "-probe", "-nfs", "-fr",
                "-maxr", "8", "-include-chain", "-timeout", str(timeout), "-retries", str(retries),
                "-t", str(threads), "-rl", str(rate), "-rstr", str(max_body), "-rsts", str(max_body),
                "-random-agent=false", "-H", f"User-Agent: {USER_AGENT}", "-H", "Accept-Language: fa,en;q=0.7",
                "-r", ",".join(servers),
            ],
            urls,
            (timeout + 3) * (retries + 1) * (1 + len(urls) // max(1, threads)) + 20,
            line,
        )
        rows = []
        for url in urls:
            answer = answers.setdefault(url, Answer(url=url, error="زمان انتظار تمام شد"))
            host = split_host(urlsplit(url).netloc)[0]
            rows.append(("httpx", purpose, host, answer.ip, self.net.zones.of(answer.ip), bool(answer.status)))
        self.log(rows)
        self._log_dns("httpx", servers)
        return answers

    async def crawl(
        self,
        urls: list[str],
        *,
        rate: int,
        timeout: int,
        address: str,
        on_answer: Callable[[Answer], Awaitable[None]],
        on_link: Callable[[str, str], None],
    ) -> None:
        """Fetch exactly these URLs with katana and report links it discovers.

        Depth 1 plus a scope that contains only the given URLs makes katana read
        the batch and list everything else as "out of scope" without opening it,
        so the persistent queue stays in charge of depth, limits and resume.
        """
        servers = self._servers()
        wanted = {url: url for url in urls}
        zone = self.net.zones.of(address)  # katana does not report it; known from the last check
        rows = []
        with tempfile.NamedTemporaryFile("w", suffix=".txt", dir=self.home, delete=True) as scope:
            for url in urls:
                scope.write("^" + re.escape(url).replace(",", r"\x2c").replace("\\/", "/") + "$\n")
            scope.flush()

            async def line(text: str) -> None:
                try:
                    row = json.loads(text)
                except ValueError:
                    return
                request = row.get("request") or {}
                url = request.get("endpoint") or ""
                response = row.get("response") or {}
                if response.get("status_code"):
                    if url not in wanted:
                        return
                    wanted.pop(url)
                    headers = {key.lower(): str(value) for key, value in (response.get("headers") or {}).items()}
                    rows.append(("katana", "خزش صفحه", split_host(urlsplit(url).netloc)[0], address, zone, True))
                    await on_answer(
                        Answer(
                            url=url, final_url=url, status=int(response["status_code"]), headers=headers,
                            body=response.get("body") or "", tool="katana",
                        )
                    )
                elif request.get("source"):
                    if request.get("attribute") == "location":
                        on_link(request["source"], "redirect:" + url)
                    elif url:
                        on_link(request["source"], url)

            await self._run(
                "katana",
                [
                    "-silent", "-nc", "-duc", "-jsonl", "-or", "-d", "1", "-cs", scope.name, "-do",
                    "-timeout", str(timeout), "-retry", "1", "-c", str(max(1, min(4, rate))), "-p", "2",
                    "-rl", str(max(1, rate)), "-mrs", str(MAX_BODY), "-H", f"User-Agent: {USER_AGENT}",
                    "-r", ",".join(servers),
                ],
                urls,
                (timeout + 4) * 2 + len(urls) / max(1, rate) + timeout * len(urls) / 4,
                line,
            )
        for url in list(wanted):
            rows.append(("katana", "خزش صفحه", split_host(urlsplit(url).netloc)[0], address, zone, False))
            await on_answer(Answer(url=url, error="پاسخی نیامد", tool="katana"))
        self.log(rows)
        self._log_dns("katana", servers)
