"""The only door to the network: a local HTTP proxy with pinned domestic DNS.

httpx, katana and Chromium all go through this gateway, so there is one place
that (1) resolves names with domestic resolvers only, (2) refuses Google and
foreign DNS/CDN/API/font hosts, (3) closes completely when international
connectivity is detected and (4) logs every single connection.

Why this is not proxy.py (abhinavsingh/proxy.py): its resolve_dns hook runs
synchronously inside the event loop and it connects to a single address, so one
slow resolver would stall every other site and no second resolver is tried.
"""

from __future__ import annotations

import asyncio
import ipaddress
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import date
from urllib.parse import urlsplit

import dns.asyncquery
import dns.exception
import dns.flags
import dns.message
import dns.rcode
import dns.rdatatype
import dns.rrset

from .config import parse_server

# Address range of the filtering page. CheckFiltering (MIT) lists .34, .35 and
# .36; the whole /24 is used here because other hosts in it serve it as well.
FILTER_NET = ipaddress.ip_network("10.10.34.0/24")
FILTER_V6 = ipaddress.ip_address("d0::11")


def is_filter_ip(ip: str) -> bool:
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return address == FILTER_V6 or (address.version == 4 and address in FILTER_NET)


class EgressError(Exception):
    def __init__(self, code: str, ip: str = ""):
        super().__init__(code)
        self.code = code
        self.ip = ip  # last address tried, so failed attempts are logged too


@dataclass
class Answer:
    state: str  # ok | filtered | nxdomain | nodata | fail
    ips: list[str] = field(default_factory=list)
    servers: list[str] = field(default_factory=list)


class PinnedDNS:
    """Asks the configured resolvers directly; never the C library."""

    def __init__(self, servers: list[str], log=None):
        self.log = log or (lambda *a, **k: None)
        self.stats: dict[tuple[str, int], dict] = {}
        self._cache: dict[tuple[str, bool], tuple[float, Answer]] = {}
        self._slots = asyncio.Semaphore(120)
        self.configure(servers)

    def configure(self, servers: list[str]) -> None:
        self.servers = [parse_server(s) for s in dict.fromkeys(servers)]
        for server in self.servers:
            self.stats.setdefault(server, {"ok": 0, "fail": 0, "ms": None, "streak": 0})
        self._cache.clear()

    def ranked(self) -> list[tuple[str, int]]:
        def key(server):
            s = self.stats[server]
            return (min(s["streak"], 5), s["ms"] if s["ms"] is not None else 500)

        return sorted(self.servers, key=key)

    async def ask(self, server, host: str, timeout: float, kind: str = "A") -> tuple[str, list[str]]:
        stat = self.stats[server]
        try:
            query = dns.message.make_query(host, kind)
            async with self._slots:  # large batches must not flood the resolvers
                started = time.monotonic()
                reply, _ = await dns.asyncquery.udp_with_fallback(
                    query, server[0], timeout=timeout, port=server[1]
                )
        except (dns.exception.DNSException, OSError, asyncio.TimeoutError, UnicodeError, ValueError):
            stat["fail"] += 1
            stat["streak"] += 1
            self.log("dns", host, server[0], server[1], "timeout")
            return "fail", []
        elapsed = (time.monotonic() - started) * 1000
        stat["ok"] += 1
        stat["streak"] = 0
        stat["ms"] = elapsed if stat["ms"] is None else 0.7 * stat["ms"] + 0.3 * elapsed
        self.log("dns", host, server[0], server[1], "answered")
        code = reply.rcode()
        if code == dns.rcode.NXDOMAIN:
            return "nxdomain", []
        if code != dns.rcode.NOERROR:
            return "fail", []
        wanted = dns.rdatatype.from_text(kind)
        ips = [r.address for rrset in reply.answer if rrset.rdtype == wanted for r in rrset]
        if not ips:
            return "nodata", []
        return ("filtered" if all(is_filter_ip(ip) for ip in ips) else "ok"), ips

    async def resolve(self, host: str, *, every: bool = False) -> Answer:
        """Best answer of the fastest resolvers, or of all of them (every=True)."""
        try:
            ipaddress.ip_address(host)
            return Answer("filtered" if is_filter_ip(host) else "ok", [host], [])
        except ValueError:
            pass
        cached = self._cache.get((host, every))
        if cached and cached[0] > time.monotonic():
            return cached[1]
        ranked = self.ranked()
        rounds = [ranked] if every else [ranked[:3], ranked[3:]]
        seen: list[tuple[str, list[str], str]] = []
        for group in rounds:
            if not group:
                continue
            tasks = {asyncio.create_task(self.ask(s, host, 5.0)): s for s in group}
            pending = set(tasks)
            while pending:
                done, pending = await asyncio.wait(pending, return_when=asyncio.FIRST_COMPLETED)
                for task in done:
                    state, ips = task.result()
                    seen.append((state, ips, tasks[task][0]))
                if not every and any(s == "ok" for s, _, _ in seen):
                    for task in pending:
                        task.cancel()
                    pending = set()
            if any(s == "ok" for s, _, _ in seen):
                break
        answer = self._merge(seen)
        if answer.state == "nodata":
            state, ips = await self.ask(ranked[0], host, 5.0, "AAAA")
            if state == "ok":
                answer = Answer("ok", ips, [ranked[0][0]])
        ttl = {"ok": 300, "filtered": 120}.get(answer.state, 20)
        if len(self._cache) > 20000:
            self._cache.clear()
        self._cache[(host, every)] = (time.monotonic() + ttl, answer)
        return answer

    @staticmethod
    def _merge(seen) -> Answer:
        for wanted in ("ok", "filtered", "nodata", "nxdomain"):
            matching = [(ips, server) for state, ips, server in seen if state == wanted]
            if matching:
                ips = [ip for group, _ in matching for ip in group]
                if wanted == "ok":
                    ips = [ip for ip in ips if not is_filter_ip(ip)]
                return Answer(wanted, list(dict.fromkeys(ips)), [s for _, s in matching])
        return Answer("fail")


