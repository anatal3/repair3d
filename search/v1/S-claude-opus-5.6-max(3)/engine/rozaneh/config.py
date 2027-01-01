"""Paths, defaults and the settings a user may change."""

from __future__ import annotations

import ipaddress
import json
import os
from pathlib import Path

ENGINE_DIR = Path(__file__).resolve().parents[1]
APP_DIR = ENGINE_DIR.parent
USER_DIR = Path.home() / ".local" / "share" / "rozaneh"
CONFIG_DIR = ENGINE_DIR / "config"
SEED_DIR = ENGINE_DIR / "seed"
REPORT_DIR = ENGINE_DIR / "reports"

BERTINA_URL = "https://search.bertina.ir/search?q={query}"

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/140.0 Safari/537.36 Rozaneh/1.0 (personal search)"
)

# Resolvers everybody knows to be outside Iran. They are never used, even when
# the operating system is configured with one of them.
FOREIGN_DNS = {
    "8.8.8.8", "8.8.4.4", "1.1.1.1", "1.0.0.1", "1.1.1.2", "1.1.1.3",
    "9.9.9.9", "149.112.112.112", "208.67.222.222", "208.67.220.220",
    "4.2.2.1", "4.2.2.2", "4.2.2.3", "4.2.2.4", "94.140.14.14", "94.140.15.15",
    "76.76.2.0", "76.76.10.0", "185.228.168.9", "185.228.169.9", "8.26.56.26",
    "8.20.247.20", "64.6.64.6", "64.6.65.6", "77.88.8.8", "77.88.8.1",
    "223.5.5.5", "223.6.6.6", "119.29.29.29", "114.114.114.114",
    "2001:4860:4860::8888", "2001:4860:4860::8844", "2606:4700:4700::1111",
    "2606:4700:4700::1001", "2620:fe::fe", "2620:fe::9",
}

# key: (default, minimum, maximum). Booleans have no range.
SETTINGS: dict[str, tuple] = {
    "max_depth": (8, 1, 30),
    "max_pages_per_search": (3000, 10, 100000),
    "max_pages_per_site": (400, 5, 20000),
    "stop_after_hits": (25, 1, 1000),
    "per_host_per_second": (1, 1, 10),
    "wave_size": (40, 4, 200),
    "quick_timeout_s": (12, 3, 60),
    "long_timeout_s": (75, 15, 300),
    "browser_timeout_s": (90, 15, 300),
    "slow_ms": (8000, 1000, 60000),
    "max_page_mb": (48, 1, 128),
    "respect_robots": (True,),
    "auto_verify": (True,),
}

# Re-check delay in minutes after each consecutive failure (idea: uptime-kuma's
# retry interval, stretched out so that a dead host is never forgotten).
RECHECK_AFTER_FAILURE_MIN = [15, 30, 60, 180, 360, 720]
RECHECK_WORKING_MIN = 720
RECHECK_UNKNOWN_MIN = 360
RECHECK_FILTERED_MIN = 1440


def data_dir() -> Path:
    env = os.environ.get("ROZANEH_DATA")
    return Path(env) if env else USER_DIR / "data"


def runtime_dir() -> Path:
    """Folder with the bundled tools (bin/, chromium/, python/)."""
    env = os.environ.get("ROZANEH_RUNTIME")
    candidates = [Path(env)] if env else []
    candidates += [APP_DIR / "runtime", USER_DIR / "runtime"]
    for candidate in candidates:
        if (candidate / "bin").is_dir():
            return candidate
    return candidates[0]


def load_json(name: str):
    return json.loads((CONFIG_DIR / name).read_text(encoding="utf-8"))


def blocked_suffixes() -> dict[str, str]:
    """host suffix -> category, from config/blocked_hosts.txt."""
    out: dict[str, str] = {}
    category = "other"
    for raw in (CONFIG_DIR / "blocked_hosts.txt").read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if line.startswith("["):
            category = line.strip("[]")
        elif line and not line.startswith("#"):
            out[line.lower()] = category
    return out


def parse_server(value: str) -> tuple[str, int]:
    """'1.2.3.4', '1.2.3.4:5353' or an IPv6 address -> (ip, port)."""
    value = value.strip()
    port = 53
    if value.count(":") == 1:
        value, _, tail = value.partition(":")
        port = int(tail)
    ipaddress.ip_address(value)
    return value, port


def system_resolvers() -> tuple[list[str], list[str]]:
    """Resolvers of the operating system, split into (usable, refused)."""
    usable: list[str] = []
    refused: list[str] = []
    for path in ("/run/systemd/resolve/resolv.conf", "/etc/resolv.conf"):
        try:
            text = Path(path).read_text(encoding="utf-8")
        except OSError:
            continue
        found = [
            line.split()[1]
            for line in text.splitlines()
            if line.startswith("nameserver") and len(line.split()) > 1
        ]
        for server in found:
            bucket = refused if server in FOREIGN_DNS else usable
            if server not in bucket:
                bucket.append(server)
        if found:
            break
    return usable, refused


def coerce_setting(key: str, value):
    """Validate one setting; raises ValueError with a Persian message."""
    if key not in SETTINGS:
        raise ValueError(f"تنظیم ناشناخته: {key}")
    spec = SETTINGS[key]
    if isinstance(spec[0], bool):
        return bool(value)
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ValueError("مقدار باید عدد باشد") from None
    if not spec[1] <= number <= spec[2]:
        raise ValueError(f"مقدار باید بین {spec[1]} و {spec[2]} باشد")
    return number
