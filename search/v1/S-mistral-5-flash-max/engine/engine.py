#!/usr/bin/env python3
"""Jostar shutdown-only verification and deep-search engine.

Production network path prefers ProjectDiscovery httpx/dnsx/katana binaries from
the offline bundle.  The small pinned-http fallback exists so the isolated
loopback acceptance suite can run on a machine where those optional binaries
have not yet been provisioned; it is reported in /report and must not be
mistaken for a successful ProjectDiscovery run.
"""
from __future__ import annotations

import argparse
import gzip
import html as html_lib
import http.client
import ipaddress
import json
import os
import pickle
import re
import shutil
import socket
import ssl
import subprocess
import sys
import time
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import urljoin, urlsplit

try:
    from .config import Config, Policy, RateLimiter, canonicalize_url, host_of, is_loopback_host, normalize_persian
    from .store import Store, now
except ImportError:  # direct execution: python3 engine/engine.py
    from config import Config, Policy, RateLimiter, canonicalize_url, host_of, is_loopback_host, normalize_persian
    from store import Store, now

try:
    import httpx as python_httpx
except ImportError:
    python_httpx = None
try:
    import dns.resolver as dns_resolver
except ImportError:
    dns_resolver = None
try:
    import ahocorasick
except ImportError:
    ahocorasick = None
try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None
try:
    import trafilatura
except ImportError:
    trafilatura = None

FILTER_CIDR = ipaddress.ip_network("10.10.34.0/24")
FILTER_MARKERS = (
    "10.10.34.", "peyvandha.ir", "filtering page", "block page", "access denied by isp",
    "دسترسی به این سایت", "این سایت فیلتر", "صفحه فیلترینگ", "پیوندها به سایت‌های فیلترشده",
)
CAPTCHA_MARKERS = (
    "captcha", "recaptcha", "h-captcha", "cf-challenge", "challenge-platform",
    "verify you are human", "استفاده از کپچا", "کپچا", "ربات نیستم",
)
LOGIN_MARKERS = ("login required", "sign in to continue", "ورود به حساب", "لطفا وارد شوید")


@dataclass
class FetchResult:
    url: str
    status: int = 0
    headers: dict[str, str] = field(default_factory=dict)
    body: str = ""
    elapsed: float = 0.0
    resolver: str = ""
    ip: str = ""
    error: str = ""
    transport: str = ""

    @property
    def ok_transport(self) -> bool:
        return not self.error and self.status > 0


