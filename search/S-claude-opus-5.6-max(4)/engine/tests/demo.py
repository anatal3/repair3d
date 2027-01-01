"""Interface demo on the mock network, for looking at the real screens.

    sudo unshare --net ...   (see run.sh for the network setup)
    python engine/tests/demo.py /tmp/demo.sock

Data goes to a temporary folder that is removed at exit. Point the web server at
the socket with ROZANEH_SOCKET=/tmp/demo.sock.
"""

from __future__ import annotations

import asyncio
import os
import shutil
import sys
import tempfile
import threading
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))

from rozaneh import wheels  # noqa: E402

TEMP = Path(tempfile.mkdtemp(prefix="rozaneh-demo-"))
wheels.ensure(TEMP)

from mockworld import SITES, World  # noqa: E402
from rozaneh.api import serve  # noqa: E402
from rozaneh.engine import ROOT, Engine  # noqa: E402

RUNTIME = Path(os.environ.get("ROZANEH_RUNTIME") or ROOT / ".runtime")


async def main() -> None:
    world = World()
    servers = world.start()
    engine = Engine(
        TEMP / "data", seed=None, runtime=RUNTIME, allow_loopback=True, bertina="https://bertina.ir/search?q={query}",
        overrides={"resolvers": servers, "use_system_resolver": False, "fast_timeout": 3, "long_timeout": 11,
                   "browser_timeout": 14, "slow_ms": 3000},
    )
    for name in SITES:
        engine.store.add_site(f"https://{name}.ir/", "test", 100)
    engine.add_sources("https://directory.ir/", "directory")
    server = serve(engine, Path(sys.argv[1]))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    await engine.run()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
    finally:
        shutil.rmtree(TEMP, ignore_errors=True)
