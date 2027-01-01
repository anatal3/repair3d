"""DNS through the listed domestic resolvers only (dnspython).

Never reads /etc/resolv.conf implicitly: the servers come from netinfo, which
drops every resolver that is neither Iranian nor private.
"""
import asyncio
import time
from dataclasses import dataclass, field

import dns.asyncquery
import dns.exception
import dns.message
import dns.rcode
import dns.rdatatype

from .netinfo import is_filter_ip, load_resolvers


@dataclass
class Answer:
    ips: list[str] = field(default_factory=list)        # real addresses
    filtered: list[str] = field(default_factory=list)   # servers that answered 10.10.34.x
    codes: dict[str, str] = field(default_factory=dict)  # server -> NOERROR / NXDOMAIN / timeout
    at: float = 0.0

    @property
    def only_filtered(self) -> bool:
        return bool(self.filtered) and not self.ips


class Resolver:
    def __init__(self, settings: dict, log):
        self.servers, self.rejected = load_resolvers(settings)
        self.log = log
        self.alive: set[str] = set()
        self.cache: dict[str, Answer] = {}
        self.locks: dict[str, asyncio.Lock] = {}

    async def ask(self, server: dict, host: str, kind: str = "A", timeout: float = 5) -> tuple[str, list[str]]:
        query = dns.message.make_query(host, kind)
        started = time.monotonic()
        code, ips = "timeout", []
        try:
            reply, _ = await dns.asyncquery.udp_with_fallback(query, server["ip"], timeout, server["port"])
            code = dns.rcode.to_text(reply.rcode())
            wanted = dns.rdatatype.from_text(kind)
            ips = [r.address for rr in reply.answer if rr.rdtype == wanted for r in rr]
        except dns.exception.Timeout:
            pass
        except (OSError, dns.exception.DNSException, EOFError) as error:
            code = type(error).__name__
        self.log("dns", host, server["port"], server["ip"], code, int((time.monotonic() - started) * 1000))
        return code, ips

    async def health(self, names: list[str]) -> int:
        """How many resolvers answer at all right now."""
        for attempt in range(2):    # a second look only when every one was silent
            replies = await asyncio.gather(*(self.ask(s, names[(i + attempt) % len(names)], timeout=3) for i, s in enumerate(self.servers)))
            self.alive = {s["server"] for s, (code, _) in zip(self.servers, replies) if code in ("NOERROR", "NXDOMAIN")}
            if self.alive:
                break
        return len(self.alive)

    async def _collect(self, answer: Answer, servers: list[dict], host: str, timeout: float) -> None:
        """Ask in parallel. After the first real address, wait only briefly for the rest."""
        tasks = {asyncio.create_task(self.ask(s, host, timeout=timeout)): s["server"] for s in servers}
        waiting, deadline = set(tasks), None
        while waiting:
            rest = None if deadline is None else max(0.0, deadline - time.monotonic())
            done, waiting = await asyncio.wait(waiting, timeout=rest, return_when=asyncio.FIRST_COMPLETED)
            if not done:
                break
            for item in done:
                code, ips = item.result()
                answer.codes[tasks[item]] = code
                if any(is_filter_ip(ip) for ip in ips) and tasks[item] not in answer.filtered:
                    answer.filtered.append(tasks[item])
                answer.ips += [ip for ip in ips if not is_filter_ip(ip) and ip not in answer.ips]
            if answer.ips and deadline is None:
                deadline = time.monotonic() + 0.4
        for item in waiting:
            item.cancel()

    async def lookup(self, host: str, fresh: bool = False) -> Answer:
        """Ask every resolver; one honest answer among them is enough."""
        lock = self.locks.setdefault(host, asyncio.Lock())
        async with lock:
            old = self.cache.get(host)
            if old and not fresh and time.monotonic() - old.at < (300 if old.ips else 20):
                return old
            answer = Answer()
            live = [s for s in self.servers if s["server"] in self.alive]
            silent = [s for s in self.servers if s["server"] not in self.alive]
            # the answering ones first; the silent ones only when that found nothing
            for servers, timeout in ((live, 4), (silent, 4), (self.servers, 9)):
                left = [s for s in servers if answer.codes.get(s["server"], "timeout") == "timeout"]
                await self._collect(answer, left, host, timeout)
                if answer.ips:
                    break
            if not answer.ips and not answer.filtered and self.servers:
                live = [s for s in self.servers if answer.codes.get(s["server"]) == "NOERROR"][:2]
                for _, ips in await asyncio.gather(*(self.ask(s, host, "AAAA") for s in live)):
                    answer.ips += [ip for ip in ips if ip not in answer.ips and not is_filter_ip(ip)]
            answer.at = time.monotonic()
            self.cache[host] = answer
            if len(self.cache) > 50_000:
                self.cache.clear()
                self.locks.clear()
            return answer
