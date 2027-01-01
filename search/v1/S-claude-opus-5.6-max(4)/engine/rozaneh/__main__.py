"""python -m rozaneh --data DIR --socket PATH [--runtime DIR]"""

from __future__ import annotations

import argparse
import asyncio
import fcntl
import os
import sys
import threading
import traceback
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(prog="rozaneh")
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--socket", type=Path, required=True)
    parser.add_argument("--runtime", type=Path)
    parser.add_argument("--follow-parent", action="store_true", help="exit when stdin closes")
    args = parser.parse_args()

    from . import wheels

    wheels.ensure(args.data)
    from .api import serve
    from .engine import ROOT, Engine

    args.data.mkdir(parents=True, exist_ok=True)
    lock = open(args.data / "engine.lock", "w")  # noqa: SIM115 - held for the whole run
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print("another engine already uses this data folder", flush=True)
        sys.exit(3)

    engine = Engine(args.data, runtime=args.runtime or ROOT / ".runtime")
    server = serve(engine, args.socket)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print("engine ready on", args.socket, flush=True)

    if args.follow_parent:

        def wait_for_parent() -> None:
            while sys.stdin.buffer.read(1024):
                pass
            os._exit(0)

        threading.Thread(target=wait_for_parent, daemon=True).start()

    try:
        asyncio.run(engine.run())
    except KeyboardInterrupt:
        pass
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    main()
