"""Network facts: Iranian ranges, the filtering range, foreign services, DNS."""
import bisect
import ipaddress
import re
from functools import lru_cache
from pathlib import Path

from . import paths

# National filtering answers. The /24 is the user's rule; CheckFiltering (MIT)
# lists .34/.35/.36, and OONI's Iran fingerprints add the IPv6 form d0::11.
FILTER_NET = ipaddress.ip_network("10.10.34.0/24")
FILTER_V6 = ipaddress.ip_address("d0::11")

# Reserved names (RFC 2606/6761). They never enter the real database.
RESERVED_TLDS = {"test", "example", "invalid", "localhost", "local", "internal", "arpa", "onion"}

_HOST = re.compile(r"^(?!-)[a-z0-9_-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$")


def clean_host(host: str) -> str:
    """Lower-case, punycode, without a leading www. '' when it is not a host."""
    host = (host or "").strip().strip(".").lower()
    if host.startswith("www.") and host.count(".") >= 2:
        host = host[4:]
    try:
        host = host.encode("idna").decode() if not host.isascii() else host
    except UnicodeError:
        return ""
    if parse_ip(host):
        return host
    return host if len(host) <= 253 and _HOST.match(host) else ""


def parse_ip(value: str):
    try:
        return ipaddress.ip_address(value.strip("[]"))
    except ValueError:
        return None


def is_filter_ip(value: str) -> bool:
    ip = parse_ip(value)
    return bool(ip) and (ip == FILTER_V6 or (ip.version == 4 and ip in FILTER_NET))


def is_private(value: str) -> bool:
    ip = parse_ip(value)
    return bool(ip) and (ip.is_private or ip.is_loopback or ip.is_link_local
                         or ip.is_multicast or ip.is_unspecified)


@lru_cache(maxsize=1)
def _iran_ranges() -> tuple[list[int], list[int]]:
    starts, ends = [], []
    for line in (paths.SEED / "ir-cidr.txt").read_text().splitlines():
        if line and not line.startswith("#"):
            net = ipaddress.ip_network(line)
            starts.append(int(net.network_address))
            ends.append(int(net.broadcast_address))
    return starts, ends


def is_iranian(value: str) -> bool:
    ip = parse_ip(value)
    if not ip or ip.version != 4:
        return False
    starts, ends = _iran_ranges()
    i = bisect.bisect_right(starts, int(ip)) - 1
    return i >= 0 and int(ip) <= ends[i]


@lru_cache(maxsize=1)
def _foreign() -> frozenset[str]:
    lines = (paths.PKG / "foreign-services.txt").read_text().splitlines()
    return frozenset(x.strip() for x in lines if x.strip() and not x.startswith("#"))


def is_foreign_service(host: str) -> bool:
    parts = host.lower().rstrip(".").split(".")
    return any(".".join(parts[i:]) in _foreign() for i in range(len(parts)))


def is_reserved(host: str) -> bool:
    if parse_ip(host):
        return is_private(host)
    return host.rsplit(".", 1)[-1] in RESERVED_TLDS or "." not in host


def _system_resolvers() -> list[str]:
    found: list[str] = []
    for file in ("/etc/resolv.conf", "/run/systemd/resolve/resolv.conf"):
        try:
            text = Path(file).read_text()
        except OSError:
            continue
        found += re.findall(r"^\s*nameserver\s+(\S+)", text, re.M)
    # 127.0.0.53 is only systemd's stub; its real upstreams are in the 2nd file.
    real = [ip for ip in found if ip != "127.0.0.53"]
    return list(dict.fromkeys(real or found))


def split_server(server: str) -> tuple[str, int]:
    if server.count(":") == 1:
        ip, port = server.split(":")
        return ip, int(port)
    return server, 53


def load_resolvers(settings: dict) -> tuple[list[dict], list[dict]]:
    """(accepted, rejected). A resolver must be Iranian, private or loopback."""
    wanted = [(s, "settings") for s in settings["resolvers"]]
    if settings["use_system_resolvers"]:
        wanted += [(s, "system") for s in _system_resolvers()]
    accepted, rejected, seen = [], [], set()
    for server, origin in wanted:
        ip, port = split_server(server.strip())
        if (ip, port) in seen or not parse_ip(ip):
            continue
        seen.add((ip, port))
        entry = {"server": f"{ip}:{port}" if ":" not in ip else f"[{ip}]:{port}",
                 "ip": ip, "port": port, "origin": origin}
        (accepted if is_private(ip) or is_iranian(ip) else rejected).append(entry)
    return accepted, rejected
