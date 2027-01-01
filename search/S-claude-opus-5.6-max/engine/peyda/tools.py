"""Thin wrappers around the ProjectDiscovery command-line tools.

Each one is always started with: explicit resolvers (-r), the local gateway as
proxy, the update check disabled (-duc), and a private config directory.
dnsx speaks DNS only, so it has no proxy; its resolvers are the same list.
"""
from __future__ import annotations

import asyncio
import json
import os
from typing import AsyncIterator, Iterable

from . import config
from .classify import Attempt
from .extract import clean_url


def available() -> dict[str, bool]:
    return {name: config.tool(name) is not None for name in ("httpx", "dnsx", "katana")}


async def _run(name: str, args: list[str], lines: Iterable[str]) -> AsyncIterator[dict]:
    binary = config.tool(name)
    if binary is None:
        return
    settings = config.home() / "tool-config"
    settings.mkdir(parents=True, exist_ok=True)
    env = {"PATH": "/usr/bin:/bin", "HOME": str(settings), "XDG_CONFIG_HOME": str(settings), "LANG": "C.UTF-8"}
    process = await asyncio.create_subprocess_exec(
        binary, *args, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL, env=env, limit=1 << 26)
    assert process.stdin and process.stdout
    try:
        process.stdin.write(("\n".join(lines) + "\n").encode())
        await process.stdin.drain()
        process.stdin.close()
        async for line in process.stdout:
            try:
                yield json.loads(line)
            except ValueError:
                continue
    finally:
        if process.returncode is None:
            try:
                process.kill()
            except ProcessLookupError:
                pass
        await process.wait()


async def dnsx(hosts: list[str], resolvers: list[str]) -> dict[str, list[str]]:
    """Fast first look at many names. Silence here is never a verdict."""
    found: dict[str, list[str]] = {}
    args = ["-silent", "-json", "-a", "-resp", "-duc", "-nc", "-retry", "2", "-t", "60", "-r", ",".join(resolvers)]
    async for row in _run("dnsx", args, hosts):
        found[row.get("host", "")] = row.get("a") or []
    return found


async def httpx(urls: list[str], *, proxy: str, resolvers: list[str], timeout: int, retries: int,
                threads: int = 25, via: str = "httpx") -> AsyncIterator[Attempt]:
    """Open every address once; yields one Attempt per address, in completion order."""
    args = [
        "-silent", "-json", "-irr", "-probe", "-duc", "-nc", "-nfs", "-fr", "-maxr", "10",
        "-timeout", str(timeout), "-retries", str(retries), "-threads", str(threads),
        "-r", ",".join(resolvers), "-proxy", proxy, "-random-agent=false",
        "-H", f"User-Agent: {config.USER_AGENT}", "-H", "Accept-Language: fa-IR,fa;q=0.9,en;q=0.7",
        "-H", "Accept: text/html,application/xhtml+xml,*/*;q=0.8",
        "-rstr", "4000000", "-rsts", "2000000",
    ]
    async for row in _run("httpx", args, urls):
        headers = {str(k).lower().replace("_", "-"): (v if isinstance(v, str) else ", ".join(map(str, v or [])))
                   for k, v in (row.get("header") or {}).items()}
        refused = headers.get("x-peyda-refused", "")
        attempt = Attempt(
            url=row.get("input") or row.get("url", ""), via=via,
            final_url=row.get("final_url") or row.get("url", ""),
            status=0 if refused else int(row.get("status_code") or 0), headers=headers,
            html="" if refused else row.get("body") or "",
            error=refused or row.get("error") or "", load_ms=_milliseconds(row.get("time")))
        yield attempt


def _milliseconds(value: str | None) -> int:
    """Go duration ("1.2s", "340.5ms", "1m2s") to milliseconds."""
    if not value:
        return 0
    total, number = 0.0, ""
    units = {"h": 3_600_000, "m": 60_000, "s": 1000, "ms": 1, "µs": 0.001, "us": 0.001, "ns": 0.000001}
    i = 0
    while i < len(value):
        if value[i].isdigit() or value[i] == ".":
            number += value[i]
            i += 1
            continue
        unit = value[i:i + 2] if value[i:i + 2] in units else value[i]
        total += float(number or 0) * units.get(unit, 0)
        number = ""
        i += len(unit)
    return round(total)


async def katana(url: str, *, proxy: str, resolvers: list[str], seconds: int = 90) -> list[str]:
    """Addresses found inside a page's own script files (for JavaScript-only pages)."""
    found: dict[str, None] = {}
    args = [
        "-silent", "-jsonl", "-ob", "-duc", "-nc", "-jc", "-d", "2", "-ct", f"{seconds}s", "-timeout", "40",
        "-retry", "1", "-c", "2", "-p", "1", "-rl", "4", "-fs", "fqdn", "-do", "-r", ",".join(resolvers),
        "-proxy", proxy, "-H", f"User-Agent: {config.USER_AGENT}",
    ]
    async for row in _run("katana", args, [url]):
        target = clean_url((row.get("request") or {}).get("endpoint", ""))
        if target:
            found.setdefault(target)
    return list(found)


def disable_proxies() -> None:
    """A proxy variable in the user's shell must not redirect any traffic."""
    for name in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"):
        os.environ.pop(name, None)
