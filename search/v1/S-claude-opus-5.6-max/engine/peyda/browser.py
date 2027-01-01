"""Chromium through Playwright: the last attempt before a site is called unreachable.

A plain headless browser, nothing more. No stealth plug-in, no CAPTCHA solving,
no clicking, no form filling, no downloads. If a page still shows a challenge
after loading, the verdict is Unknown.
"""
from __future__ import annotations

import asyncio
import os
import subprocess
import time
from functools import lru_cache
from urllib.parse import urlsplit

from . import config
from .classify import Attempt
from .egress import Egress
from .extract import host_of

LAUNCH_ARGS = [
    "--disable-background-networking", "--disable-component-update", "--disable-domain-reliability",
    "--disable-sync", "--disable-default-apps", "--disable-extensions", "--disable-quic", "--no-pings",
    "--no-first-run", "--metrics-recording-only", "--disable-client-side-phishing-detection",
    "--proxy-bypass-list=<-loopback>",
    "--disable-features=DnsOverHttps,AsyncDns,OptimizationHints,Translate,MediaRouter,"
    "AutofillServerCommunication,CertificateTransparencyComponentUpdater,InterestFeedContentSuggestions",
]


def launch_env() -> dict[str, str]:
    """The bundle carries Chromium's system libraries, so nothing has to be installed with apt."""
    env = {k: v for k, v in os.environ.items() if not k.lower().endswith("_proxy")}
    libraries = config.runtime() / "lib"
    if libraries.exists():
        env["LD_LIBRARY_PATH"] = str(libraries)
    return env


@lru_cache(maxsize=1)
def sandbox_allowed() -> bool:
    """Chromium's own sandbox needs user namespaces. Ubuntu 24.04 and later deny them to
    programs outside the package manager; there the browser still works, without it."""
    try:
        return subprocess.run(["unshare", "--user", "--map-root-user", "true"],
                              capture_output=True, timeout=5).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


_READY = "() => document.body && (document.body.innerText || '').trim().length"


class Browser:
    def __init__(self, egress: Egress, pages: int = 3):
        self.egress = egress
        self._limit = asyncio.Semaphore(pages)
        self._lock = asyncio.Lock()
        self._playwright = None
        self._browser = None
        self.problem = ""

    async def _get(self):
        async with self._lock:
            if self._browser is not None and self._browser.is_connected():
                return self._browser
            os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", str(config.runtime() / "browsers"))
            try:
                from playwright.async_api import async_playwright

                if self._playwright is None:
                    self._playwright = await async_playwright().start()
                options = {"headless": True, "args": LAUNCH_ARGS, "env": launch_env(),
                           "proxy": {"server": self.egress.url("browser")}}
                try:
                    self._browser = await self._playwright.chromium.launch(chromium_sandbox=sandbox_allowed(), **options)
                except Exception:
                    self._browser = await self._playwright.chromium.launch(**options)
                self.problem = ""
            except Exception as error:
                self._browser = None
                self.problem = str(error).splitlines()[0][:200]
            return self._browser

    async def close(self) -> None:
        if self._browser is not None:
            await self._browser.close()
            self._browser = None
        if self._playwright is not None:
            await self._playwright.stop()
            self._playwright = None

    async def open(self, url: str, timeout: float) -> Attempt | None:
        """None means the browser itself is unavailable, which is not evidence."""
        async with self._limit:
            browser = await self._get()
            if browser is None:
                return None
            return await self._visit(browser, url, timeout)

    async def _visit(self, browser, url: str, timeout: float) -> Attempt:
        attempt = Attempt(url=url, via="browser")
        started = time.monotonic()
        own = host_of(url)
        failed: set[str] = set()
        self.egress.targets.add(urlsplit(url).hostname or "")
        context = await browser.new_context(
            ignore_https_errors=True, accept_downloads=False, locale="fa-IR", service_workers="block",
            user_agent=config.USER_AGENT)
        try:
            page = await context.new_page()

            async def route(route_, request) -> None:
                if request.is_navigation_request() and request.frame == page.main_frame:
                    self.egress.targets.add(urlsplit(request.url).hostname or "")
                if request.resource_type == "media":
                    await route_.abort()
                else:
                    await route_.continue_()

            def lost(request) -> None:
                if request.resource_type in ("stylesheet", "script", "image", "font") and own in request.url:
                    failed.add(request.url)

            await page.route("**/*", route)
            page.on("requestfailed", lost)
            page.on("response", lambda r: lost(r.request) if r.status >= 400 else None)
            page.on("dialog", lambda d: asyncio.ensure_future(d.dismiss()))
            try:
                response = await page.goto(url, timeout=timeout * 1000, wait_until="commit")
                if response is not None:
                    attempt.status = response.status
                    attempt.headers = {k.lower(): v for k, v in (await response.all_headers()).items()}
                left = max(3.0, timeout - (time.monotonic() - started))
                try:
                    await page.wait_for_load_state("domcontentloaded", timeout=min(left, 60) * 1000)
                    await page.wait_for_load_state("load", timeout=min(left, 15) * 1000)
                except Exception:
                    attempt.partial = True
                attempt.load_ms = round((time.monotonic() - started) * 1000)
                try:  # pages drawn by scripts need a moment after "load"
                    await page.wait_for_function(f"() => ({_READY})() > 40", timeout=8000)
                    await page.wait_for_timeout(600)
                except Exception:
                    pass
            except Exception as error:
                attempt.error = str(error).splitlines()[0][:200]
                attempt.load_ms = round((time.monotonic() - started) * 1000)
            refused = attempt.headers.get("x-peyda-refused")
            if refused:
                attempt.status, attempt.error = 0, refused
                return attempt
            try:
                if not page.url.startswith(("about:", "chrome-error:")):
                    attempt.final_url = page.url
                    attempt.html = await asyncio.wait_for(page.content(), 20)
            except Exception:
                pass
            if attempt.html and attempt.error:
                attempt.partial = True
            attempt.failed_assets = len(failed)
            attempt.ip = self.egress.last_ip.get(urlsplit(attempt.final_url or url).hostname or "", "")
            return attempt
        finally:
            await context.close()
