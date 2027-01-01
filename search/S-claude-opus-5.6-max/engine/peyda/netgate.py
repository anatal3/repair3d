"""Decides whether the program may run at all.

    international  two or more foreign hosts completed a certified TLS handshake
    shutdown       they did not, and the domestic network answers -> work allowed
    offline        nothing answers, not even domestic sites -> a verdict now would
                   call every site dead, so nothing is checked or recorded
    checking       no fresh result yet; treated like "not allowed"

The certificate check matters: middleboxes inside Iran may accept a TCP
connection to any address, but they cannot present a valid certificate.
"""
from __future__ import annotations

import asyncio
import json
import os
import ssl
import time
from pathlib import Path
from typing import Callable

import certifi

from . import config
from .resolver import Resolver, is_private

STALE_AFTER = 300
_CLOCK_ERRORS = (9, 10)  # certificate not yet valid / expired: usually a wrong laptop clock


class FileGate:
    """Read-only view for the crawler process."""

    def __init__(self, path: Path):
        self.path = path

    def __call__(self) -> str:
        try:
            data = json.loads(self.path.read_text())
        except (OSError, ValueError):
            return "checking"
        return data["state"] if time.time() - data["at"] < STALE_AFTER else "checking"


class Gate:
    def __init__(self, path: Path, resolver: Resolver, note: Callable[..., None] = lambda *a, **k: None):
        self.path = path
        self.resolver = resolver
        self.note = note
        self._state = "checking"
        self._at = 0.0
        self.foreign_ok: list[str] = []
        self.domestic_ok: list[str] = []
        self.listeners: list[Callable[[str], None]] = []
        self._lock = asyncio.Lock()
        self._round = 0

    def __call__(self) -> str:
        return self._state if time.time() - self._at < STALE_AFTER else "checking"

    def report(self) -> dict:
        return {
            "state": self(), "checked_at": int(self._at) or None,
            "foreign_ok": self.foreign_ok, "foreign_tried": [h for h, _ in config.FOREIGN_PROBES],
            "threshold": config.FOREIGN_THRESHOLD, "domestic_ok": self.domestic_ok,
            "domestic_tried": config.DOMESTIC_PROBES,
        }

    async def check(self) -> str:
        async with self._lock:
            foreign = await asyncio.gather(*(self._foreign(h, ips) for h, ips in config.FOREIGN_PROBES))
            self.foreign_ok = [h for (h, _), ok in zip(config.FOREIGN_PROBES, foreign) if ok]
            if len(self.foreign_ok) < config.FOREIGN_THRESHOLD and self._round % 5 == 0:
                await self._foreign_by_name()
            self._round += 1
            if len(self.foreign_ok) >= config.FOREIGN_THRESHOLD:
                self.domestic_ok = []
                self._set("international")
            else:
                domestic = await asyncio.gather(*(self._domestic(h) for h in config.DOMESTIC_PROBES))
                self.domestic_ok = [h for h, ok in zip(config.DOMESTIC_PROBES, domestic) if ok]
                self._set("shutdown" if self.domestic_ok else "offline")
        return self._state

    async def run(self) -> None:
        while True:
            try:
                await self.check()
            except Exception as error:  # a broken probe must close the gate, not open it
                self._set("checking")
                print(f"gate: {error!r}", flush=True)
            await asyncio.sleep(45 if self._state == "shutdown" else 20)

    def _set(self, state: str) -> None:
        changed = state != self._state
        self._state, self._at = state, time.time()
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(json.dumps({"state": state, "at": self._at}))
        os.replace(temporary, self.path)
        if changed:
            for listener in self.listeners:
                listener(state)

    async def _foreign_by_name(self) -> None:
        """The stored addresses may be out of date; a missed connection would be the worse mistake."""
        async def look(host: str, stored: list[str]) -> None:
            answer = await self.resolver.lookup(host)
            fresh = [ip for ip in answer.ips if ip not in stored and not is_private(ip)][:2]
            if fresh and await self._foreign(host, fresh):
                self.foreign_ok.append(host)

        await asyncio.gather(*(look(h, ips) for h, ips in config.FOREIGN_PROBES if h not in self.foreign_ok))

    async def _foreign(self, host: str, addresses: list[str]) -> bool:
        context = ssl.create_default_context(cafile=certifi.where())
        for ip in addresses:
            ok = False
            try:
                _, writer = await asyncio.wait_for(
                    asyncio.open_connection(ip, 443, ssl=context, server_hostname=host), 6)
                writer.close()
                ok = True
            except ssl.SSLCertVerificationError as error:
                ok = error.verify_code in _CLOCK_ERRORS
            except (OSError, asyncio.TimeoutError):
                pass
            self.note("gate", host, ip, 443, "connected" if ok else "no answer")
            if ok:
                return True
        return False

    async def _domestic(self, host: str) -> bool:
        answer = await self.resolver.lookup(host)
        for ip in answer.ips[:2]:
            try:
                _, writer = await asyncio.wait_for(asyncio.open_connection(ip, 443), 8)
                writer.close()
                self.note("gate", host, ip, 443, "connected")
                return True
            except (OSError, asyncio.TimeoutError):
                self.note("gate", host, ip, 443, "no answer")
        return False
