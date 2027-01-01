"""Wrappers around the ProjectDiscovery binaries (dnsx, httpx, katana; MIT).

Every call names its resolvers (-r), its proxy (our gateway) and switches the
update check off (-duc). katana's CAPTCHA solver, login and form filling
options are never passed.
"""
import asyncio
import json
import os
import re
from collections.abc import AsyncIterator

from . import paths

AGENT = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
         "Chrome/140.0.0.0 Safari/537.36 Roozaneh/1.0")
HEADERS = [f"User-Agent: {AGENT}", "Accept-Language: fa-IR,fa;q=0.9,en;q=0.6"]


def tool_env() -> dict:
    home = paths.CACHE / "tools"
    home.mkdir(parents=True, exist_ok=True)
    return {"PATH": os.environ.get("PATH", ""), "HOME": str(home), "XDG_CONFIG_HOME": str(home / ".config"), "NO_COLOR": "1"}


async def run(command: list[str], lines: list[str], deadline: float) -> AsyncIterator[dict]:
    process = await asyncio.create_subprocess_exec(
        *command, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL, env=tool_env(), limit=1 << 27)
    try:
        async with asyncio.timeout(deadline):
            process.stdin.write(("\n".join(lines) + "\n").encode())
            await process.stdin.drain()
            process.stdin.close()
            while line := await process.stdout.readline():
                try:
                    yield json.loads(line)
                except ValueError:
                    continue
            await process.wait()
    except (TimeoutError, BrokenPipeError, ConnectionResetError):
        pass
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()


async def dnsx(hosts: list[str], server: str) -> dict[str, list[str]]:
    """host -> addresses, according to one resolver. Used to skim large batches."""
    command = [str(paths.BIN / "dnsx"), "-silent", "-duc", "-json", "-a", "-r", server, "-retry", "3", "-t", "80", "-rl", "300"]
    found: dict[str, list[str]] = {}
    async for row in run(command, hosts, 40 + len(hosts) / 5):
        found[row.get("host", "")] = row.get("a") or []
    return found


async def httpx(urls: list[str], proxy: str, resolvers: list[str], timeout: int, retries: int,
                read: int = 3_000_000, threads: int = 40) -> AsyncIterator[dict]:
    command = [str(paths.BIN / "httpx"), "-silent", "-duc", "-json", "-irr", "-probe", "-nfs", "-fr", "-maxr", "8",
               "-timeout", str(timeout), "-retries", str(retries), "-t", str(threads), "-rl", str(threads * 2),
               "-proxy", proxy, "-r", ",".join(resolvers), "-random-agent=false", "-rstr", str(read), "-rsts", str(read)]
    for header in HEADERS:
        command += ["-H", header]
    rounds = 1 + len(urls) // threads
    async for row in run(command, urls, 30 + rounds * (timeout + 5) * (retries + 1) * 2):
        yield row


def httpx_failure(row: dict) -> str:
    """'' when the server answered, otherwise a cause code."""
    header = row.get("header") or {}
    if header.get("x_roozaneh"):
        return header["x_roozaneh"]
    text = row.get("error") or ""
    found = re.search(r"roozaneh-([a-z-]+)", text)
    if found:
        return found.group(1)
    if not row.get("failed"):
        return ""
    if "refused" in text:
        return "refused"
    if re.search(r"EOF|reset|tls|handshake", text, re.I):
        return "tls-cut"
    return "timeout"


async def katana(url: str, proxy: str, resolvers: list[str], depth: int = 2, pages: int = 25, seconds: int = 90) -> list[tuple[str, str]]:
    """(link, page it was seen on) pairs, including those only JavaScript produces."""
    browser = paths.chromium()
    if not browser:
        return []
    command = [str(paths.BIN / "katana"), "-u", url, "-silent", "-duc", "-j", "-or", "-ob", "-headless", "-nos", "-sc",
               "-scp", browser, "-jc", "-d", str(depth), "-mdp", str(pages), "-ct", f"{seconds}s", "-timeout", "45",
               "-rl", "4", "-c", "2", "-p", "1", "-fs", "fqdn", "-do", "-proxy", proxy, "-r", ",".join(resolvers),
               "-ho", "--dns-prefetch-disable,--disable-background-networking,--disable-component-update"]
    seen: dict[str, str] = {}
    async for row in run(command, [], seconds + 60):
        request = row.get("request") or {}
        if request.get("endpoint") and request.get("method", "GET") == "GET":
            seen.setdefault(request["endpoint"], request.get("source", ""))
    return list(seen.items())
