"""The one door out. httpx, katana, Scrapy and Chromium all use it as a proxy.

Written here because no maintained proxy fits: proxy.py (the closest) fixes the
connect timeout at 10 s, tries a single address, and cannot tell the classifier
why a connection failed. This gateway
  * resolves names only through the listed domestic resolvers,
  * refuses everything unless the guard has proven a shutdown,
  * refuses foreign services and private addresses,
  * tries every address of a site with long timeouts,
  * logs each connection and remembers the cause of each failure.
TLS is tunnelled, never opened.
"""
import asyncio
import json
import os
import time
from collections import defaultdict, deque
from ipaddress import ip_address, ip_network
from urllib.parse import urlsplit

from . import paths
from .netinfo import clean_host, is_filter_ip, is_foreign_service, is_iranian, is_private, parse_ip

TOOLS = ("httpx", "katana", "crawler", "browser")
IDLE = 150


class EgressLog:
    """Rotating JSONL of every outgoing connection. Lives outside the database."""

    def __init__(self, limit: int = 8_000_000):
        self.limit = limit
        self.handle = open(paths.EGRESS, "a", encoding="utf-8", buffering=1)
        self.totals: dict[str, int] = defaultdict(int)

    def __call__(self, tool: str, host: str, port: int, ip: str, result: str, ms: int = 0, note: str = "") -> None:
        self.totals[f"{tool}:{'ok' if result in ('ok', 'NOERROR') else 'blocked' if result == 'blocked' else 'fail'}"] += 1
        self.handle.write(json.dumps({"t": int(time.time() * 1000), "tool": tool, "host": host, "port": port, "ip": ip,
                                      "result": result, "ms": ms, "note": note}, ensure_ascii=False) + "\n")
        if self.handle.tell() > self.limit:
            self.handle.close()
            os.replace(paths.EGRESS, paths.EGRESS.with_suffix(".old.jsonl"))
            self.handle = open(paths.EGRESS, "a", encoding="utf-8", buffering=1)


class Refused(Exception):
    def __init__(self, code: str, detail: str = ""):
        super().__init__(code)
        self.code, self.detail = code, detail