class LocalResolver(asyncio.DatagramProtocol):
    """The DNS server given to httpx, dnsx and katana, on 127.0.0.1 only.

    httpx looks names up by itself even when it has a proxy. Pointing the tools
    here instead of at the domestic servers directly keeps every question on the
    same list of resolvers and in the same log.
    """

    def __init__(self, dns_client: PinnedDNS, is_open):
        self.dns = dns_client
        self.is_open = is_open
        self.transport = None
        self._tasks: set[asyncio.Task] = set()

    def connection_made(self, transport) -> None:
        self.transport = transport

    def datagram_received(self, data: bytes, peer) -> None:
        task = asyncio.ensure_future(self._answer(data, peer))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _answer(self, data: bytes, peer) -> None:
        try:
            query = dns.message.from_wire(data)
            question = query.question[0]
        except (dns.exception.DNSException, IndexError):
            return
        reply = dns.message.make_response(query)
        reply.flags |= dns.flags.RA
        if not self.is_open():
            reply.set_rcode(dns.rcode.REFUSED)
        elif question.rdtype == dns.rdatatype.A:
            found = await self.dns.resolve(question.name.to_text(omit_final_dot=True).lower())
            ips = [ip for ip in found.ips if ":" not in ip]
            if ips:
                reply.answer.append(dns.rrset.from_text_list(question.name, 60, "IN", "A", ips))
            elif found.state == "nxdomain":
                reply.set_rcode(dns.rcode.NXDOMAIN)
            elif found.state == "fail":
                reply.set_rcode(dns.rcode.SERVFAIL)
        if self.transport and not self.transport.is_closing():
            self.transport.sendto(reply.to_wire(), peer)


