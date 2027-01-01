"""Command line: python -m rozaneh serve | init | doctor"""

from __future__ import annotations

import argparse
import asyncio
import ctypes
import fcntl
import json
import os
import resource
import signal
import sys

from . import config


def _die_with_parent() -> None:
    """The web server starts this process; never outlive it."""
    if os.environ.get("ROZANEH_CHILD") == "1" and sys.platform == "linux":
        ctypes.CDLL(None).prctl(1, signal.SIGTERM)  # PR_SET_PDEATHSIG


def _options():
    from .engine import Options

    return Options(data_dir=config.data_dir(), runtime=config.runtime_dir())


async def _serve(port: int) -> None:
    from .engine import Engine
    from .server import make_server, token_for

    # Hundreds of short connections are open at once while sites are verified.
    _, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
    resource.setrlimit(resource.RLIMIT_NOFILE, (min(8192, hard) if hard > 0 else 8192, hard))
    options = _options()
    options.data_dir.mkdir(parents=True, exist_ok=True)
    # One engine per database. The lock disappears with the process.
    lock = open(options.data_dir / "engine.lock", "w")  # noqa: SIM115 - held for life
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        raise SystemExit("another engine is already using this database") from None
    engine = Engine(options)
    loop = asyncio.get_running_loop()
    done = asyncio.Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, done.set)
    server = make_server(engine, loop, port, token_for(options.data_dir))
    await engine.start()
    print(f"rozaneh engine on http://127.0.0.1:{port}", flush=True)
    await done.wait()
    server.shutdown()
    await engine.stop()


def main() -> int:
    parser = argparse.ArgumentParser(prog="rozaneh")
    commands = parser.add_subparsers(dest="command", required=True)
    serve = commands.add_parser("serve", help="run the engine")
    serve.add_argument("--port", type=int, default=int(os.environ.get("ROZANEH_ENGINE_PORT", "8765")))
    commands.add_parser("init", help="create the database and the tag automaton")
    commands.add_parser("doctor", help="show what is installed and the network state")
    args = parser.parse_args()

    if args.command == "serve":
        _die_with_parent()
        asyncio.run(_serve(args.port))
        return 0

    from .engine import Engine

    async def once() -> dict:
        engine = Engine(_options())
        if args.command == "init":
            await asyncio.to_thread(engine._load_tagger)
        else:
            await engine.guard.probe()
        status = engine.status()
        await engine.stop()
        return status

    status = asyncio.run(once())
    keys = ("counts", "dictionary", "tools") if args.command == "init" else (
        "guard", "counts", "tools", "resolvers", "refused_dns")
    print(json.dumps({k: status[k] for k in keys}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
