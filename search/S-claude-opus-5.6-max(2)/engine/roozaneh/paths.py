"""Where everything lives. Override with ROOZANEH_HOME / _DATA / _RUNTIME."""
import os
from pathlib import Path

PKG = Path(__file__).resolve().parent
SEED = PKG.parent / "seed"

HOME = Path(os.environ.get("ROOZANEH_HOME") or Path.home() / ".local/share/roozaneh")
RUNTIME = Path(os.environ.get("ROOZANEH_RUNTIME") or HOME / "runtime")
DATA = Path(os.environ.get("ROOZANEH_DATA") or HOME / "data")

RUN = DATA / "run"          # volatile state, never part of the database
CACHE = DATA / "cache"      # the compiled dictionary automaton, tool configs
DB = DATA / "roozaneh.db"
SETTINGS = DATA / "settings.json"
STATE = RUN / "state.json"
EGRESS = RUN / "egress.jsonl"

BIN = RUNTIME / "bin"
BROWSERS = RUNTIME / "browsers"


def ensure() -> None:
    for folder in (DATA, RUN, CACHE):
        folder.mkdir(parents=True, exist_ok=True)


def chromium() -> str | None:
    """The bundled Chromium binary, whichever flavour the bundle shipped."""
    for pattern in ("chromium_headless_shell-*/*/chrome-headless-shell",
                    "chromium_headless_shell-*/*/headless_shell",
                    "chromium-*/*/chrome"):
        found = sorted(BROWSERS.glob(pattern))
        if found:
            return str(found[-1])
    return None
