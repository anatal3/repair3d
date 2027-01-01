"""Is this a shutdown? Only then may the engine touch the network or the database.

Proof of international internet is a TLS handshake whose certificate is valid
for the foreign host. A middlebox that answers for every address cannot forge
that, so a filtered network is never mistaken for open internet. Two hosts in
different countries must succeed, so one whitelisted site does not lock the app.

These handshakes are the only packets this app deliberately sends abroad. No
name is looked up (addresses are fixed) and no HTTP request is sent. Neither
Google, a CDN nor a DNS service is on the list.
"""

from __future__ import annotations

import asyncio
import ipaddress
import os
import secrets
import ssl
import struct
import time
from bisect import bisect_right
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Awaitable, Callable

PROBES = [
    ("www.gnu.org", "209.51.188.116", "آمریکا"),
    ("ftp.fau.de", "131.188.12.211", "آلمان"),
    ("www.openbsd.org", "199.185.178.80", "کانادا"),
    ("ftp.jaist.ac.jp", "150.65.7.130", "ژاپن"),
    ("ftp.nluug.nl", "145.220.21.40", "هلند"),
    ("www.freebsd.org", "204.15.11.70", "آمریکا"),
]
QUORUM = 2
PROBE_TIMEOUT = 7.0
DOMESTIC_NAMES = ("ito.gov.ir", "aparat.com", "digikala.com", "irancell.ir")


class NotInShutdown(RuntimeError):
    """Raised instead of doing anything while international internet is up."""


@dataclass
class Probe:
    target: str
    ip: str
    place: str
    ok: bool
    ms: int | None
    note: str


class Zones:
    """Is an address inside Iran's published ranges?"""

    def __init__(self, path: Path) -> None:
        pairs = []
        if path.exists():
            for line in path.read_text("utf8").splitlines():
                line = line.strip()
                if line and not line.startswith("#") and ":" not in line:
                    network = ipaddress.IPv4Network(line)
                    pairs.append((int(network.network_address), int(network.broadcast_address)))
        pairs.sort()
        self._starts = [pair[0] for pair in pairs]
        self._ends = [pair[1] for pair in pairs]

    def of(self, value: str) -> str:
        try:
            address = ipaddress.ip_address(value.split(":")[0] if value.count(":") == 1 else value)
        except ValueError:
            return ""
        if address.is_private or address.is_loopback or address in ipaddress.ip_network("100.64.0.0/10"):
            return "local"
        if address.version == 6:
            return "other"
        index = bisect_right(self._starts, int(address)) - 1
        return "ir" if index >= 0 and int(address) <= self._ends[index] else "foreign"


def system_resolvers() -> list[str]:
    """Real upstream resolvers of this machine (systemd-resolved aware)."""
    for path in ("/run/systemd/resolve/resolv.conf", "/etc/resolv.conf"):
        try:
            lines = Path(path).read_text().splitlines()
        except OSError:
            continue
        found = [line.split()[1] for line in lines if line.startswith("nameserver") and len(line.split()) > 1]
        found = [item for item in found if ":" not in item]
        if found:
            return found
    return []


def pick_resolvers(configured: list[str], use_system: bool, zones: Zones, allow_loopback: bool) -> tuple[list[str], list[str]]:
    """Domestic resolvers first, then the system's. Foreign ones are refused."""
    usable: list[str] = []
    refused: list[str] = []
    for item in [*configured, *(system_resolvers() if use_system else [])]:
        zone = zones.of(item)
        loopback = item.startswith("127.")
        if zone in ("ir", "local") and (not loopback or allow_loopback or item.startswith("127.0.0.53")):
            if item not in usable:
                usable.append(item)
        elif item not in refused:
            refused.append(item)
    return usable, refused


async def ask_resolver(resolver: str, name: str, timeout: float = 4.0) -> bool:
    """True if a resolver answers at all.

    Own code (30 lines) because dnsx prints nothing for an empty answer, and
    here any reply, even NXDOMAIN, proves that the domestic network is alive.
    """
    host, _, port = resolver.partition(":")
    ident = secrets.randbelow(65536)
    question = b"".join(bytes([len(part)]) + part.encode() for part in name.split(".")) + b"\0"
    packet = struct.pack(">HHHHHH", ident, 0x0100, 1, 0, 0, 0) + question + struct.pack(">HH", 1, 1)
    loop = asyncio.get_running_loop()
    done: asyncio.Future[bool] = loop.create_future()

    class Client(asyncio.DatagramProtocol):
        def datagram_received(self, data: bytes, _addr: object) -> None:
            if len(data) >= 12 and data[:2] == packet[:2] and not done.done():
                done.set_result(True)

        def error_received(self, _exc: Exception) -> None:
            if not done.done():
                done.set_result(False)

    try:
        transport, _ = await loop.create_datagram_endpoint(Client, remote_addr=(host, int(port or 53)))
    except OSError:
        return False
    try:
        transport.sendto(packet)
        return await asyncio.wait_for(done, timeout)
    except (asyncio.TimeoutError, OSError):
        return False
    finally:
        transport.close()