class Gateway:
    def __init__(self, settings: dict, resolver, guard, log: EgressLog):
        self.settings, self.resolver, self.guard, self.log = settings, resolver, guard, log
        self.allowed = [ip_network(c) for c in settings["allow_private"]]
        self.ports: dict[str, int] = {}
        self.main_hosts: set[str] = set()        # hosts the browser is verifying right now
        self.events: dict[str, deque] = defaultdict(lambda: deque(maxlen=40))
        self.servers: list[asyncio.Server] = []

    async def start(self) -> None:
        for tool in TOOLS:
            server = await asyncio.start_server(
                lambda r, w, t=tool: self._client(t, r, w), "127.0.0.1", 0, limit=1 << 18)
            self.ports[tool] = server.sockets[0].getsockname()[1]
            self.servers.append(server)

    def url(self, tool: str) -> str:
        return f"http://127.0.0.1:{self.ports[tool]}"

    def causes(self, host: str, since: float) -> list[str]:
        """Failure codes seen for a host since a monotonic time."""
        return [code for at, code in self.events.get(clean_host(host), ()) if at >= since]

    def _note(self, tool: str, host: str, port: int, ip: str, code: str, started: float, detail: str = "") -> None:
        self.events[clean_host(host)].append((time.monotonic(), code))
        blocked = code in ("closed", "foreign-service", "foreign-ip", "private-ip", "filtered-dns")
        self.log(tool, host, port, ip, "blocked" if blocked else code, int((time.monotonic() - started) * 1000),
                 detail or (code if blocked else ""))

    async def _connect(self, tool: str, host: str, port: int):
        started = time.monotonic()

        def refuse(code: str, detail: str = "", ip: str = "") -> Refused:
            self._note(tool, host, port, ip, code, started, detail)
            return Refused(code, detail)

        if not self.guard.open:
            raise refuse("closed", "خاموشی تأیید نشده")
        if is_foreign_service(host):
            raise refuse("foreign-service")
        if parse_ip(host):
            ips = [host.strip("[]")]
            if is_filter_ip(ips[0]):
                raise refuse("filtered-dns", "نشانی فیلترینگ", ips[0])
        else:
            answer = await self.resolver.lookup(host)
            if answer.only_filtered:
                raise refuse("filtered-dns", "پاسخ ‎10.10.34.x", "10.10.34.x")
            ips = answer.ips
            if not ips:
                codes = set(answer.codes.values())
                raise refuse("dns-nxdomain" if codes == {"NXDOMAIN"} else "dns-failed", ",".join(sorted(codes)))
        usable = [ip for ip in ips if not is_private(ip) or any(
            ip_address(ip) in net for net in self.allowed if net.version == ip_address(ip).version)]
        if not usable:
            raise refuse("private-ip", ips[0], ips[0])
        if tool == "browser" and clean_host(host) not in self.main_hosts:
            usable = [ip for ip in usable if is_iranian(ip) or is_private(ip)]
            if not usable:
                raise refuse("foreign-ip", "منبع جانبی خارج از ایران", ips[0])
        codes: set[str] = set()

        async def dial(turn: int, ip: str):
            await asyncio.sleep(2.5 * turn)     # a dead first address must not use up the time limit
            try:
                return ip, *await asyncio.wait_for(asyncio.open_connection(ip, port, limit=1 << 18), self.settings["probe_timeout"] + 10)
            except asyncio.TimeoutError:
                codes.add("timeout")
            except ConnectionRefusedError:
                codes.add("refused")
            except OSError:
                codes.add("no-route")
            return None

        tasks = [asyncio.create_task(dial(i, ip)) for i, ip in enumerate(usable[:4])]
        won = None
        try:
            for item in asyncio.as_completed(tasks):
                won = await item
                if won:
                    self._note(tool, host, port, won[0], "ok", started)
                    return won
        finally:
            for item in tasks:
                if item.done() and not item.cancelled() and item.result() and item.result() is not won:
                    item.result()[2].close()
                item.cancel()
        raise refuse(next(c for c in ("timeout", "refused", "no-route") if c in codes), "", usable[0])

    async def _client(self, tool: str, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        upstream = None
        try:
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 60)
            method, target, _ = head.split(b"\r\n", 1)[0].decode("latin-1").split(" ", 2)
            tunnel = method == "CONNECT"
            parts = urlsplit(f"//{target}" if tunnel else target)
            host, port = parts.hostname or "", parts.port or (443 if tunnel or parts.scheme == "https" else 80)
            started = time.monotonic()
            try:
                ip, up_reader, upstream = await self._connect(tool, host, port)
            except Refused as why:
                # Go and Scrapy both surface the reason phrase in their error text
                writer.write(f"HTTP/1.1 502 roozaneh-{why.code}\r\nX-Roozaneh: {why.code}\r\n"
                             f"Content-Length: 0\r\nConnection: close\r\n\r\n".encode())
                await writer.drain()
                return
            if tunnel:
                writer.write(b"HTTP/1.1 200 Connection established\r\n\r\n")
                await writer.drain()
                await self._relay(reader, up_reader, writer, upstream, tool, host, port, ip, started)
            else:
                await self._plain(head, parts, reader, up_reader, writer, upstream)
        except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError, ValueError, OSError):
            pass
        finally:
            for side in (writer, upstream):
                if side is not None:
                    side.close()

    async def _plain(self, head: bytes, parts, reader, up_reader, writer, upstream) -> None:
        """One request per connection, so a reused socket can never change host."""
        lines = head.rstrip(b"\r\n").split(b"\r\n")
        method, _, version = lines[0].split(b" ", 2)
        path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
        kept, length = [], 0
        for line in lines[1:]:
            name = line.split(b":", 1)[0].strip().lower()
            if name == b"content-length":
                length = int(line.split(b":", 1)[1])
            if name not in (b"proxy-connection", b"proxy-authorization", b"connection", b"keep-alive"):
                kept.append(line)
        upstream.write(b"\r\n".join([b" ".join((method, path.encode("latin-1", "replace"), version)), *kept,
                                     b"Connection: close", b"", b""]))
        if length:
            upstream.write(await reader.readexactly(length))
        await upstream.drain()
        reply = await asyncio.wait_for(up_reader.readuntil(b"\r\n\r\n"), IDLE)
        rows = [r for r in reply.rstrip(b"\r\n").split(b"\r\n") if r.split(b":", 1)[0].strip().lower() not in (b"connection", b"keep-alive")]
        writer.write(b"\r\n".join([*rows, b"Connection: close", b"", b""]))
        while data := await asyncio.wait_for(up_reader.read(1 << 16), IDLE):
            writer.write(data)
            await writer.drain()

    async def _relay(self, reader, up_reader, writer, upstream, tool, host, port, ip, started) -> None:
        received = 0

        async def pump(source, target, down: bool) -> None:
            nonlocal received
            while data := await asyncio.wait_for(source.read(1 << 16), IDLE):
                received += len(data) if down else 0
                target.write(data)
                await target.drain()

        up = asyncio.create_task(pump(reader, upstream, False))
        down = asyncio.create_task(pump(up_reader, writer, True))
        try:
            await asyncio.wait({up, down}, return_when=asyncio.FIRST_COMPLETED)
            if down.done() and not received:
                # closed right after the client named the host: typical of SNI filtering
                self._note(tool, host, port, ip, "tls-cut", started)
        finally:
            for task in (up, down):
                task.cancel()
            await asyncio.gather(up, down, return_exceptions=True)

    async def close(self) -> None:
        for server in self.servers:
            server.close()
