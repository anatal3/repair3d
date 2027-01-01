"""DNS through domestic or system resolvers only (dnspython).

All configured resolvers are asked at once. One of them being filtered, broken
or empty is normal during a shutdown, so a name only counts as missing when
every resolver failed, and as filtered when no resolver gave a real address.
"""
from __future__ import annotations

import asyncio
import bisect
import ipaddress
import re
import time
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

import dns.asyncquery
import dns.message
import dns.rcode
import dns.rdatatype

from . import config
from .classify import is_filter_ip

_ranges: tuple[list[int], list[int]] | None = None


def in_iran(ip: str) -> bool:
    """True when the address is inside a published Iranian range."""
    global _ranges
    if _ranges is None:
        path = config.DATA_DIR / "ir_ranges.txt"
        lines = path.read_text().split() if path.exists() else []
        nets = sorted((int(n.network_address), int(n.broadcast_address))
                      for n in map(ipaddress.ip_network, lines) if n.version == 4)
        _ranges = ([n[0] for n in nets], [n[1] for n in nets])
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return False
    if address.version != 4:
        return False
    starts, ends = _ranges
    index = bisect.bisect_right(starts, int(address)) - 1
    return index >= 0 and int(address) <= ends[index]


def is_private(ip: str) -> bool:
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return not address.is_global


def split_server(server: str) -> tuple[str, int]:
    host, _, port = server.partition(":")
    return host, int(port or 53)


def acceptable(server: str) -> bool:
    host = split_server(server)[0]
    return is_private(host) or in_iran(host)


def system_resolvers() -> tuple[list[str], list[str]]:
    """(usable, refused) system resolvers. A foreign one, such as 8.8.8.8, is refused."""
    for name in ("/run/systemd/resolve/resolv.conf", "/etc/resolv.conf"):
        path = Path(name)
        if path.exists():
            found = re.findall(r"^\s*nameserver\s+([\d.]+)", path.read_text(errors="replace"), re.M)
            if found:
                return [s for s in found if acceptable(s)], [s for s in found if not acceptable(s)]
    return [], []


@dataclass
class Answer:
    host: str
    ips: list[str] = field(default_factory=list)
    filtered: list[str] = field(default_factory=list)  # resolvers that pointed at the filter page
    missing: int = 0  # resolvers that said the name does not exist
    failed: int = 0  # resolvers that did not answer

    @property
    def all_filtered(self) -> bool:
        return bool(self.filtered) and not self.ips

    @property
    def silent(self) -> bool:
        """No resolver answered at all: this says nothing about the site."""
        return not self.ips and not self.filtered and not self.missing


class Resolver:
    def __init__(self, servers: list[str], timeout: float = 4.0):
        self.servers = list(dict.fromkeys(servers))
        self.timeout = timeout
        self._cache: dict[str, tuple[float, Answer]] = {}
        self.stats: dict[str, list[int]] = {}  # server -> [asked, answered], since the engine started
        self.note = lambda *a, **k: None  # the gateway's log, once there is one

    def count(self, server: str, tool: str, asked: int, answered: int) -> None:
        row = self.stats.setdefault(server, [0, 0])
        row[0] += asked
        row[1] += answered
        address, port = split_server(server)
        if answered:
            self.note(tool, address, address, port, "answered", count=answered, quiet=True)
        if asked - answered:
            self.note(tool, address, address, port, "no answer", count=asked - answered, quiet=True)

    def set_servers(self, servers: list[str]) -> None:
        self.servers = list(dict.fromkeys(servers))
        self._cache.clear()

    async def lookup(self, host: str, fresh: bool = False) -> Answer:
        try:
            ipaddress.ip_address(host)
            return Answer(host, ips=[host])
        except ValueError:
            pass
        cached = self._cache.get(host)
        if cached and not fresh and cached[0] > time.monotonic():
            return cached[1]
        answer = await self._ask_all(host)
        if answer.silent:  # try once more before believing in silence
            answer = await self._ask_all(host)
        keep = 600 if answer.ips else 45
        if len(self._cache) > 20_000:
            self._cache.clear()
        self._cache[host] = (time.monotonic() + keep, answer)
        return answer

    async def _ask_all(self, host: str) -> Answer:
        answer = Answer(host)
        votes: Counter[str] = Counter()
        results = await asyncio.gather(*(self._ask(s, host) for s in self.servers))
        for server, (code, ips) in zip(self.servers, results):
            if code == "failed":
                answer.failed += 1
            elif any(is_filter_ip(ip) for ip in ips):
                answer.filtered.append(server)
            elif ips:
                votes.update(ips)
            else:
                answer.missing += 1
        answer.ips = [ip for ip, _ in votes.most_common(8) if ip not in ("0.0.0.0", "127.0.0.1") or len(votes) == 1]
        return answer

    async def _ask(self, server: str, host: str) -> tuple[str, list[str]]:
        address, port = split_server(server)
        try:
            query = dns.message.make_query(host, dns.rdatatype.A)
            reply, _ = await dns.asyncquery.udp_with_fallback(query, address, timeout=self.timeout, port=port)
        except Exception:  # timeouts, refused sockets, malformed answers: all mean "no answer"
            self.count(server, "dns", 1, 0)
            return "failed", []
        self.count(server, "dns", 1, 1)
        if reply.rcode() not in (dns.rcode.NOERROR, dns.rcode.NXDOMAIN):
            return "failed", []
        return "ok", [r.address for rrset in reply.answer if rrset.rdtype == dns.rdatatype.A for r in rrset]
