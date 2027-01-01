"""Shutdown-Only Network Guard & Domestic DNS Resolver Sanitizer.

Hard rules enforced:
1. NEVER touch Google, foreign DNS (8.8.8.8, 1.1.1.1, 9.9.9.9, etc.), foreign CDNs, or update endpoints.
2. Explicitly build domestic + sanitized system DNS resolver lists for dnsx, httpx, katana, and dnspython.
3. Detect international connectivity via direct non-Google TCP probes (RIPE NCC / IANA / Wikimedia IPs).
4. If international connectivity is detected, return a hard warning and forbid recording anything to the real DB.
"""

from __future__ import annotations
import ipaddress
import socket
import time
from dataclasses import dataclass, asdict
from pathlib import Path

# Strictly forbidden foreign public DNS resolvers
FORBIDDEN_FOREIGN_DNS = {
    "8.8.8.8", "8.8.4.4",                     # Google
    "1.1.1.1", "1.0.0.1",                     # Cloudflare
    "9.9.9.9", "149.112.112.112",             # Quad9
    "208.67.222.222", "208.67.220.220",       # OpenDNS
    "4.2.2.1", "4.2.2.2", "4.2.2.3", "4.2.2.4", "4.2.2.5", "4.2.2.6",  # Level3
    "64.6.64.6", "64.6.65.6",                 # Verisign
    "94.140.14.14", "94.140.15.15",           # AdGuard
    "76.76.2.0", "76.76.10.0",                # ControlD
    "185.228.168.9", "185.228.169.9",         # CleanBrowsing
    "2001:4860:4860::8888", "2001:4860:4860::8844",
    "2606:4700:4700::1111", "2606:4700:4700::1001",
    "2620:fe::fe", "2620:fe::9",
}

# Known Iranian ISP censorship DNS sinkhole subnet (CheckFiltering / OONI)
IRAN_FILTERING_SUBNET = ipaddress.ip_network("10.10.34.0/24")

# Curated Iranian domestic DNS resolvers (TIC, Asiatech, 0-1, Shecan, Electro, Radar)
DEFAULT_DOMESTIC_RESOLVERS: list[dict[str, str]] = [
    {"ip": "217.218.127.127", "label": "زیرساخت ۱ (TIC)"},
    {"ip": "217.218.155.155", "label": "زیرساخت ۲ (TIC)"},
    {"ip": "185.98.113.113", "label": "آسیاتک ۱ (Asiatech)"},
    {"ip": "185.98.114.114", "label": "آسیاتک ۲ (Asiatech)"},
    {"ip": "45.9.252.80", "label": "صفر و یک ۱ (0-1)"},
    {"ip": "45.9.253.53", "label": "صفر و یک ۲ (0-1)"},
    {"ip": "178.22.122.100", "label": "شکن ۱ (Shecan)"},
    {"ip": "185.51.200.2", "label": "شکن ۲ (Shecan)"},
    {"ip": "78.157.42.100", "label": "الکترو ۱ (Electro)"},
    {"ip": "78.157.42.101", "label": "الکترو ۲ (Electro)"},
    {"ip": "10.202.10.10", "label": "رادار ۱ (Radar)"},
    {"ip": "10.202.10.11", "label": "رادار ۲ (Radar)"},
]

# Direct TCP sentinel endpoints outside Iran (Zero Google, Zero DNS lookup, Zero CDN/API)
INTERNATIONAL_TCP_SENTINELS: list[tuple[str, int, str]] = [
    ("193.0.6.139", 443, "RIPE-NCC-Amsterdam (TCP:443)"),
    ("192.0.43.7", 80, "IANA-Registry-Server (TCP:80)"),
    ("198.35.26.96", 443, "Wikimedia-Foundation (TCP:443)"),
]


@dataclass
class OutgoingProbeRecord:
    timestamp: str
    tool: str
    destination: str
    resolved_ip: str
    resolver_used: str
    purpose: str
    status: str
    latency_ms: int
    notes: str

    def to_dict(self) -> dict:
        return asdict(self)


def is_filtering_ip(ip_str: str) -> bool:
    """Return True if IP belongs to Iran's 10.10.34.0/24 censorship blackhole/blockpage range."""
    try:
        addr = ipaddress.ip_address(ip_str.strip())
        return isinstance(addr, ipaddress.IPv4Address) and (addr in IRAN_FILTERING_SUBNET)
    except ValueError:
        return False


def is_forbidden_foreign_dns(ip_str: str) -> bool:
    """Return True if IP is a known foreign public DNS resolver."""
    cleaned = ip_str.strip().lower()
    if cleaned in FORBIDDEN_FOREIGN_DNS:
        return True
    try:
        addr = ipaddress.ip_address(cleaned)
        return str(addr) in FORBIDDEN_FOREIGN_DNS
    except ValueError:
        return True  # Reject non-IP resolver strings


