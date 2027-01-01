"""python -m peyda init | serve | net | browser-check"""
from __future__ import annotations

import argparse
import fcntl
import signal
import sys
import threading

from . import config


def init() -> None:
    from .seed import install
    from .tagger import Tagger

    home = config.home()
    home.mkdir(parents=True, exist_ok=True)
    target = home / "peyda.db"
    known = target.exists()
    added = install(target)
    print(f"your database was kept; {added:,} new sites added" if known else
          f"initial database: {added:,} sites, all unverified")
    print(f"tag dictionary: {len(Tagger(home)):,} phrases")


def serve(port: int) -> None:
    from .engine import Engine
    from .server import make_server

    home = config.home()
    home.mkdir(parents=True, exist_ok=True)
    lock = open(home / "engine.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        sys.exit("the engine is already running")
    if not (home / "peyda.db").exists():
        init()
    engine = Engine(home)
    engine.start()
    server = make_server(engine, port)
    signal.signal(signal.SIGTERM, lambda *_: threading.Thread(target=server.shutdown).start())
    print(f"engine on http://127.0.0.1:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    engine.stop()


def net() -> None:
    """Show what the gate sees, without starting anything else."""
    import asyncio
    import tempfile
    from pathlib import Path

    from .netgate import Gate
    from .resolver import Resolver, system_resolvers

    async def look() -> None:
        servers = [*system_resolvers()[0], *config.DOMESTIC_RESOLVERS]
        gate = Gate(Path(tempfile.mkdtemp()) / "gate.json", Resolver(servers))
        print(await gate.check())
        print("foreign hosts that answered:", gate.foreign_ok or "none")
        print("domestic hosts that answered:", gate.domestic_ok or "none")

    asyncio.run(look())


def browser_check() -> None:
    """Does the bundled Chromium start on this system? Opens no address."""
    import asyncio
    import os

    from playwright.async_api import async_playwright

    from .browser import LAUNCH_ARGS, launch_env, sandbox_allowed

    async def look() -> None:
        os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", str(config.runtime() / "browsers"))
        async with async_playwright() as p:
            browser = await p.chromium.launch(args=LAUNCH_ARGS, env=launch_env(), chromium_sandbox=sandbox_allowed())
            page = await browser.new_page()
            await page.set_content("<p>سلام</p>")
            print("Chromium", browser.version, "with" if sandbox_allowed() else "without", "its own sandbox")
            await browser.close()

    asyncio.run(look())


def main() -> None:
    args = argparse.ArgumentParser(prog="peyda")
    args.add_argument("command", choices=["init", "serve", "net", "browser-check"])
    args.add_argument("--port", type=int, default=7717)
    options = args.parse_args()
    if options.command == "init":
        init()
    elif options.command == "net":
        net()
    elif options.command == "browser-check":
        browser_check()
    else:
        serve(options.port)


if __name__ == "__main__":
    main()
