"""Paths and tunables.

Everything that decides *where the program may connect* lives in this one file,
so it can be audited without reading the rest of the code.
"""
from __future__ import annotations

import os
from pathlib import Path

ENGINE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ENGINE_DIR / "data"


def home() -> Path:
    return Path(os.environ.get("PEYDA_HOME") or Path.home() / ".local/share/peyda")


def runtime() -> Path:
    return Path(os.environ.get("PEYDA_RUNTIME") or home() / "runtime")


def tool(name: str) -> str | None:
    path = runtime() / "bin" / name
    return str(path) if path.exists() else None


# ---------------------------------------------------------------- resolvers
# Domestic resolvers only. Sources: Mirava mirrors_list.yaml ("local" entries)
# and the DNS cards on iran.chabokan.net. A unit test asserts that every one of
# them is private or inside an Iranian range, so a foreign one cannot slip in.
DOMESTIC_RESOLVERS = [
    "217.218.127.127",  # Telecommunication Infrastructure Company
    "217.218.155.155",
    "178.22.122.100",  # Shecan
    "185.51.200.2",
    "78.157.42.100",  # Electro
    "185.98.113.113",  # Asiatech
    "45.9.252.80",
    "10.202.10.10",  # Radar
]

# ------------------------------------------------- international-link probe
# The only foreign hosts this program ever contacts, and only to decide whether
# it is allowed to run. TCP + TLS handshake with certificate validation; no HTTP
# request is sent. None of them is Google, a DNS service, a CDN or an API: these
# are project servers on their own addresses (checked while building).
FOREIGN_PROBES = [
    ("www.debian.org", ["128.31.0.62", "140.211.166.200"]),
    ("www.openbsd.org", ["199.185.178.80"]),
    ("www.postgresql.org", ["217.196.149.50", "72.32.157.230", "87.238.57.232"]),
    ("www.netfilter.org", ["92.243.20.29"]),
    ("www.vim.org", ["213.95.54.123"]),
]
# One foreign host may be whitelisted during a shutdown; two is connectivity.
FOREIGN_THRESHOLD = 2

# Used to tell "international link is down" from "this laptop is offline".
DOMESTIC_PROBES = [
    "www.aparat.com",
    "www.digikala.com",
    "www.irna.ir",
    "www.shaparak.ir",
    "divar.ir",
    "search.bertina.ir",
]

# ------------------------------------------------------------ never connect
# Refused by the local gateway whatever asks for them (page assets included).
BLOCKED_SUFFIXES = (
    "google.com", "googleapis.com", "gstatic.com", "googletagmanager.com",
    "google-analytics.com", "googlesyndication.com", "googleusercontent.com",
    "doubleclick.net", "youtube.com", "ytimg.com", "ggpht.com", "recaptcha.net",
    "gvt1.com", "gvt2.com", "cloudflare.com", "cloudflareinsights.com",
    "cloudflare-dns.com", "jsdelivr.net", "unpkg.com", "cdnjs.com",
    "bootstrapcdn.com", "jquery.com", "fontawesome.com", "typekit.net",
    "akamaihd.net", "fastly.net", "facebook.com", "facebook.net", "fbcdn.net",
    "twitter.com", "x.com", "instagram.com", "t.me", "telegram.org",
    "gravatar.com", "wp.com", "hotjar.com", "clarity.ms", "bing.com",
    "sentry.io", "dns.google", "quad9.net", "opendns.com", "publicsuffix.org",
    "projectdiscovery.io", "playwright.dev", "mozilla.org", "microsoft.com",
)

BERTINA = "https://search.bertina.ir/search?q={query}"

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/140.0.0.0 Safari/537.36 Peyda/1.0"
)

# ------------------------------------------------------------ user settings
DEFAULTS: dict = {
    # How far one deep search may go.
    "max_depth": 8,
    "max_pages": 3000,
    "max_pages_per_site": 400,
    "stop_after_sites": 5,
    # Politeness.
    "concurrency": 16,
    "per_host": 2,
    "delay": 0.5,
    "obey_robots": True,
    # Patience, in seconds.
    "slow_after": 8,
    "first_timeout": 20,
    "patient_timeout": 90,
    "browser_timeout": 120,
    # Background verification.
    "auto_verify": True,
    # Sources.
    "use_bertina": True,
    "resolvers": DOMESTIC_RESOLVERS,
    "use_system_resolver": True,
}

LIMITS = {
    "max_depth": (1, 50),
    "max_pages": (10, 200_000),
    "max_pages_per_site": (5, 50_000),
    "stop_after_sites": (1, 500),
    "concurrency": (1, 64),
    "per_host": (1, 8),
    "delay": (0, 30),
    "slow_after": (1, 120),
    "first_timeout": (5, 120),
    "patient_timeout": (20, 600),
    "browser_timeout": (20, 600),
}


def clean_settings(raw: dict) -> dict:
    """Keep known keys only and force every number into its safe range."""
    out: dict = {}
    for key, value in raw.items():
        if key not in DEFAULTS:
            continue
        default = DEFAULTS[key]
        if isinstance(default, bool):
            out[key] = bool(value)
        elif key in LIMITS:
            low, high = LIMITS[key]
            number = float(value)
            number = min(max(number, low), high)
            out[key] = number if isinstance(default, float) else int(number)
        elif key == "resolvers":
            out[key] = [str(v).strip() for v in value if str(v).strip()][:20]
    return out