class EgressLog:
    """Every connection: the latest ones in detail, all of them as totals."""

    def __init__(self):
        self.recent: deque[dict] = deque(maxlen=400)
        self.totals: dict[tuple, list[int]] = {}

    def add(self, tool, host, ip, port, outcome, bytes_in=0, bytes_out=0):
        stamp = int(time.time())
        self.recent.append(
            {"at": stamp, "tool": tool, "host": host, "ip": ip or "", "port": port,
             "outcome": outcome, "bytes_in": bytes_in, "bytes_out": bytes_out}
        )
        key = (date.today().isoformat(), tool, host, ip or "", port, outcome)
        total = self.totals.setdefault(key, [0, 0, 0, 0])
        total[0] += 1
        total[1] += bytes_in
        total[2] += bytes_out
        total[3] = stamp

    def drain(self) -> list[tuple]:
        rows = [(*key, *value) for key, value in self.totals.items()]
        self.totals.clear()
        return rows


class Egress:
    def __init__(self, dns_client: PinnedDNS, blocked: dict[str, str], log: EgressLog,
                 is_open, allow_private: bool = False):
        self.dns = dns_client
        self.blocked = blocked
        self.log = log
        self.is_open = is_open
        self.allow_private = allow_private
        self.connect_timeout = 30.0
        self.facts: dict[str, dict] = {}
        self.ports: dict[str, int] = {}
        self.resolver = ""
        self._names: asyncio.DatagramTransport | None = None
        self._servers: list[asyncio.base_events.Server] = []

    async def start(self, tools=("httpx", "katana", "browser")) -> None:
        for tool in tools:
            server = await asyncio.start_server(
                lambda r, w, t=tool: self._client(t, r, w), "127.0.0.1", 0, limit=2**18
            )
            self._servers.append(server)
            self.ports[tool] = server.sockets[0].getsockname()[1]
        self._names, _ = await asyncio.get_running_loop().create_datagram_endpoint(
            lambda: LocalResolver(self.dns, self.is_open), local_addr=("127.0.0.1", 0)
        )
        # Value of the -r option of httpx, dnsx and katana.
        self.resolver = f"127.0.0.1:{self._names.get_extra_info('sockname')[1]}"

    async def stop(self) -> None:
        for server in self._servers:
            server.close()
        if self._names:
            self._names.close()

    def url(self, tool: str) -> str:
        return f"http://127.0.0.1:{self.ports[tool]}"

    def blocked_category(self, host: str) -> str | None:
        labels = host.lower().rstrip(".").split(".")
        for index in range(len(labels) - 1):
            category = self.blocked.get(".".join(labels[index:]))
            if category:
                return category
        return None

    def _note(self, host: str, **facts) -> None:
        if len(self.facts) > 50000:
            self.facts.clear()
        entry = self.facts.setdefault(host, {"tcp": False, "error": "", "dns": "", "ip": ""})
        entry.update(facts)

    async def _open(self, host: str, port: int):
        if not self.is_open():
            raise EgressError("closed-international")
        if self.blocked_category(host):
            raise EgressError("blocked-by-rule")
        error, ip = "dns-fail", ""
        tried: set[str] = set()
        for every in (False, True):  # second round: ask every resolver
            answer = await self.dns.resolve(host, every=every)
            self._note(host, dns=answer.state)
            if answer.state != "ok":
                error = f"dns-{answer.state}"
                continue
            for ip in answer.ips[:6]:
                if ip in tried:
                    continue
                tried.add(ip)
                if not self.allow_private and not ipaddress.ip_address(ip).is_global:
                    error = "private-address"
                    continue
                try:
                    reader, writer = await asyncio.wait_for(
                        asyncio.open_connection(ip, port, limit=2**18), self.connect_timeout
                    )
                except (asyncio.TimeoutError, TimeoutError):
                    error = "connect-timeout"
                except ConnectionRefusedError:
                    error = "connect-refused"
                except OSError:
                    error = "connect-error"
                else:
                    self._note(host, tcp=True, ip=ip, error="")
                    return reader, writer, ip
        self._note(host, error=error)
        raise EgressError(error, ip)

    async def knock(self, host: str, port: int, timeout: float, *, every: bool = False) -> bool:
        """Does anything accept a TCP connection there? Closed again at once."""
        if not self.is_open() or self.blocked_category(host):
            return False
        answer = await self.dns.resolve(host, every=every)
        self._note(host, dns=answer.state)
        if answer.state != "ok":
            self.log.add("probe", host, "", port, f"dns-{answer.state}")
            return False
        ips = [ip for ip in answer.ips[:6] if self.allow_private or ipaddress.ip_address(ip).is_global]

        async def connect(ip: str) -> tuple[str, str]:
            try:
                _, writer = await asyncio.wait_for(asyncio.open_connection(ip, port), timeout)
            except (asyncio.TimeoutError, TimeoutError):
                return ip, "connect-timeout"
            except ConnectionRefusedError:
                return ip, "connect-refused"
            except OSError:
                return ip, "connect-error"
            writer.close()
            return ip, "connected"

        tasks = [asyncio.create_task(connect(ip)) for ip in ips]
        try:
            for task in asyncio.as_completed(tasks):
                ip, outcome = await task
                self.log.add("probe", host, ip, port, outcome)
                if outcome == "connected":
                    self._note(host, tcp=True, ip=ip, error="")
                    return True
                self._note(host, error=outcome)
        finally:
            for task in tasks:
                task.cancel()
        return False

    async def _client(self, tool: str, reader, writer) -> None:
        host, port, ip = "", 0, ""
        try:
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 60)
            request, _, rest = head.partition(b"\r\n")
            method, target, version = request.split(b" ", 2)
            if method == b"CONNECT":
                name, _, tail = target.decode("latin-1").rpartition(":")
                host, port = name.strip("[]").lower(), int(tail)
                forward = b""
            else:
                parts = urlsplit(target.decode("latin-1"))
                host, port = (parts.hostname or "").lower(), parts.port or 80
                path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
                kept = [
                    line for line in rest.split(b"\r\n")
                    if line and not line.lower().startswith((b"proxy-", b"connection:"))
                ]
                forward = b"\r\n".join(
                    [b" ".join([method, path.encode("latin-1"), version]), *kept,
                     b"Connection: close", b"", b""]
                )
            if not host:
                raise EgressError("bad-request")
            up_reader, up_writer, ip = await self._open(host, port)
        except EgressError as exc:
            self.log.add(tool, host, exc.ip, port, exc.code)
            await self._refuse(writer, exc.code)
            return
        except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError,
                ConnectionError, ValueError):
            writer.close()
            return
        sent = received = 0
        try:
            if forward:
                up_writer.write(forward)
                sent += len(forward)
            else:
                writer.write(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                await writer.drain()
            up, down = await asyncio.gather(
                self._pump(reader, up_writer), self._pump(up_reader, writer)
            )
            sent, received = sent + up, down
        except (ConnectionError, OSError):
            pass
        finally:
            for w in (writer, up_writer):
                w.close()
            self.log.add(tool, host, ip, port, "connected", received, sent)

    async def _pump(self, reader, writer) -> int:
        total = 0
        try:
            while self.is_open():
                chunk = await asyncio.wait_for(reader.read(65536), 330)
                if not chunk:
                    break
                total += len(chunk)
                writer.write(chunk)
                await writer.drain()
        except (ConnectionError, OSError, asyncio.TimeoutError):
            pass
        try:
            if writer.can_write_eof():
                writer.write_eof()
        except (OSError, RuntimeError):
            pass
        return total

    @staticmethod
    async def _refuse(writer, code: str) -> None:
        body = code.encode()
        try:
            writer.write(
                b"HTTP/1.1 502 rozaneh-" + body + b"\r\nX-Rozaneh-Egress: " + body
                + b"\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
            )
            await writer.drain()
        except (ConnectionError, OSError):
            pass
        finally:
            writer.close()
