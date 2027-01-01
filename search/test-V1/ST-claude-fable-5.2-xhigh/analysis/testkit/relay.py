#!/usr/bin/env python3
"""Tiny TCP<->unix relay so a Postgres-backed implementation can reach its database from inside the
isolated network namespace.  usage: relay.py tcp:HOST:PORT|unix:PATH  tcp:HOST:PORT|unix:PATH"""
import asyncio
import os
import sys


async def pipe(r, w):
    try:
        while data := await r.read(65536):
            w.write(data)
            await w.drain()
    except Exception:
        pass
    finally:
        try:
            w.close()
        except Exception:
            pass


def opener(spec):
    kind, _, rest = spec.partition(":")
    if kind == "unix":
        return lambda: asyncio.open_unix_connection(rest)
    host, port = rest.rsplit(":", 1)
    return lambda: asyncio.open_connection(host, int(port))


async def main(listen, target):
    connect = opener(target)

    async def handle(r, w):
        try:
            r2, w2 = await connect()
        except Exception:
            w.close()
            return
        await asyncio.gather(pipe(r, w2), pipe(r2, w))
    kind, _, rest = listen.partition(":")
    if kind == "unix":
        if os.path.exists(rest):
            os.unlink(rest)
        server = await asyncio.start_unix_server(handle, rest)
    else:
        host, port = rest.rsplit(":", 1)
        server = await asyncio.start_server(handle, host, int(port))
    async with server:
        await server.serve_forever()

asyncio.run(main(sys.argv[1], sys.argv[2]))
