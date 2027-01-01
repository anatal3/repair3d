"""The single way out.

httpx, katana, the crawler and Chromium are all started with a proxy on
127.0.0.1 that is served here. That gives four guarantees none of the tools can
give alone: names are resolved by domestic resolvers only (Chromium included),
nothing leaves unless a shutdown is confirmed, foreign services on the block
list are refused even when a page asks for them, and every connection is logged.

Written here because existing proxies would still need all of this logic as a
plug-in in another process, cut off from the resolver cache and the gate. TLS is
passed through untouched; this proxy never sees decrypted traffic.
"""
from __future__ import annotations

import asyncio
import time
from collections import deque
from typing import Callable
from urllib.parse import urlsplit

from . import config
from .classify import is_filter_ip
from .db import Database, GateClosed, now
from .resolver import Resolver, in_iran, is_private

TOOLS = ("httpx", "katana", "browser", "crawler")
LINGER = 120  # seconds the other direction may go on after one side has finished
_HOP = {b"proxy-connection", b"proxy-authorization", b"connection", b"keep-alive"}


class Refused(Exception):
    def __init__(self, code: str, status: int = 502):
        super().__init__(code)
        self.code, self.status = code, status


class Egress:
    def __init__(self, resolver: Resolver, gate: Callable[[], str], allow_private: bool = False):
        self.resolver = resolver
        self.gate = gate
        self.allow_private = allow_private  # only the test harness passes True
        self.private_hosts: set[str] = set()  # hosts the user added by hand
        self.targets: set[str] = set()  # hosts being opened on purpose, not page assets
        self.ports: dict[str, int] = {}
        self.recent: deque[dict] = deque(maxlen=400)
        self.last_ip: dict[str, str] = {}
        self.last_refusal: dict[str, str] = {}  # host -> why the last attempt never got out
        self._totals: dict[tuple, list[int]] = {}
        self._servers: list[asyncio.Server] = []
        self._open: set[asyncio.Task] = set()  # asyncio itself keeps only weak references

    # -- life cycle -------------------------------------------------------
    async def start(self) -> None:
        for tool in TOOLS:
            server = await asyncio.start_server(
                lambda r, w, t=tool: self._serve(t, r, w), "127.0.0.1", 0, limit=1 << 18)
            self.ports[tool] = server.sockets[0].getsockname()[1]
            self._servers.append(server)

    def url(self, tool: str) -> str:
        return f"http://127.0.0.1:{self.ports[tool]}"

    async def stop(self) -> None:
        for server in self._servers:
            server.close()
        for task in list(self._open):
            task.cancel()

    # -- log --------------------------------------------------------------
    def note(self, tool: str, host: str, ip: str, port: int, outcome: str, size: int = 0, *,
             count: int = 1, quiet: bool = False) -> None:
        """``quiet`` entries (DNS questions) are counted but kept out of the recent list."""
        stamp = now()
        if not quiet:
            self.recent.append({
                "at": stamp, "tool": tool, "host": host, "ip": ip, "port": port, "outcome": outcome,
                "bytes": size, "where": "local" if is_private(ip) else "iran" if in_iran(ip) else "foreign" if ip else "",
            })
        row = self._totals.setdefault((tool, host, ip, port, outcome), [0, 0, stamp, stamp])
        row[0] += count
        row[1] += size
        row[3] = stamp

    def flush(self, db: Database) -> None:
        """Totals reach the database only while recording is allowed."""
        if not self._totals:
            return
        totals, self._totals = self._totals, {}
        try:
            with db.write() as c:
                c.executemany(
                    "INSERT INTO egress(tool,host,ip,port,outcome,hits,bytes,first_at,last_at) VALUES(?,?,?,?,?,?,?,?,?) "
                    "ON CONFLICT DO UPDATE SET hits=hits+excluded.hits, bytes=bytes+excluded.bytes, last_at=excluded.last_at",
                    [(*key, *row) for key, row in totals.items()])
        except GateClosed:
            pass  # recorded nowhere, as required

    def forget(self, hosts: list[str]) -> None:
        """Start a check with no memory of earlier attempts."""
        for host in hosts:
            self.last_ip.pop(host, None)
            self.last_refusal.pop(host, None)

    # -- policy -----------------------------------------------------------
    def _check_policy(self, host: str) -> None:
        if self.gate() != "shutdown":
            raise Refused("gate-closed", 503)
        name = host.lower().rstrip(".")
        if "." not in name and ":" not in name:  # katana asks its proxy for "http://burpsuite" to identify it
            raise Refused("incomplete-name", 400)
        if any(name == s or name.endswith("." + s) for s in config.BLOCKED_SUFFIXES):
            raise Refused("blocked-foreign-service", 403)

    async def _dial(self, tool: str, host: str, port: int):
        self._check_policy(host)
        answer = await self.resolver.lookup(host)
        if answer.all_filtered:
            raise Refused("dns-filtered")
        if not answer.ips:
            raise Refused("dns-no-answer")
        ips = [ip for ip in answer.ips if not is_filter_ip(ip)]
        if not self.allow_private and host not in self.private_hosts:
            ips = [ip for ip in ips if not is_private(ip)]
            if not ips:
                raise Refused("private-address", 403)
        if tool == "browser" and host not in self.targets and not self.allow_private:
            ips = [ip for ip in ips if in_iran(ip) or is_private(ip)]
            if not ips:
                raise Refused("foreign-asset", 403)
        for patience in (8, 25):
            for ip in ips:
                try:
                    reader, writer = await asyncio.wait_for(
                        asyncio.open_connection(ip, port, limit=1 << 18), patience)
                    self.last_ip[host] = ip
                    return reader, writer, ip
                except ConnectionRefusedError:
                    self.note(tool, host, ip, port, "refused")
                except (OSError, asyncio.TimeoutError):
                    self.note(tool, host, ip, port, "no answer")
        raise Refused("connect-failed")

    # -- proxying ---------------------------------------------------------
    async def _serve(self, tool: str, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        up = None
        host, port, ip = "", 0, ""
        task = asyncio.current_task()
        self._open.add(task)
        try:
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 60)
            line, *headers = head[:-4].split(b"\r\n")
            method, target, version = line.split(b" ", 2)
            tunnel = method == b"CONNECT"
            parts = urlsplit(("//" if tunnel else "") + target.decode("latin-1"))
            host, port = (parts.hostname or "").lower(), parts.port or (443 if tunnel else 80)
            if not host:
                raise Refused("bad-request", 400)
            up_reader, up, ip = await self._dial(tool, host, port)
            size = 0
            if tunnel:
                writer.write(b"HTTP/1.1 200 Connection established\r\n\r\n")
                await writer.drain()
                size = await self._tunnel(reader, up, up_reader, writer)
            else:
                path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
                kept = [h for h in headers if h.split(b":", 1)[0].strip().lower() not in _HOP]
                up.write(b"\r\n".join([b" ".join((method, path.encode("latin-1"), version)), *kept,
                                       b"Connection: close"]) + b"\r\n\r\n")
                await up.drain()
                sender = asyncio.create_task(self._pump(reader, up, close=False))
                size = await self._relay_response(up_reader, writer)
                sender.cancel()
            self.note(tool, host, ip, port, "connected", size)
        except Refused as refusal:
            self.note(tool, host, ip, port, refusal.code)
            self.last_refusal[host] = refusal.code
            await self._refuse(writer, refusal)
        except (OSError, ValueError, asyncio.TimeoutError, asyncio.IncompleteReadError, asyncio.LimitOverrunError):
            if ip:
                self.note(tool, host, ip, port, "broken off")
        finally:
            for stream in (up, writer):
                if stream is not None:
                    stream.close()
            self._open.discard(task)

    async def _tunnel(self, reader, up, up_reader, writer) -> int:
        """Both directions of an encrypted connection; returns the bytes received."""
        sending = asyncio.create_task(self._pump(reader, up))
        receiving = asyncio.create_task(self._pump(up_reader, writer))
        try:
            _, left = await asyncio.wait({sending, receiving}, return_when=asyncio.FIRST_COMPLETED)
            if left:
                await asyncio.wait(left, timeout=LINGER)
            return receiving.result() if receiving.done() and not receiving.cancelled() else 0
        finally:
            sending.cancel()
            receiving.cancel()

    @staticmethod
    async def _refuse(writer: asyncio.StreamWriter, refusal: Refused) -> None:
        body = refusal.code.encode()
        try:
            writer.write(b"HTTP/1.1 %d Peyda\r\nX-Peyda-Refused: %s\r\nContent-Type: text/plain\r\n"
                         b"Content-Length: %d\r\nConnection: close\r\n\r\n%s"
                         % (refusal.status, body, len(body), body))
            await writer.drain()
        except OSError:
            pass

    @staticmethod
    async def _pump(source: asyncio.StreamReader, sink: asyncio.StreamWriter, close: bool = True) -> int:
        size = 0
        try:
            while chunk := await source.read(1 << 16):
                sink.write(chunk)
                await sink.drain()
                size += len(chunk)
            if close and sink.can_write_eof():
                sink.write_eof()
        except OSError:
            sink.close()
        return size

    async def _relay_response(self, source: asyncio.StreamReader, sink: asyncio.StreamWriter) -> int:
        """Forward one plain-HTTP response, marking the connection as single use."""
        head = await source.readuntil(b"\r\n\r\n")
        line, *headers = head[:-4].split(b"\r\n")
        kept = [h for h in headers if h.split(b":", 1)[0].strip().lower() not in _HOP]
        sink.write(b"\r\n".join([line, *kept, b"Connection: close"]) + b"\r\n\r\n")
        await sink.drain()
        return len(head) + await self._pump(source, sink)


async def flush_loop(egress: Egress, db: Database, every: float = 10) -> None:
    while True:
        await asyncio.sleep(every)
        started = time.monotonic()
        await asyncio.to_thread(egress.flush, db)
        if time.monotonic() - started > 5:
            print("egress log is slow to write", flush=True)