def get_sanitized_system_resolvers(resolv_conf_path: str = "/etc/resolv.conf") -> tuple[list[str], list[str]]:
    """Read system DNS resolvers from /etc/resolv.conf, rejecting foreign public DNS and 10.10.34.0/24."""
    accepted: list[str] = []
    rejected: list[str] = []
    path = Path(resolv_conf_path)
    if not path.exists():
        return accepted, rejected

    try:
        for raw_line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or not line.startswith("nameserver"):
                continue
            parts = line.split()
            if len(parts) < 2:
                continue
            candidate = parts[1].strip()
            if is_forbidden_foreign_dns(candidate) or is_filtering_ip(candidate):
                rejected.append(candidate)
            else:
                try:
                    ipaddress.ip_address(candidate)
                    if candidate not in accepted:
                        accepted.append(candidate)
                except ValueError:
                    rejected.append(candidate)
    except Exception:
        pass

    return accepted, rejected


def build_explicit_resolver_list(custom_resolvers: list[str] | None = None) -> dict:
    """Return the explicit list of domestic + sanitized system DNS resolvers for every tool."""
    sys_accepted, sys_rejected = get_sanitized_system_resolvers()
    ordered: list[str] = []

    if custom_resolvers:
        for r in custom_resolvers:
            r_clean = r.strip()
            if r_clean and not is_forbidden_foreign_dns(r_clean) and not is_filtering_ip(r_clean):
                try:
                    ipaddress.ip_address(r_clean)
                    if r_clean not in ordered:
                        ordered.append(r_clean)
                except ValueError:
                    pass

    for r in sys_accepted:
        if r not in ordered:
            ordered.append(r)

    for item in DEFAULT_DOMESTIC_RESOLVERS:
        ip = item["ip"]
        if ip not in ordered:
            ordered.append(ip)

    return {
        "resolvers": ordered,
        "system_accepted": sys_accepted,
        "system_rejected_foreign": sys_rejected,
    }


def write_resolvers_file(resolvers: list[str], target_file: Path) -> Path:
    """Write explicit `ip:53` resolver file consumed by `dnsx -r`, `httpx -r`, and `katana -r`."""
    target_file.parent.mkdir(parents=True, exist_ok=True)
    lines = []
    for r in resolvers:
        if ":" in r and not r.startswith("["):
            lines.append(r)
        else:
            lines.append(f"{r}:53")
    target_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return target_file


def check_international_connectivity(timeout_sec: float = 1.8) -> dict:
    """Detect if international internet is reachable WITHOUT touching Google or foreign DNS.

    If ANY international sentinel answers TCP handshake, international connectivity is LIVE,
    and the application MUST display a warning and record NOTHING to the real database.
    """
    probes: list[OutgoingProbeRecord] = []
    reachable_sentinels: list[str] = []

    for ip, port, label in INTERNATIONAL_TCP_SENTINELS:
        t0 = time.monotonic()
        ts = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        try:
            with socket.create_connection((ip, port), timeout=timeout_sec):
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                reachable_sentinels.append(f"{label} ({ip}:{port})")
                probes.append(
                    OutgoingProbeRecord(
                        timestamp=ts,
                        tool="socket.tcp_sentinel",
                        destination=f"{ip}:{port}",
                        resolved_ip=ip,
                        resolver_used="none (direct-ip)",
                        purpose=f"بررسی وضعیت قطعی بین‌الملل ({label})",
                        status="connected",
                        latency_ms=elapsed_ms,
                        notes="پاسخ TCP بین‌الملل دریافت شد — ثبت داده مسدود است.",
                    )
                )
                # One confirmed international TCP handshake is enough; stop immediately to minimize traffic
                break
        except Exception as exc:
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            probes.append(
                OutgoingProbeRecord(
                    timestamp=ts,
                    tool="socket.tcp_sentinel",
                    destination=f"{ip}:{port}",
                    resolved_ip=ip,
                    resolver_used="none (direct-ip)",
                    purpose=f"بررسی وضعیت قطعی بین‌الملل ({label})",
                    status="unreachable",
                    latency_ms=elapsed_ms,
                    notes=f"عدم دسترسی بین‌الملل ({type(exc).__name__})",
                )
            )

    international_live = len(reachable_sentinels) > 0
    return {
        "international_connected": international_live,
        "shutdown_confirmed": not international_live,
        "recording_allowed": not international_live,
        "reachable_sentinels": reachable_sentinels,
        "warning_fa": (
            "هشدار جدی: اتصال اینترنت بین‌الملل برقرار است! "
            "این موتور جستجو هیچ حالت عادی یا آزمایشی ندارد و صرفاً ویژهٔ زمان قطعی بین‌الملل (شبکه ملی اطلاعات) است. "
            "هیچ نتیجه، بررسی یا خزشی در پایگاه‌داده ثبت نمی‌شود."
            if international_live
            else ""
        ),
        "probes": [p.to_dict() for p in probes],
    }
