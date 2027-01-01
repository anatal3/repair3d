"""Headless Chromium (Playwright) for pages that plain HTTP cannot read.

Chromium gets the gateway as its proxy, so it never resolves a name itself; the
host-resolver rule turns any attempt to do so into an error. Downloads are
refused, service workers and background services are off.
"""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from .config import USER_AGENT

_ARGS = [
    "--disable-background-networking", "--disable-component-update", "--disable-sync",
    "--disable-domain-reliability", "--disable-default-apps", "--disable-extensions",
    "--disable-breakpad", "--no-first-run", "--no-pings", "--dns-prefetch-disable",
    "--metrics-recording-only", "--mute-audio",
    "--disable-features=DnsOverHttps,OptimizationHints,MediaRouter,Translate,"
    "AutofillServerCommunication,CertificateTransparencyComponentUpdater,InterestFeedV2",
    "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1",
]
_VISIBLE = {"stylesheet", "script", "image", "font"}


@dataclass
class Rendered:
    url: str
    final_url: str = ""
    status: int = 0
    headers: dict[str, str] = field(default_factory=dict)
    html: str = ""
    ms: int = 0
    broken: int = 0
    refused: int = 0
    error: str = ""


class Browser:
    def __init__(self, runtime: Path, egress):
        self.runtime = Path(runtime)
        self.egress = egress
        self.sandboxed: bool | None = None
        self.last_error = ""
        self._pw = None
        self._browser = None
        self._used = 0.0
        self._lock = asyncio.Lock()
        self._slots = asyncio.Semaphore(3)

    def executable(self) -> Path | None:
        root = self.runtime / "chromium"
        for name in ("chrome-headless-shell", "headless_shell", "chrome"):
            direct = root / name
            if direct.is_file():
                return direct
            for found in root.rglob(name):
                if found.is_file():
                    return found
        return None

    async def _ensure(self):
        async with self._lock:
            if self._browser and self._browser.is_connected():
                return self._browser
            executable = self.executable()
            if executable is None:
                raise RuntimeError("chromium is not installed")
            from playwright.async_api import async_playwright

            if self._pw is None:
                self._pw = await async_playwright().start()
            # Prefer Chromium's own sandbox. Ubuntu 24.04 may forbid it through
            # AppArmor; then fall back and say so in the report.
            environment = {"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}
            for sandbox in (True, False):
                for _ in range(2):
                    try:
                        self._browser = await self._pw.chromium.launch(
                            executable_path=str(executable), headless=True,
                            chromium_sandbox=sandbox, args=_ARGS, env=environment,
                            proxy={"server": self.egress.url("browser"), "bypass": "<-loopback>"},
                        )
                        self.sandboxed = sandbox
                        self.last_error = ""
                        return self._browser
                    except Exception as exc:  # noqa: BLE001 - playwright raises its own types
                        text = str(exc)
                        self.last_error = text.splitlines()[0][:300]
                        bundled = self.runtime / "lib"
                        if "shared libraries" not in text or not bundled.is_dir():
                            break
                        # The system lacks a library: use the copies in the bundle.
                        environment["LD_LIBRARY_PATH"] = str(bundled)
            raise RuntimeError(self.last_error)

    async def render(self, url: str, *, timeout_s: int, settle_ms: int = 4000,
                     wait_for: str | None = None) -> Rendered:
        out = Rendered(url=url)
        async with self._slots:
            try:
                browser = await self._ensure()
            except Exception as exc:  # noqa: BLE001
                out.error = f"browser: {exc}"
                return out
            context = await browser.new_context(
                ignore_https_errors=True, accept_downloads=False, service_workers="block",
                locale="fa-IR", user_agent=USER_AGENT, viewport={"width": 1280, "height": 900},
            )
            started = time.monotonic()
            try:
                page = await context.new_page()

                async def route(r):
                    host = urlsplit(r.request.url).hostname or ""
                    if self.egress.blocked_category(host):
                        if r.request.resource_type in ("stylesheet", "script"):
                            out.refused += 1
                        await r.abort()
                    elif r.request.resource_type == "media":
                        await r.abort()
                    else:
                        await r.continue_()

                def failed(request):
                    host = urlsplit(request.url).hostname or ""
                    if request.resource_type in _VISIBLE and not self.egress.blocked_category(host):
                        out.broken += 1

                def answered(response):
                    if response.status >= 400 and response.request.resource_type in _VISIBLE:
                        out.broken += 1

                await page.route("**/*", route)
                page.on("requestfailed", failed)
                page.on("response", answered)
                page.on("dialog", lambda d: asyncio.ensure_future(d.dismiss()))
                response = None
                try:
                    response = await page.goto(
                        url, wait_until="domcontentloaded", timeout=timeout_s * 1000
                    )
                except Exception as exc:  # noqa: BLE001
                    out.error = str(exc).splitlines()[0][:200]
                out.ms = round((time.monotonic() - started) * 1000)
                if response is not None or not page.url.startswith(("chrome-error:", "about:")):
                    try:
                        if wait_for:
                            await page.wait_for_selector(wait_for, timeout=settle_ms * 3)
                        await page.wait_for_load_state("networkidle", timeout=settle_ms)
                    except Exception:  # noqa: BLE001 - whatever has loaded is good enough
                        pass
                    out.html = await asyncio.wait_for(page.content(), 20)
                    out.final_url = page.url
                if response is not None:
                    out.status = response.status
                    out.headers = {k.lower(): v for k, v in response.headers.items()}
                    out.error = ""
                    refusal = out.headers.get("x-rozaneh-egress")
                    if refusal:
                        out.status, out.error, out.html = 0, refusal, ""
            except Exception as exc:  # noqa: BLE001
                out.error = out.error or str(exc).splitlines()[0][:200]
            finally:
                self._used = time.monotonic()
                try:
                    await asyncio.wait_for(context.close(), 10)
                except Exception:  # noqa: BLE001
                    pass
        return out

    async def close_if_idle(self, seconds: float = 120) -> None:
        if self._browser and time.monotonic() - self._used > seconds:
            await self.close()

    async def close(self) -> None:
        async with self._lock:
            browser, pw = self._browser, self._pw
            self._browser = self._pw = None
            for closing in (browser and browser.close(), pw and pw.stop()):
                if closing:
                    try:
                        await asyncio.wait_for(closing, 10)
                    except Exception:  # noqa: BLE001
                        pass
