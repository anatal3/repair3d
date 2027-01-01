"""Decides, continuously, whether recording is allowed.

    shutdown       domestic DNS answers, international hosts do not -> work
    international  international hosts are reachable -> warn, record nothing
    offline        nothing answers (cable, Wi-Fi, modem) -> pause; any verdict
                   made now would be a false "dead"

A plain TCP connect proves nothing: middleboxes answer for any address
(iran-internet-monitor dials 192.0.2.1 to notice this; that check is reused here
as a diagnostic). Proof is a TLS handshake whose certificate is valid for the
expected foreign name. No request is sent afterwards.
"""
import asyncio
import json
import os
import ssl
import time

import certifi

from . import paths
from .resolver import Resolver

NO_CHECK_TIME = 0x200000  # X509_V_FLAG_NO_CHECK_TIME: a wrong laptop clock must not matter


def now_ms() -> int:
    return int(time.time() * 1000)


class Guard:
    def __init__(self, settings: dict, resolver: Resolver, log):
        self.settings, self.resolver, self.log = settings, resolver, log
        self.state = "starting"
        self.confirmed_at = 0       # start of the last probe that proved a shutdown
        self.checked_at = 0
        self.anchors: list[dict] = []
        self.intercepted: bool | None = None
        self.extra: dict = {}
        self.busy = False
        self.changed = asyncio.Event()

    @property
    def open(self) -> bool:
        """Recording allowed: proven shutdown, and the proof is fresh."""
        return self.state == "shutdown" and now_ms() - self.confirmed_at < 90_000

    def _tls(self) -> ssl.SSLContext:
        context = ssl.create_default_context(cafile=self.settings["anchor_ca"] or certifi.where())
        context.verify_flags = ssl.VerifyFlags(int(context.verify_flags) | NO_CHECK_TIME)
        return context

    async def _anchor(self, anchor: dict, context: ssl.SSLContext) -> dict:
        started, port = time.monotonic(), anchor.get("port", 443)
        try:
            _, writer = await asyncio.wait_for(
                asyncio.open_connection(anchor["ip"], port, ssl=context, server_hostname=anchor["host"]),
                self.settings["anchor_timeout"])
            writer.transport.abort()
            ok, note = True, "گواهی معتبر"
        except ssl.SSLCertVerificationError:
            ok, note = False, "پاسخ جعلی (گواهی نامعتبر)"
        except (OSError, asyncio.TimeoutError, ssl.SSLError) as error:
            ok, note = False, "بی‌پاسخ" if isinstance(error, TimeoutError) else type(error).__name__
        elapsed = int((time.monotonic() - started) * 1000)
        self.log("guard", anchor["host"], port, anchor["ip"], "ok" if ok else "fail", elapsed)
        return {"host": anchor["host"], "ip": anchor["ip"], "ok": ok, "note": note, "ms": elapsed}

    async def _intercepts(self) -> bool:
        try:
            _, writer = await asyncio.wait_for(asyncio.open_connection("192.0.2.1", 443), 3)
            writer.transport.abort()
            return True
        except (OSError, asyncio.TimeoutError):
            return False

    async def probe(self) -> str:
        started = now_ms()
        context = self._tls()
        self.anchors, answering = await asyncio.gather(
            asyncio.gather(*(self._anchor(a, context) for a in self.settings["anchors"])),
            self.resolver.health(self.settings["domestic_names"]))
        reached = sum(a["ok"] for a in self.anchors)
        if reached >= self.settings["anchors_needed"]:
            state = "international"
        elif not answering:
            state = "offline"
        else:
            state = "shutdown"
            self.confirmed_at = max(self.confirmed_at, started)
        self.checked_at = now_ms()
        if state != self.state:
            self.state = state
            self.changed.set()
            self.changed.clear()
        self.publish()
        return state

    async def confirm(self, since: int) -> bool:
        """True once a probe STARTED after `since` still proves a shutdown."""
        while self.confirmed_at < since:
            if await self.probe() != "shutdown":
                return False
        return self.state == "shutdown"

    async def run(self) -> None:
        while True:
            began = time.monotonic()
            if self.intercepted is None:
                self.intercepted = await self._intercepts()
            try:
                await self.probe()
            except Exception as error:  # noqa: BLE001 - never leave a stale "open"
                self.state = "offline"
                self.extra["guard_error"] = repr(error)
                self.publish()
            pause = self.settings["guard_interval_busy" if self.busy else "guard_interval"]
            await asyncio.sleep(max(0.2, pause - (time.monotonic() - began)))

    def publish(self) -> None:
        """run/state.json: what the UI and the crawler process read."""
        accepted, rejected = self.resolver.servers, self.resolver.rejected
        state = {
            "state": self.state, "confirmed_at": self.confirmed_at, "checked_at": self.checked_at,
            "heartbeat": now_ms(), "pid": os.getpid(), "intercepted": self.intercepted,
            "anchors": self.anchors, "anchors_needed": self.settings["anchors_needed"],
            "resolvers": [{**s, "alive": s["server"] in self.resolver.alive} for s in accepted],
            "rejected_resolvers": rejected, **self.extra,
        }
        temp = paths.STATE.with_suffix(".tmp")
        temp.write_text(json.dumps(state, ensure_ascii=False))
        os.replace(temp, paths.STATE)


def read_state() -> dict:
    """For other processes. Anything unreadable or stale counts as closed."""
    try:
        state = json.loads(paths.STATE.read_text())
    except (OSError, ValueError):
        return {"state": "starting", "confirmed_at": 0}
    if now_ms() - state.get("heartbeat", 0) > 90_000:
        state["state"] = "starting"
    return state
