"""Last check before giving up on a site: open it in a real (headless) browser.

Chromium never resolves a name itself: ``--host-resolver-rules`` maps the hosts
that dnsx resolved through domestic DNS and sends every other name to NOTFOUND.
No stealth plugin is used and challenges are not solved, only recognised.
"""

from __future__ import annotations

import asyncio
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from .classify import Answer
from .tools import USER_AGENT
from .urls import is_foreign_service, split_host

try:
    from playwright.async_api import Error as PlaywrightError
    from playwright.async_api import async_playwright
except ImportError:  # the app still works without it
    async_playwright = None  # type: ignore[assignment]
    PlaywrightError = Exception  # type: ignore[assignment,misc]

FLAGS = [
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-domain-reliability",
    "--disable-sync",
    "--disable-default-apps",
    "--disable-client-side-phishing-detection",
    "--disable-features=DnsOverHttps,OptimizationHints,MediaRouter,Translate,AutofillServerCommunication",
    "--no-pings",
    "--no-first-run",
    "--disable-quic",
    "--mute-audio",
]


@dataclass
class Rendered:
    answer: Answer
    failed: list[str] = field(default_factory=list)
    foreign: int = 0
    complete: bool = True
    unresolved: set[str] = field(default_factory=set)


def find_chromium(folder: Path) -> str:
    patterns = ("**/chrome-headless-shell", "**/headless_shell", "**/chrome-linux*/chrome")
    for pattern in patterns:
        for path in sorted(folder.glob(pattern)) if folder.exists() else []:
            if os.access(path, os.X_OK) and path.is_file():
                return str(path)
    for path in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"):
        if os.access(path, os.X_OK):
            return path
    return ""


class Browser:
    def __init__(self, folder: Path) -> None:
        self.binary = find_chromium(folder) if async_playwright else ""
        self._slots = asyncio.Semaphore(2)
        # None: not tried yet. False: this system refuses Chromium's own sandbox.
        self.sandboxed: bool | None = None

    @property
    def available(self) -> bool:
        return bool(self.binary)

    async def open(self, url: str, addresses: dict[str, str], timeout: int, patient: bool = False) -> Rendered:
        """addresses: host -> IP, all resolved through domestic DNS.

        ``patient`` waits a few seconds more, for lists that scripts fill in later.
        """
        async with self._slots:
            try:
                return await asyncio.wait_for(self._open(url, addresses, timeout, patient), timeout + 25)
            except (asyncio.TimeoutError, PlaywrightError) as error:
                note = "زمان انتظار تمام شد" if isinstance(error, asyncio.TimeoutError) else "مرورگر اجرا نشد"
                return Rendered(Answer(url=url, tool="browser", error=note))

    async def _open(self, url: str, addresses: dict[str, str], timeout: int, patient: bool) -> Rendered:
        rules = [f"MAP {host} {ip}" for host, ip in addresses.items() if ip and host != ip]
        rules += ["MAP * ~NOTFOUND", *(f"EXCLUDE {ip}" for ip in set(addresses.values()) if ip)]
        result = Rendered(Answer(url=url, tool="browser"))
        allowed = {*addresses.keys(), *addresses.values()}
        start = time.monotonic()
        async with async_playwright() as playwright:

            async def launch(sandbox: bool):  # type: ignore[no-untyped-def]
                return await playwright.chromium.launch(
                    executable_path=self.binary,
                    headless=True,
                    chromium_sandbox=sandbox,
                    args=[*FLAGS, f"--host-resolver-rules={', '.join(rules)}"],
                    env={"HOME": os.environ.get("HOME", "/tmp"), "PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"},
                )

            if self.sandboxed is False:
                browser = await launch(False)
            else:
                try:
                    browser = await launch(True)
                    self.sandboxed = True
                except PlaywrightError:
                    browser = await launch(False)
                    self.sandboxed = False
            try:
                context = await browser.new_context(
                    user_agent=USER_AGENT, locale="fa-IR", ignore_https_errors=True,
                    accept_downloads=False, service_workers="block",
                )

                async def guard(route, request) -> None:  # type: ignore[no-untyped-def]
                    host = split_host(urlsplit(request.url).netloc)[0]
                    if request.url.startswith(("data:", "blob:")) or host in allowed:
                        await route.continue_()
                    elif is_foreign_service(host):
                        result.foreign += 1
                        await route.abort()
                    else:
                        result.unresolved.add(host)
                        await route.abort()

                await context.route("**/*", guard)
                page = await context.new_page()

                def failed(request) -> None:  # type: ignore[no-untyped-def]
                    host = split_host(urlsplit(request.url).netloc)[0]
                    if request.resource_type in ("stylesheet", "script", "image", "font") and host in allowed:
                        result.failed.append(request.url)

                def responded(response) -> None:  # type: ignore[no-untyped-def]
                    kind = response.request.resource_type
                    if response.status >= 400 and kind in ("stylesheet", "script", "image", "font"):
                        result.failed.append(response.url)

                page.on("requestfailed", failed)
                page.on("response", responded)

                status = 0
                try:
                    response = await page.goto(url, wait_until="commit", timeout=timeout * 1000)
                    status = response.status if response else 0
                    result.answer.headers = dict(response.headers) if response else {}
                except PlaywrightError as error:
                    result.answer.error = str(error).split("\n")[0][:160]
                # Even an unfinished page counts if its own text is there.
                text = ""
                ready = ""
                deadline = start + timeout
                settled = 0
                while time.monotonic() < deadline and (status or not result.answer.error):
                    try:
                        # A page can block its own scripts forever, so never wait without a limit.
                        text, ready = await asyncio.wait_for(
                            page.evaluate("[document.body ? document.body.innerText : '', document.readyState]"), 6
                        )
                    except (PlaywrightError, asyncio.TimeoutError):
                        break
                    settled = settled + 1 if ready == "complete" else 0
                    enough = settled >= 5 if patient else ready != "loading"
                    if (len(text) >= 40 and enough) or settled >= 12:
                        break
                    await asyncio.sleep(0.7)
                try:
                    result.answer.body = await asyncio.wait_for(page.content(), 10)
                    result.answer.final_url = page.url if page.url.startswith("http") else url
                except (PlaywrightError, asyncio.TimeoutError):
                    pass
                result.complete = ready == "complete" or (ready == "interactive" and not result.failed)
                if status or text.strip():
                    result.answer.status = status or 200
                    result.answer.error = ""
                result.answer.ip = addresses.get(split_host(urlsplit(result.answer.final_url or url).netloc)[0], "")
                result.answer.ms = int((time.monotonic() - start) * 1000)
            finally:
                await browser.close()
        return result