class Tooling:
    def __init__(self, config: Config, store: Store):
        self.config = config
        self.store = store

    def binary(self, name: str) -> str | None:
        candidate = Path(self.config.pd_bin_dir) / name
        if candidate.is_file() and os.access(candidate, os.X_OK):
            return str(candidate)
        return shutil.which(name)

    def environment(self) -> dict[str, str]:
        env = os.environ.copy()
        # Do not inherit a corporate/international proxy or PD cloud credentials.
        env.update({"NO_PROXY": "*", "no_proxy": "*", "PDCP_API_KEY": "", "PDCP_API_URL": "", "DISABLE_UPDATE_CHECK": "1"})
        for key in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"):
            env.pop(key, None)
        return env

    def run(self, args: list[str], timeout: float) -> subprocess.CompletedProcess[str] | None:
        try:
            return subprocess.run(args, capture_output=True, text=True, timeout=timeout + 5, env=self.environment(), check=False)
        except (OSError, subprocess.TimeoutExpired) as error:
            self.store.record_outgoing("tool", " ".join(args[:2]), "explicit", f"tool-error: {error}")
            return None

    def dnsx(self, host: str, resolver: str) -> list[str]:
        binary = self.binary("dnsx")
        if not binary:
            return []
        args = [binary, "-l", host, "-r", resolver, "-a", "-resp", "-j", "-retry", "2", "-timeout", "5s", "-duc", "-silent", "-nc"]
        completed = self.run(args, 8)
        if not completed or completed.returncode != 0:
            return []
        addresses: list[str] = []
        for line in completed.stdout.splitlines():
            try:
                item = json.loads(line)
                values = item.get("a", []) if isinstance(item, dict) else []
                if isinstance(values, str):
                    values = [values]
                addresses.extend(values)
            except json.JSONDecodeError:
                addresses.extend(re.findall(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", line))
        return list(dict.fromkeys(addresses))

    def pd_httpx(self, url: str, resolver: str) -> FetchResult | None:
        binary = self.binary("httpx")
        if not binary:
            return None
        args = [binary, "-u", url, "-r", resolver, "-timeout", str(max(1, int(self.config.timeout))), "-retries", str(self.config.retries), "-nf", "-fhr", "-j", "-irr", "-duc", "-silent", "-nc", "-no-stdin"]
        started = time.monotonic()
        completed = self.run(args, self.config.timeout * (self.config.retries + 1))
        if not completed:
            return None
        lines = [line for line in completed.stdout.splitlines() if line.strip().startswith("{")]
        if not lines:
            return FetchResult(url=url, elapsed=time.monotonic() - started, resolver=resolver, error=completed.stderr.strip() or "httpx returned no result", transport="projectdiscovery-httpx")
        try:
            item = json.loads(lines[-1])
        except json.JSONDecodeError:
            return FetchResult(url=url, elapsed=time.monotonic() - started, resolver=resolver, error="invalid httpx JSON", transport="projectdiscovery-httpx")
        body = item.get("body") or item.get("response-body") or item.get("response_body") or ""
        if isinstance(body, dict):
            body = json.dumps(body, ensure_ascii=False)
        status = int(item.get("status-code") or item.get("status_code") or 0)
        return FetchResult(url=item.get("final-url") or item.get("url") or url, status=status, headers=item.get("header") or {}, body=str(body), elapsed=float(item.get("time") or (time.monotonic() - started)), resolver=resolver, ip=item.get("ip") or "", transport="projectdiscovery-httpx")

    def katana(self, url: str, allowed_hosts: set[str]) -> list[str]:
        binary = self.binary("katana")
        if not binary or not allowed_hosts:
            return []
        # Scope is passed to katana itself, not applied only after a crawl.
        hosts = "|".join(re.escape(host) for host in sorted(allowed_hosts) if host)
        scope = rf"^https?://(www\.)?({hosts})(:\d+)?(/|$)"
        args = [binary, "-u", url, "-d", str(self.config.depth_limit), "-cs", scope, "-rl", "1", "-hrl", "1", "-rd", "1", "-c", "1", "-p", "1", "-duc", "-nc", "-silent", "-jsonl"]
        completed = self.run(args, min(120, self.config.timeout * 4))
        if not completed:
            return []
        self.store.record_outgoing("katana", url, "explicit-scoped-resolvers", f"exit-{completed.returncode}")
        links: list[str] = []
        for line in completed.stdout.splitlines():
            candidate = line.strip()
            try:
                item = json.loads(candidate)
                candidate = item.get("response", {}).get("url") or item.get("request", {}).get("endpoint") or ""
            except json.JSONDecodeError:
                pass
            if candidate.startswith("http"):
                links.append(candidate)
        return list(dict.fromkeys(links))


class PinnedHTTPConnection(http.client.HTTPConnection):
    def __init__(self, host: str, ip: str, port: int, timeout: float):
        super().__init__(host, port=port, timeout=timeout)
        self.pinned_ip = ip

    def connect(self) -> None:
        self.sock = socket.create_connection((self.pinned_ip, self.port), self.timeout)


class PinnedHTTPSConnection(http.client.HTTPSConnection):
    def __init__(self, host: str, ip: str, port: int, timeout: float):
        super().__init__(host, port=port, timeout=timeout, context=ssl.create_default_context())
        self.pinned_ip = ip

    def connect(self) -> None:
        raw = socket.create_connection((self.pinned_ip, self.port), self.timeout)
        self.sock = self._context.wrap_socket(raw, server_hostname=self.host)


class Network:
    def __init__(self, config: Config, store: Store, policy: Policy):
        self.config = config
        self.store = store
        self.policy = policy
        self.tools = Tooling(config, store)
        self.limiter = RateLimiter(config.rate_limit)
        self.resolver_index = 0

    def next_resolver(self) -> str:
        resolver = self.config.resolvers[self.resolver_index % max(1, len(self.config.resolvers))]
        self.resolver_index += 1
        return resolver or "127.0.0.53"

    def resolve(self, host: str, resolver: str) -> list[str]:
        try:
            ipaddress.ip_address(host)
            return [host]
        except ValueError:
            pass
        addresses = self.tools.dnsx(host, resolver)
        transport = "projectdiscovery-dnsx" if addresses else ""
        if not addresses and dns_resolver is not None:
            try:
                client = dns_resolver.Resolver(configure=False)
                client.nameservers = [resolver]
                client.lifetime = min(8.0, self.config.timeout)
                answer = client.resolve(host, "A", raise_on_no_answer=False)
                addresses = [item.to_text() for item in answer]
                transport = "dnspython-explicit-resolver"
            except Exception as error:
                self.store.record_outgoing("dns", host, resolver, f"error: {error}")
        # Never silently fall back to the OS resolver: the hard rule requires
        # an explicitly selected domestic/system resolver in every DNS tool.
        if addresses:
            self.store.record_outgoing("dns", host, resolver, "resolved", transport)
        return list(dict.fromkeys(addresses))

    def fetch(self, url: str, resolver: str | None = None, discovered_from: str | None = None, follow_redirects: bool = True) -> FetchResult:
        url = canonicalize_url(url)
        allowed, reason = self.policy.allow(url, discovered_from)
        if not allowed:
            self.store.record_outgoing("blocked", url, "none", reason)
            return FetchResult(url=url, error=reason, transport="policy")
        resolver = resolver or self.next_resolver()
        host = host_of(url)
        self.limiter.wait(host)
        addresses = self.resolve(host, resolver)
        if not addresses:
            result = FetchResult(url=url, resolver=resolver, error="dns-no-answer", transport="dns")
            self.store.record_outgoing("http", url, resolver, result.error)
            return result
        ip = addresses[0]
        if self._filtered_ip(ip):
            result = FetchResult(url=url, resolver=resolver, ip=ip, error="filtering-ip", transport="dns")
            self.store.record_outgoing("http", url, resolver, "filtered-ip", ip)
            return result

        # Prefer the maintained PD binary for non-loopback production probes.
        if not is_loopback_host(host):
            pd_result = self.tools.pd_httpx(url, resolver)
            if pd_result is not None:
                self.store.record_outgoing("http", url, resolver, str(pd_result.status) if pd_result.status else pd_result.error, pd_result.transport)
                return pd_result

        started = time.monotonic()
        try:
            if python_httpx is not None and is_loopback_host(host):
                # Loopback needs no DNS and is the isolated acceptance-test path.
                with python_httpx.Client(trust_env=False, follow_redirects=False, timeout=self.config.timeout) as client:
                    response = client.get(url, headers={"User-Agent": "Jostar/1.0 (public-content reader)"})
                result = FetchResult(url=url, status=response.status_code, headers=dict(response.headers), body=response.text[:4_000_000], elapsed=time.monotonic() - started, resolver="loopback", ip=ip, transport="python-httpx-loopback")
            else:
                if not self.config.allow_stdlib_fallback:
                    raise RuntimeError("offline bundle lacks httpx/dnsx; refusing unpinned fallback")
                result = self._pinned_request(url, ip, resolver)
                result.elapsed = time.monotonic() - started
            self.store.record_outgoing("http", url, resolver, str(result.status) if result.status else result.error, result.transport)
        except Exception as error:
            result = FetchResult(url=url, elapsed=time.monotonic() - started, resolver=resolver, ip=ip, error=str(error), transport="pinned-http-fallback")
            self.store.record_outgoing("http", url, resolver, f"error: {error}", result.transport)

        if follow_redirects and result.status in {301, 302, 303, 307, 308}:
            location = result.headers.get("location") or result.headers.get("Location")
            if location:
                target = canonicalize_url(urljoin(url, location))
                allowed, reason = self.policy.allow(target, url)
                if not allowed:
                    self.store.record_outgoing("blocked", target, resolver, f"redirect-{reason}")
                    return FetchResult(url=url, status=result.status, headers=result.headers, body=result.body, elapsed=result.elapsed, resolver=resolver, ip=ip, error=f"redirect-blocked:{reason}", transport=result.transport)
                redirected = self.fetch(target, resolver=resolver, discovered_from=url, follow_redirects=True)
                redirected.elapsed += result.elapsed
                return redirected
        return result

    def _pinned_request(self, url: str, ip: str, resolver: str) -> FetchResult:
        parts = urlsplit(url)
        host = parts.hostname or ""
        port = parts.port or (443 if parts.scheme == "https" else 80)
        connection = PinnedHTTPSConnection(host, ip, port, self.config.timeout) if parts.scheme == "https" else PinnedHTTPConnection(host, ip, port, self.config.timeout)
        path = (parts.path or "/") + (("?" + parts.query) if parts.query else "")
        connection.request("GET", path, headers={"Host": parts.netloc, "User-Agent": "Jostar/1.0 (public-content reader)", "Accept": "text/html,application/xhtml+xml", "Accept-Encoding": "gzip"})
        response = connection.getresponse()
        raw = response.read(4_000_000)
        if response.getheader("Content-Encoding", "").lower() == "gzip":
            raw = gzip.decompress(raw)
        charset = response.getheader("Content-Type", "").split("charset=")[-1] if "charset=" in response.getheader("Content-Type", "") else "utf-8"
        try:
            body = raw.decode(charset, errors="replace")
        except LookupError:
            body = raw.decode("utf-8", errors="replace")
        return FetchResult(url=url, status=response.status, headers={key.lower(): value for key, value in response.getheaders()}, body=body, resolver=resolver, ip=ip, transport="pinned-http-fallback")

    @staticmethod
    def _filtered_ip(ip: str) -> bool:
        try:
            return ipaddress.ip_address(ip) in FILTER_CIDR
        except ValueError:
            return False

    def headless(self, url: str) -> FetchResult:
        """Last resort only; no stealth, CAPTCHA solver, login or downloads."""
        started = time.monotonic()
        try:
            from playwright.sync_api import sync_playwright
            host = host_of(url)
            resolver = self.next_resolver()
            addresses = self.resolve(host, resolver)
            if not addresses:
                return FetchResult(url=url, error="headless-dns-failed", resolver=resolver, transport="playwright")
            args = ["--disable-background-networking", "--disable-component-update", "--no-first-run", "--disable-default-apps", f"--host-resolver-rules=MAP {host} {addresses[0]}", "--proxy-server=direct://"]
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(headless=True, executable_path=self.config.browser_path, args=args)
                context = browser.new_context(accept_downloads=False, java_script_enabled=True)
                page = context.new_page()
                def route_handler(route):
                    target = route.request.url
                    allowed, reason = self.policy.allow(target, url)
                    if allowed and (host_of(target) == host or is_loopback_host(host_of(target))):
                        self.store.record_outgoing("browser-asset", target, resolver, "allowed")
                        route.continue_()
                    else:
                        self.store.record_outgoing("blocked", target, resolver, f"browser-{reason}")
                        route.abort()
                page.route("**/*", route_handler)
                response = page.goto(url, wait_until="domcontentloaded", timeout=int(self.config.timeout * 1000))
                body = page.content()
                status = response.status if response else 0
                browser.close()
                result = FetchResult(url=url, status=status, body=body, elapsed=time.monotonic() - started, resolver=resolver, ip=addresses[0], transport="playwright-headless")
                self.store.record_outgoing("browser", url, resolver, str(status), result.transport)
                return result
        except Exception as error:
            result = FetchResult(url=url, elapsed=time.monotonic() - started, error=f"headless-unavailable: {error}", transport="playwright-headless")
            self.store.record_outgoing("browser", url, "explicit", result.error)
            return result


def html_text_and_links(html: str, base_url: str) -> tuple[str, str, list[str], list[tuple[str, str]]]:
    """Return visible text, title, absolute public links and section candidates."""
    if BeautifulSoup is not None:
        soup = BeautifulSoup(html, "html.parser")
        for element in soup(["script", "style", "noscript", "svg"]):
            element.decompose()
        title = soup.title.get_text(" ", strip=True) if soup.title else ""
        text = soup.get_text(" ", strip=True)
        if trafilatura is not None:
            try:
                extracted = trafilatura.extract(html, include_links=True, favor_recall=True)
                if extracted and len(extracted) > len(text) // 3:
                    text = extracted
            except Exception:
                pass
        links: list[str] = []
        for anchor in soup.find_all("a", href=True):
            absolute = canonicalize_url(urljoin(base_url, anchor["href"]))
            if absolute:
                links.append(absolute)
        sections: list[tuple[str, str]] = []
        for element in soup.find_all(["section", "article", "div", "main"]):
            identifier = element.get("id")
            if identifier:
                sections.append((identifier, element.get_text(" ", strip=True)))
        return text, title, list(dict.fromkeys(links)), sections
    # Standard-library fallback for a minimal offline Python installation.
    title_match = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
    title = html_lib.unescape(re.sub(r"<[^>]+>", "", title_match.group(1))).strip() if title_match else ""
    without_scripts = re.sub(r"<(script|style|noscript)\b.*?</\1>", " ", html, flags=re.I | re.S)
    text = html_lib.unescape(re.sub(r"<[^>]+>", " ", without_scripts))
    text = re.sub(r"\s+", " ", text).strip()
    links = []
    for href in re.findall(r"<a\b[^>]*href=[\"']([^\"']+)", html, re.I):
        absolute = canonicalize_url(urljoin(base_url, html_lib.unescape(href)))
        if absolute:
            links.append(absolute)
    sections = [(match.group(1), text) for match in re.finditer(r"<[^>]+id=[\"']([^\"']+)", html, re.I)]
    return text, title, list(dict.fromkeys(links)), sections


def classify_response(result: FetchResult, slow_threshold: float = 8.0) -> tuple[str, str, list[str]]:
    """Conservative classification; a false Unreachable is never preferred."""
    body = result.body or ""
    normalized = normalize_persian(body)
    raw_lower = body.lower()
    tags: list[str] = []
    ip_filtered = False
    try:
        ip_filtered = bool(result.ip and ipaddress.ip_address(result.ip) in FILTER_CIDR)
    except ValueError:
        pass
    injected_iframe = bool(re.search(r"<iframe[^>]+(?:10\.10\.34\.|peyvandha|filter)", body, re.I))
    if ip_filtered or injected_iframe or any(marker in raw_lower or normalize_persian(marker) in normalized for marker in FILTER_MARKERS):
        return "filtered", "filtering fingerprint or 10.10.34.0/24 address", tags
    if any(marker in raw_lower or normalize_persian(marker) in normalized for marker in CAPTCHA_MARKERS):
        return "unknown", "CAPTCHA/anti-bot challenge; content not readable", tags
    if any(marker in raw_lower or normalize_persian(marker) in normalized for marker in LOGIN_MARKERS) and len(body) < 20000:
        return "unknown", "login required; public content not readable", tags
    if result.error and not result.status:
        return "unreachable", result.error, tags
    if result.status in {401, 403, 429} or result.status >= 500:
        return "unknown", f"server responded HTTP {result.status}; content not readable", tags
    if not body.strip():
        return "unknown", f"HTTP {result.status} returned no readable content", tags
    if result.status >= 400 and len(re.sub(r"<[^>]+>", "", body).strip()) < 80:
        return "unknown", f"HTTP {result.status} error page", tags
    # Any readable own response, including partial HTML and missing assets, wins.
    if result.elapsed > slow_threshold:
        tags.append("slow")
    if "data-incomplete" in raw_lower or "broken-assets" in raw_lower:
        tags.append("incomplete")
    reason = f"readable public content (HTTP {result.status})"
    if tags:
        reason += "; " + ", ".join(tags)
    return "working", reason, tags


class Tagger:
    def __init__(self, config: Config):
        self.config = config
        self.automaton = None
        self.fallback_terms: dict[str, str] = {}
        self.mode = "unavailable"
        self._load()

    def _dictionary(self) -> dict[str, str]:
        terms: dict[str, str] = {}
        path = Path(self.config.dictionary_path)
        if not path.is_file():
            return terms
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            term, separator, tag = line.partition("|")
            term = normalize_persian(term)
            if term:
                terms[term] = (tag if separator else term).strip()
        return terms

    def _load(self) -> None:
        self.fallback_terms = self._dictionary()
        path = Path(self.config.automaton_path)
        if ahocorasick is not None and path.is_file():
            try:
                self.automaton = ahocorasick.load(str(path), pickle.loads)
                self.mode = "pyahocorasick-persisted"
                return
            except Exception:
                self.automaton = None
        if ahocorasick is not None and self.fallback_terms:
            self.automaton = ahocorasick.Automaton()
            for term, tag in self.fallback_terms.items():
                self.automaton.add_word(term, tag)
            self.automaton.make_automaton()
            self.mode = "pyahocorasick-memory"
        elif self.fallback_terms:
            self.mode = "substring-fallback-NOT-ahocorasick"

    def build(self) -> str:
        if ahocorasick is None:
            raise RuntimeError("pyahocorasick is missing from the offline bundle")
        automaton = ahocorasick.Automaton()
        for term, tag in self._dictionary().items():
            automaton.add_word(term, tag)
        automaton.make_automaton()
        path = Path(self.config.automaton_path)
        path.parent.mkdir(parents=True, exist_ok=True)
        automaton.save(str(path), pickle.dumps)
        self.automaton = automaton
        self.mode = "pyahocorasick-persisted"
        return str(path)

    def tags(self, text: str) -> list[str]:
        normalized = normalize_persian(text)
        found: list[str] = []
        if self.automaton is not None:
            for _end, tag in self.automaton.iter(normalized):
                if tag not in found:
                    found.append(tag)
        else:
            for term, tag in self.fallback_terms.items():
                if term in normalized and tag not in found:
                    found.append(tag)
        return found[:16]


class GateBlocked(RuntimeError):
    """Raised before any site/crawl write when shutdown is not proven."""


class Engine:
    def __init__(self, config: Config, store: Store | None = None):
        self.config = config
        self.store = store or Store(config.db_path)
        self.policy = Policy(allow_loopback=config.allow_loopback)
        self.network = Network(config, self.store, self.policy)
        self.tagger = Tagger(config)
        self.refresh_policy()

    def refresh_policy(self) -> None:
        self.policy.allowed_hosts = self.store.allowed_hosts()

    def ensure_shutdown(self) -> dict[str, str]:
        """Independent engine gate; never inherit proxy or public DNS defaults."""
        if self.config.test_harness:
            return {"state": "shutdown", "message": "isolated loopback test harness"}
        canaries = [value.strip() for value in os.getenv("INTERNATIONAL_CANARY_URLS", "").split(",") if value.strip()]
        domestic = os.getenv("DOMESTIC_CONTROL_URL", "https://iran.chabokan.net/")
        if not canaries:
            raise GateBlocked("Shutdown gate is unconfigured; refusing all writes and network probes")
        hosts = {host_of(domestic).removeprefix("www.")}
        hosts.update(host_of(canary).removeprefix("www.") for canary in canaries)
        gate_policy = Policy(allowed_hosts={host for host in hosts if host}, allow_loopback=self.config.allow_loopback)
        gate_network = Network(self.config, self.store, gate_policy)
        domestic_result = gate_network.fetch(domestic)
        canary_results = [gate_network.fetch(canary) for canary in canaries[:3]]
        if any(result.status > 0 for result in canary_results):
            raise GateBlocked("international connectivity detected; no site or crawl records were written")
        if domestic_result.status > 0 and all(result.status == 0 for result in canary_results):
            return {"state": "shutdown", "message": "domestic control reachable and canaries failed"}
        raise GateBlocked("shutdown is inconclusive; failing closed without site or crawl records")

    def variants(self, url: str) -> list[str]:
        """Only the explicitly requested scheme/www verification variants."""
        url = canonicalize_url(url)
        parts = urlsplit(url)
        host = parts.hostname or ""
        if is_loopback_host(host):
            return [url]
        hosts = [host]
        if host.startswith("www."):
            hosts.append(host[4:])
        else:
            hosts.append("www." + host)
        schemes = [parts.scheme, "https" if parts.scheme == "http" else "http"]
        result: list[str] = []
        for scheme in schemes:
            for variant_host in hosts:
                port = parts.port
                default = (scheme == "https" and port == 443) or (scheme == "http" and port == 80)
                netloc = variant_host + (f":{port}" if port and not default else "")
                candidate = canonicalize_url(f"{scheme}://{netloc}{parts.path or '/'}{('?' + parts.query) if parts.query else ''}")
                if candidate and candidate not in result:
                    result.append(candidate)
        return result[:8]

    def verify(self, url: str) -> dict[str, Any]:
        self.ensure_shutdown()
        url = canonicalize_url(url)
        site = self.store.get_site(url)
        if not site:
            site_id = self.store.add_site(url, "user")
            site = self.store.get_site(url)
        site_id = int(site["id"])
        if site["manual_working"]:
            return {"url": url, "status": "working", "reason": "override: marked working by user", "loadTime": site["load_time"], "attempts": []}
        self.refresh_policy()
        attempts: list[dict[str, Any]] = []
        best: tuple[str, str, float | None] | None = None
        working_result: FetchResult | None = None
        working_tags: list[str] = []
        rank = {"unreachable": 0, "filtered": 1, "unknown": 2, "working": 3}
        for variant in self.variants(url):
            for retry in range(max(1, self.config.retries)):
                resolver = self.config.resolvers[(len(attempts) + retry) % max(1, len(self.config.resolvers))]
                result = self.network.fetch(variant, resolver=resolver)
                status, reason, tags = classify_response(result, self.config.slow_threshold)
                attempts.append({"url": variant, "status": status, "reason": reason, "loadTime": round(result.elapsed, 3), "resolver": resolver, "httpStatus": result.status, "transport": result.transport})
                self.store.record_attempt(site_id, url, status, reason, result.elapsed, resolver, variant)
                if status == "working":
                    working_result, working_tags = result, tags
                    break
                if best is None or rank[status] > rank[best[0]]:
                    best = (status, reason, result.elapsed)
            if working_result:
                break
        if not working_result:
            # Headless is a final chance to read content, never a CAPTCHA bypass.
            headless = self.network.headless(url)
            status, reason, tags = classify_response(headless, self.config.slow_threshold)
            attempts.append({"url": url, "status": status, "reason": reason, "loadTime": round(headless.elapsed, 3), "resolver": headless.resolver, "httpStatus": headless.status, "transport": headless.transport})
            self.store.record_attempt(site_id, url, status, reason, headless.elapsed, headless.resolver, url)
            if status == "working":
                working_result, working_tags = headless, tags
            elif best is None or rank[status] > rank[best[0]]:
                best = (status, reason, headless.elapsed)
        if working_result:
            status, reason = "working", classify_response(working_result, self.config.slow_threshold)[1]
            # Check a few same-origin assets, but never turn a failure into dead.
            incomplete = self.assets_incomplete(working_result)
            if incomplete and "incomplete" not in working_tags:
                working_tags.append("incomplete")
                reason += "; incomplete assets"
            self.store.finalize_check(site_id, status, reason, working_result.elapsed)
            self.index_page(working_result.url, working_result.body, 0, site_id)
            for tag in working_tags:
                self.store.add_tag(site_id, None, tag, "verification")
            return {"url": url, "status": status, "reason": reason, "loadTime": round(working_result.elapsed, 3), "tags": working_tags, "attempts": attempts}
        status, reason, elapsed = best or ("unreachable", "no answer after all retries", None)
        self.store.finalize_check(site_id, status, reason, elapsed)
        return {"url": url, "status": status, "reason": reason, "loadTime": elapsed, "attempts": attempts}

    def assets_incomplete(self, result: FetchResult) -> bool:
        if not result.body or not result.status:
            return False
        _text, _title, links, _sections = html_text_and_links(result.body, result.url)
        base_host = host_of(result.url)
        assets = [link for link in links if host_of(link) == base_host and re.search(r"\.(css|js|png|jpe?g|svg|woff2?)(\?|$)", link, re.I)][:3]
        # html_text_and_links returns anchors; also inspect src attributes directly.
        assets += [canonicalize_url(urljoin(result.url, src)) for src in re.findall(r"<(?:img|script|link)[^>]+(?:src|href)=[\"']([^\"']+)", result.body, re.I)[:3]]
        for asset in list(dict.fromkeys(filter(None, assets)))[:3]:
            if host_of(asset) != base_host:
                continue
            asset_result = self.network.fetch(asset, discovered_from=result.url, follow_redirects=False)
            if asset_result.error or asset_result.status >= 400:
                return True
        return False

    def index_page(self, url: str, body: str, depth: int = 0, site_id: int | None = None) -> dict[str, Any]:
        url = canonicalize_url(url)
        text, title, links, sections = html_text_and_links(body, url)
        # Katana is an optional second discovery pass for JS-heavy/root pages.
        # Its scope is restricted to already allowlisted hosts and every returned
        # URL is checked by Policy again below before it can be followed.
        if depth == 0 and not is_loopback_host(host_of(url)) and self.network.tools.binary("katana") and ("<script" in body.lower() or not links):
            try:
                links = list(dict.fromkeys(links + self.network.tools.katana(url, self.policy.allowed_hosts)))
            except Exception as error:
                self.store.record_outgoing("katana", url, "explicit", f"discovery-error: {error}")
        normalized_text = normalize_persian(text + " " + title + " " + url)
        section = next((identifier for identifier, content in sections if normalize_persian(content) and len(content) < 20000), None)
        if not site_id:
            site = self.store.get_site(url)
            site_id = int(site["id"]) if site else self.store.add_site(url, "discovered", title)
        page_id = self.store.save_page(url, site_id, title, text, section, depth, links)
        for tag in self.tagger.tags(text + " " + title):
            self.store.add_tag(site_id, page_id, tag)
        discovered: list[str] = []
        for link in links:
            allowed, reason = self.policy.allow(link, url)
            if not allowed:
                self.store.record_outgoing("blocked", link, "none", reason)
                continue
            discovered.append(link)
            if not self.store.get_site(link):
                self.store.add_site(link, "discovered", None)
        self.refresh_policy()
        return {"page_id": page_id, "url": url, "title": title, "text": text, "section": section, "links": discovered, "normalized": normalized_text, "depth": depth}

    def _result_from_page(self, row: dict[str, Any], query: str) -> dict[str, Any]:
        text = row.get("text", "")
        normalized_query = normalize_persian(query)
        normalized_text = normalize_persian(text)
        position = normalized_text.find(normalized_query)
        snippet = row.get("snippet") or (text[max(0, position - 100):position + len(normalized_query) + 180] if position >= 0 else text[:280])
        return {"id": int(row.get("id") or 0), "url": row["url"], "exactUrl": row["url"], "title": row.get("title") or row.get("domain") or row["url"], "domain": row.get("domain") or host_of(row["url"]), "section": row.get("section"), "snippet": snippet, "depth": int(row.get("depth") or 0), "status": row.get("status") or "working", "tags": [], "loadTime": row.get("load_time")}

    def search(self, query: str, depth_limit: int | None = None, page_limit: int | None = None, include_bertina: bool = True) -> dict[str, Any]:
        self.ensure_shutdown()
        query = query.strip()
        if not query:
            raise ValueError("query is required")
        cached = self.store.cached_search(query)
        if cached:
            return {"query": query, "results": json.loads(cached["results_json"]), "cached": True, "pagesScanned": cached["pages_scanned"], "jobId": None, "message": "پاسخ از شاخص محلی"}
        indexed = self.store.search_fts(query)
        if indexed:
            results = [self._result_from_page(row, query) for row in indexed]
            self.store.cache_search(query, results, len(indexed), True)
            return {"query": query, "results": results, "cached": True, "pagesScanned": len(indexed), "jobId": None, "message": "یافت‌شده در صفحات ذخیره‌شده"}

        depth_limit = max(0, min(12, depth_limit if depth_limit is not None else self.config.depth_limit))
        page_limit = max(1, min(2000, page_limit if page_limit is not None else self.config.page_limit))
        job_id = self.store.create_job(query, depth_limit, page_limit, self.config.pause_file)
        self.refresh_policy()
        seeds = [(url, 0, "database") for url, _source in self.store.seed_sites()]
        if include_bertina and not self.config.allow_loopback:
            from urllib.parse import quote
            seeds.append((f"https://search.bertina.ir/search?q={quote(query)}", 0, "bertina"))
        queue = deque(seeds)
        visited: set[str] = set()
        results: list[dict[str, Any]] = []
        pages_scanned = 0
        paused = False
        while queue and pages_scanned < page_limit:
            if Path(self.config.pause_file).exists():
                paused = True
                self.store.update_job(job_id, status="paused", pages_scanned=pages_scanned, found_count=len(results))
                time.sleep(0.4)
                continue
            if paused:
                paused = False
                self.store.update_job(job_id, status="running")
            url, depth, source = queue.popleft()
            url = canonicalize_url(url)
            if not url or url in visited or depth > depth_limit:
                continue
            allowed, reason = self.policy.allow(url, None if source in {"database", "bertina"} else source)
            if not allowed:
                self.store.record_outgoing("blocked", url, "none", reason)
                continue
            visited.add(url)
            result = self.network.fetch(url, discovered_from=None if source in {"database", "bertina"} else source)
            status, why, _tags = classify_response(result, self.config.slow_threshold)
            site = self.store.get_site(url)
            site_id = int(site["id"]) if site else self.store.add_site(url, source)
            self.store.record_attempt(site_id, url, status, why, result.elapsed, result.resolver, url)
            if status != "working":
                # One headless retry for a page that may be JS-only.
                headless = self.network.headless(url)
                headless_status, headless_why, _ = classify_response(headless, self.config.slow_threshold)
                self.store.record_attempt(site_id, url, headless_status, headless_why, headless.elapsed, headless.resolver, url)
                if headless_status == "working":
                    result, status = headless, "working"
                else:
                    continue
            self.store.finalize_check(site_id, "working", why, result.elapsed)
            indexed_page = self.index_page(result.url, result.body, depth, site_id)
            pages_scanned += 1
            normalized_query = normalize_persian(query)
            haystack = indexed_page["normalized"] + " " + normalize_persian(" ".join(indexed_page["links"]))
            if normalized_query in haystack:
                row = {"id": indexed_page["page_id"], "url": indexed_page["url"], "title": indexed_page["title"], "text": indexed_page["text"], "section": indexed_page["section"], "depth": depth, "domain": host_of(indexed_page["url"]), "status": "working", "load_time": result.elapsed}
                results.append(self._result_from_page(row, query))
            for link in indexed_page["links"]:
                if depth + 1 <= depth_limit:
                    queue.append((link, depth + 1, url))
            self.store.update_job(job_id, status="running", pages_scanned=pages_scanned, found_count=len(results))
        complete = not paused and not queue
        self.store.update_job(job_id, status="done" if complete else "paused", pages_scanned=pages_scanned, found_count=len(results))
        if complete:
            self.store.cache_search(query, results, pages_scanned, True)
        message = f"یافت شد در {len(results)} صفحه" if results else f"در {pages_scanned} صفحه اسکن‌شده یافت نشد؛ این به معنای نبودن اصطلاح در کل سایت نیست."
        return {"query": query, "results": results, "cached": False, "pagesScanned": pages_scanned, "jobId": job_id, "message": message, "complete": complete}

    def report(self) -> dict[str, Any]:
        return {
            "outgoing": self.store.outgoing(),
            "tools": {name: bool(self.network.tools.binary(name)) for name in ("httpx", "dnsx", "katana")},
            "python": {"httpx": python_httpx is not None, "dnspython": dns_resolver is not None, "pyahocorasick": ahocorasick is not None, "trafilatura": trafilatura is not None, "beautifulsoup4": BeautifulSoup is not None},
            "tagger": self.tagger.mode,
            "limitations": [
                "DNS blocking heuristics cannot prove reachability; content classification is conservative.",
                "A headless browser is used only if provisioned in the offline bundle; no CAPTCHA solving or login bypass.",
                "New non-.ir cross-domain links require explicit user allowlisting to prevent foreign connections.",
                "The stdlib pinned transport is a reported fallback, not a substitute for provisioned ProjectDiscovery binaries.",
                "Pickled automaton files must come only from the trusted offline bundle.",
            ],
        }


def make_engine(args: argparse.Namespace) -> Engine:
    config = Config.from_env()
    for key in ("db_path", "dictionary_path", "automaton_path", "timeout", "retries", "slow_threshold", "depth_limit", "page_limit", "rate_limit", "allow_loopback", "pause_file"):
        value = getattr(args, key, None)
        if value is not None:
            setattr(config, key, value)
    return Engine(config)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Jostar local shutdown-only engine")
    parser.add_argument("--db", dest="db_path")
    parser.add_argument("--dictionary", dest="dictionary_path")
    parser.add_argument("--automaton", dest="automaton_path")
    parser.add_argument("--timeout", type=float)
    parser.add_argument("--retries", type=int)
    parser.add_argument("--slow-threshold", dest="slow_threshold", type=float)
    parser.add_argument("--depth", dest="depth_limit", type=int)
    parser.add_argument("--page-limit", dest="page_limit", type=int)
    parser.add_argument("--rate-limit", dest="rate_limit", type=float)
    parser.add_argument("--allow-loopback", dest="allow_loopback", action="store_true", default=None)
    parser.add_argument("--pause-file", dest="pause_file")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("init")
    sub.add_parser("sites")
    add = sub.add_parser("add"); add.add_argument("url"); add.add_argument("--source", default="user")
    check = sub.add_parser("check"); check.add_argument("url")
    search = sub.add_parser("search"); search.add_argument("query"); search.add_argument("--no-bertina", action="store_true")
    override = sub.add_parser("override"); override.add_argument("action", choices=["delete", "wrong-tag", "manual-working"]); override.add_argument("--url"); override.add_argument("--domain"); override.add_argument("--tag")
    sub.add_parser("report")
    pause = sub.add_parser("pause"); pause.add_argument("--job", type=int)
    resume = sub.add_parser("resume"); resume.add_argument("--job", type=int)
    args = parser.parse_args(argv)
    engine = make_engine(args)
    try:
        if args.command == "init":
            try:
                path = engine.tagger.build()
            except RuntimeError as error:
                path = str(error)
            output = {"ok": True, "automaton": path, "stats": engine.store.stats(), "tagger": engine.tagger.mode}
        elif args.command == "sites":
            output = {"sites": engine.store.list_sites(), "stats": engine.store.stats(), "jobs": engine.store.jobs()}
        elif args.command == "add":
            engine.ensure_shutdown()
            # A user-added source is an explicit allowlist decision, while the
            # same private/foreign-service checks still apply.
            if args.source == "user":
                engine.policy.allowed_hosts.add(host_of(args.url).removeprefix("www."))
            allowed, reason = engine.policy.allow(args.url)
            if not allowed:
                output = {"ok": False, "error": reason}
            else:
                site_id = engine.store.add_site(args.url, args.source)
                engine.refresh_policy()
                output = {"ok": True, "id": site_id, "site": dict(engine.store.get_site(args.url))}
        elif args.command == "check":
            output = engine.verify(args.url)
        elif args.command == "search":
            output = engine.search(args.query, args.depth_limit, args.page_limit, not args.no_bertina)
        elif args.command == "override":
            engine.ensure_shutdown()
            engine.store.override(args.action, args.url, args.domain, args.tag)
            output = {"ok": True}
        elif args.command == "report":
            output = engine.report()
        elif args.command == "pause":
            Path(engine.config.pause_file).parent.mkdir(parents=True, exist_ok=True)
            Path(engine.config.pause_file).touch()
            if args.job:
                engine.store.update_job(args.job, status="paused")
            output = {"ok": True, "paused": True}
        elif args.command == "resume":
            Path(engine.config.pause_file).unlink(missing_ok=True)
            if args.job:
                engine.store.update_job(args.job, status="running")
            output = {"ok": True, "paused": False}
        else:
            output = {"ok": False, "error": "unknown command"}
        print(json.dumps(output, ensure_ascii=False, default=str))
        return 0
    except Exception as error:
        print(json.dumps({"ok": False, "error": str(error)}, ensure_ascii=False))
        return 2
    finally:
        engine.store.close()


if __name__ == "__main__":
    raise SystemExit(main())
