"""Decides whether the app may work at all.

shutdown       international is down, the domestic network answers -> work
international  a server abroad proved its identity                -> record nothing
no_network     nothing answers, not even domestic DNS             -> record nothing

The last state matters: with the Wi-Fi off every site would look dead, and a
false "dead" is the worst mistake this app can make.

Detection adapts two ideas: probing several places in parallel with a short
timeout (Ali30mhi/rahyab, MIT) and the TEST-NET canary that reveals networks
answering for addresses that do not exist (Danialsamadi/iran-internet-monitor,
MIT). Their own targets are CDNs and package APIs, which are not allowed here.
The anchors are university and GNU/BSD servers instead: a TCP connection and a
TLS handshake, no DNS query and no HTTP request. A certificate that validates
cannot be produced by a filtering middlebox, so there are no false alarms.
"""

from __future__ import annotations

import asyncio
import ssl
import time

try:
    import certifi

    _CA_FILE = certifi.where()
except ImportError:  # system Python without the bundle
    _CA_FILE = None

CANARY = ("192.0.2.1", 443)  # TEST-NET-1, must never answer
_CLOCK_ERRORS = {9, 10}  # certificate not yet valid / expired: wrong laptop clock


class Blocked(Exception):
    """The current network state does not allow recording."""

    def __init__(self, state: str):
        super().__init__(state)
        self.state = state


class Guard:
    def __init__(self, anchors: list[dict], dns_client, log, *, domestic_names: list[str],
                 ca_file: str | None = None, on_change=None, timeout: float = 6.0):
        self.anchors = anchors
        self.dns = dns_client
        self.log = log
        self.domestic_names = domestic_names
        self.timeout = timeout
        self.on_change = on_change or (lambda state: None)
        self.state = "checking"
        self.evidence: list[dict] = []
        self.checked_at = 0
        self.intercepted = False
        self._monotonic = 0.0
        self._lock = asyncio.Lock()
        self._ssl = ssl.create_default_context(cafile=ca_file or _CA_FILE)

    def is_open(self) -> bool:
        return self.state == "shutdown"

    def snapshot(self) -> dict:
        return {
            "state": self.state,
            "checked_at": self.checked_at,
            "evidence": self.evidence,
            "intercepted": self.intercepted,
        }

    async def _anchor(self, anchor: dict) -> dict:
        started = time.monotonic()
        result = {"name": anchor["name"], "host": anchor["host"], "ip": anchor["ip"], "ok": False}
        port = anchor.get("port", 443)
        try:
            _, writer = await asyncio.wait_for(
                asyncio.open_connection(
                    anchor["ip"], port, ssl=self._ssl, server_hostname=anchor["host"]
                ),
                self.timeout,
            )
            writer.close()
            result["ok"] = True
        except ssl.SSLCertVerificationError as exc:
            result["ok"] = exc.verify_code in _CLOCK_ERRORS
            result["error"] = "certificate"
        except (asyncio.TimeoutError, TimeoutError):
            result["error"] = "timeout"
        except (OSError, ssl.SSLError):
            result["error"] = "unreachable"
        result["ms"] = round((time.monotonic() - started) * 1000)
        self.log("guard", anchor["host"], anchor["ip"], port,
                 "verified" if result["ok"] else result["error"])
        return result

    async def _canary(self) -> bool:
        try:
            _, writer = await asyncio.wait_for(asyncio.open_connection(*CANARY), 3)
            writer.close()
            answered = True
        except (OSError, asyncio.TimeoutError, TimeoutError):
            answered = False
        self.log("guard", "TEST-NET", *CANARY, "intercepted" if answered else "timeout")
        return answered

    async def _domestic(self) -> bool:
        async def ask(server):
            for name in self.domestic_names:
                state, _ = await self.dns.ask(server, name, 4.0)
                if state in ("ok", "filtered"):
                    return True
            return False

        tasks = [asyncio.create_task(ask(s)) for s in self.dns.servers]
        try:
            for task in asyncio.as_completed(tasks):
                if await task:
                    return True
        finally:
            for task in tasks:
                task.cancel()
        return False

    async def probe(self) -> str:
        async with self._lock:
            abroad = [asyncio.create_task(self._anchor(a)) for a in self.anchors]
            canary = asyncio.create_task(self._canary())
            self.evidence = list(await asyncio.gather(*abroad))
            self.intercepted = await canary
            if any(e["ok"] for e in self.evidence):
                state = "international"
            else:
                state = "shutdown" if await self._domestic() else "no_network"
            self.checked_at = int(time.time())
            self._monotonic = time.monotonic()
            if state != self.state:
                self.state = state
                self.on_change(state)
            return state

    def age(self) -> float:
        return time.monotonic() - self._monotonic if self._monotonic else 1e9

    async def require(self, max_age: float = 60.0) -> None:
        """Raise Blocked unless a fresh probe says the shutdown is on."""
        if self.age() > max_age:
            await self.probe()
        if self.state != "shutdown":
            raise Blocked(self.state)
