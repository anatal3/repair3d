"""Last resort of the verification engine: a plain headless Chromium.

No stealth plugins and no challenge solving. If the first document is an
anti-bot or CAPTCHA page we stop there and report Unknown.
"""
import asyncio
import os
import time
from dataclasses import dataclass, field

from . import paths
from .classify import challenge_sign
from .extract import host_of, parse
from .tools import AGENT

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", str(paths.BROWSERS))

ARGS = ["--disable-background-networking", "--disable-component-update", "--disable-default-apps",
        "--disable-domain-reliability", "--disable-sync", "--no-pings", "--no-first-run", "--dns-prefetch-disable",
        "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
        "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]  # names are resolved by the gateway only
ASSETS = {"stylesheet", "script", "image", "font"}


@dataclass
class Rendered:
    url: str
    status: int = 0
    html: str = ""
    load_ms: int = 0
    error: str = ""
    partial: bool = False
    missing: set[str] = field(default_factory=set)


class Browser:
    def __init__(self, settings: dict, gateway):
        self.settings, self.gateway = settings, gateway
        self.play = self.chrome = None
        self.sandboxed: bool | None = None
        self.lock = asyncio.Lock()
        self.slots = asyncio.Semaphore(2)

    async def _ready(self):
        async with self.lock:
            if self.chrome and self.chrome.is_connected():
                return self.chrome
            from playwright.async_api import Error, async_playwright
            self.play = self.play or await async_playwright().start()
            for sandbox in (True, False):
                try:
                    self.chrome = await self.play.chromium.launch(
                        executable_path=paths.chromium(), chromium_sandbox=sandbox, args=ARGS,
                        proxy={"server": self.gateway.url("browser")})
                    self.sandboxed = sandbox
                    return self.chrome
                except Error:
                    if not sandbox:
                        raise
            return None

    async def open(self, url: str, settle: float = 6) -> Rendered:
        from playwright.async_api import Error, TimeoutError as Late
        result = Rendered(url)
        host, started = host_of(url), time.monotonic()
        async with self.slots:
            self.gateway.main_hosts.add(host)
            try:
                chrome = await self._ready()
                context = await chrome.new_context(ignore_https_errors=True, accept_downloads=False, locale="fa-IR",
                                                   user_agent=AGENT, service_workers="block")
            except Error as error:
                result.error = f"browser: {str(error)[:160]}"
                self.gateway.main_hosts.discard(host)
                return result
            try:
                page = await context.new_page()
                page.on("requestfailed", lambda r: result.missing.add(r.url) if r.resource_type in ASSETS else None)
                page.on("response", lambda r: result.missing.add(r.url) if r.status >= 400 and r.request.resource_type in ASSETS else None)
                await page.route("**/*", lambda route: route.abort() if route.request.resource_type == "media" else route.continue_())
                try:
                    reply = await page.goto(url, wait_until="domcontentloaded", timeout=self.settings["browser_timeout"] * 1000)
                    result.status = reply.status if reply else 0
                    # our gateway's own refusal is not an answer from the site
                    result.error = (await reply.header_value("x-roozaneh") or "") if reply else ""
                except Late:
                    result.partial = True       # whatever has arrived may still be readable
                except Error as error:
                    result.error = str(error).split("\n")[0][:160]
                result.load_ms = int((time.monotonic() - started) * 1000)
                async with asyncio.timeout(settle + 10):
                    result.html = await page.content()
                    if not result.error and not challenge_sign(result.html, parse(result.html, page.url)):
                        try:
                            await page.wait_for_load_state("networkidle", timeout=settle * 1000)
                        except Late:
                            pass
                        result.html = await page.content()
                result.url = page.url
                if page.url.startswith("chrome-error:"):
                    result.html, result.url = "", url
                    result.error = result.error or "chrome-error"
            except (Error, TimeoutError) as error:
                result.error = result.error or str(error).split("\n")[0][:160]
            finally:
                self.gateway.main_hosts.discard(host)
                await context.close()
        return result

    async def close(self) -> None:
        if self.chrome:
            await self.chrome.close()
        if self.play:
            await self.play.stop()
        self.chrome = self.play = None