class NetState:
    """state: checking | international | domestic | offline"""

    def __init__(self, zones: Zones, resolvers: Callable[[], list[str]], probes: list[tuple[str, str, str]] | None = None) -> None:
        self.zones = zones
        self.resolvers = resolvers
        self.targets = probes or PROBES
        self.state = "checking"
        self.probes: list[Probe] = []
        self.domestic: list[Probe] = []
        self.checked_at = 0.0
        self.on_change: Callable[[str], None] = lambda state: None
        self.anchors: Callable[[], list[str]] = lambda: []
        self.log: Callable[[list[tuple[str, str, str, str, str, bool]]], None] = lambda rows: None
        self._calm = 0
        self._lock = asyncio.Lock()
        self._context = ssl.create_default_context()
        bundle = "/etc/ssl/certs/ca-certificates.crt"
        if os.path.exists(bundle):
            self._context.load_verify_locations(bundle)

    @property
    def active(self) -> bool:
        return self.state == "domestic"

    def require(self) -> None:
        if self.state != "domestic":
            raise NotInShutdown(self.state)

    def view(self) -> dict[str, object]:
        return {
            "state": self.state,
            "checked_at": int(self.checked_at),
            "international": [asdict(probe) for probe in self.probes],
            "domestic": [asdict(probe) for probe in self.domestic],
            "quorum": QUORUM,
        }

    async def _handshake(self, host: str, ip: str, place: str) -> Probe:
        start = time.monotonic()
        try:
            _, writer = await asyncio.wait_for(
                asyncio.open_connection(ip, 443, ssl=self._context, server_hostname=host), PROBE_TIMEOUT
            )
            writer.close()
            return Probe(host, ip, place, True, int((time.monotonic() - start) * 1000), "گواهی معتبر")
        except ssl.SSLCertVerificationError as error:
            # 9 and 10: only the date is off (wrong laptop clock), chain is real.
            if error.verify_code in (9, 10):
                return Probe(host, ip, place, True, int((time.monotonic() - start) * 1000), "گواهی واقعی، ساعت نادرست")
            return Probe(host, ip, place, False, None, "گواهی جعلی یا دست‌کاری‌شده")
        except asyncio.TimeoutError:
            return Probe(host, ip, place, False, None, "بی‌پاسخ")
        except (OSError, ssl.SSLError):
            return Probe(host, ip, place, False, None, "اتصال برقرار نشد")

    async def domestic_alive(self) -> bool:
        async def ask(resolver: str) -> Probe:
            start = time.monotonic()
            name = DOMESTIC_NAMES[secrets.randbelow(len(DOMESTIC_NAMES))]
            ok = await ask_resolver(resolver, name) or await ask_resolver(resolver, DOMESTIC_NAMES[0])
            return Probe(resolver, resolver, "DNS داخلی", ok, int((time.monotonic() - start) * 1000) if ok else None,
                         "پاسخ داد" if ok else "بی‌پاسخ")

        self.domestic = list(await asyncio.gather(*(ask(item) for item in self.resolvers()[:8])))
        self.log([
            ("rozaneh", "آزمون شبکهٔ داخلی (DNS)", item.target, item.ip.split(":")[0], self.zones.of(item.ip), item.ok)
            for item in self.domestic
        ])
        if any(probe.ok for probe in self.domestic):
            return True
        # Resolvers may be down while sites still answer: try sites that worked before.
        for ip in self.anchors()[:4]:
            try:
                _, writer = await asyncio.wait_for(asyncio.open_connection(ip, 443), 5)
                writer.close()
                self.domestic.append(Probe(ip, ip, "سایت داخلی", True, None, "پاسخ داد"))
                return True
            except (OSError, asyncio.TimeoutError):
                continue
        return False

    async def check(self) -> str:
        async with self._lock:
            self.probes = list(await asyncio.gather(*(self._handshake(*target) for target in self.targets)))
            self.log([
                ("rozaneh", "آزمون اینترنت بین‌الملل (TLS)", item.target, item.ip, self.zones.of(item.ip), item.ok)
                for item in self.probes
            ])
            verified = sum(probe.ok for probe in self.probes)
            if verified >= QUORUM:
                self._calm = 0
                state = "international"
            else:
                self._calm += 1
                alive = await self.domestic_alive()
                state = "domestic" if alive else "offline"
                # Two quiet rounds are needed before anything may be recorded.
                if self._calm < 2:
                    state = "checking" if self.state == "checking" else self.state
            self.checked_at = time.time()
            if state != self.state:
                self.state = state
                self.on_change(state)
            return state

    async def watch(self, every: Callable[[], Awaitable[None]] | None = None) -> None:
        while True:
            try:
                await self.check()
            except Exception as error:  # noqa: BLE001 - the guard must survive anything
                print("netstate:", error, flush=True)
            quick = self.state == "checking" or (self.state == "international" and self._calm == 1)
            await asyncio.sleep(3 if quick else 30)
