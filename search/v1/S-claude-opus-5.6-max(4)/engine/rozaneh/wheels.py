"""Offline install of the bundled wheels, without pip.

Ubuntu ships python3 without pip or venv, so the two small compiled packages
are unpacked from ``engine/wheels`` into the data folder on first start. If the
packages are already importable (offline bundle), nothing happens.
"""

from __future__ import annotations

import importlib.util
import sys
import zipfile
from pathlib import Path

FOLDER = Path(__file__).resolve().parents[1] / "wheels"
NEEDED = ("ahocorasick", "selectolax")


def ensure(data: Path) -> None:
    if all(importlib.util.find_spec(name) for name in NEEDED):
        return
    tag = f"cp{sys.version_info.major}{sys.version_info.minor}"
    target = data / f"python-{tag}"
    wheels = [path for path in FOLDER.glob("*.whl") if f"-{tag}-" in path.name or "-py3-none-" in path.name]
    if not wheels:
        raise SystemExit(f"no bundled wheels for Python {sys.version_info.major}.{sys.version_info.minor}")
    if not (target / ".done").exists():
        target.mkdir(parents=True, exist_ok=True)
        for wheel in wheels:
            with zipfile.ZipFile(wheel) as archive:
                archive.extractall(target)
        (target / ".done").touch()
    sys.path.insert(0, str(target))
    importlib.invalidate_caches()
