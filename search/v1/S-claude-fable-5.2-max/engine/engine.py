#!/usr/bin/env python3
"""Jostar shutdown-only engine: connectivity gate, verification, deep search, tagging.

Network work is delegated to the bundled ProjectDiscovery binaries (dnsx for
DNS, httpx for probing, katana for same-host crawling), always with an explicit
resolver list. A small stdlib/dnspython path exists only for machines where the
binaries are missing; it is reported as a fallback, never silently.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import http.client
import json
import math
import os
import re
import socket
import ssl
import subprocess
import sys
import tempfile
import time
import zlib
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib import robotparser
from urllib.parse import quote, unquote, urljoin, urlsplit

try:
    from .config import (BERTINA_HOST, BERTINA_URL, ROBOTS_AGENT, ROOT, USER_AGENT, Config, Policy, canonicalize_url, host_of,
                         is_blocked_target_ip, is_filter_ip, is_foreign_service, is_hard_blocked, normalize_persian, parse_ip,
                         select_resolvers, site_key, split_resolver)
    from .store import Store
except ImportError:  # direct execution: python3 engine/engine.py
    from config import (BERTINA_HOST, BERTINA_URL, ROBOTS_AGENT, ROOT, USER_AGENT, Config, Policy, canonicalize_url, host_of,
                        is_blocked_target_ip, is_filter_ip, is_foreign_service, is_hard_blocked, normalize_persian, parse_ip,
                        select_resolvers, site_key, split_resolver)
    from store import Store

BINARY_EXT = {"zip", "gz", "tgz", "bz2", "xz", "zst", "7z", "rar", "tar", "iso", "img", "exe", "msi", "dmg", "deb", "rpm", "apk", "whl", "egg",
              "jar", "war", "bin", "so", "dll", "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "mp3", "mp4", "mkv", "avi", "mov", "webm",
              "flv", "ogg", "wav", "flac", "jpg", "jpeg", "png", "gif", "webp", "bmp", "ico", "svg", "tif", "tiff", "css", "js", "mjs", "map",
              "woff", "woff2", "ttf", "otf", "eot", "torrent", "sig", "asc"}
CHALLENGE_HTML = ("g-recaptcha", "grecaptcha", "recaptcha", "h-captcha", "hcaptcha", "cf-challenge", "challenge-platform", "cf-turnstile",
                  "captcha", "__arcsjs", "ddos-guard", "datadome", "px-captcha", "incapsula")
CHALLENGE_TEXT = ("verify you are human", "checking your browser", "are you a robot", "unusual traffic", "attention required", "access denied",
                  "کپچا", "ربات نیستم", "در حال بررسی مرورگر", "کد امنیتی را وارد کنید")
GENERIC_IDS = {"app", "root", "main", "content", "container", "wrapper", "page", "body", "top", "__next", "__nuxt", "header", "footer", "nav", "site", "layout"}
IFRAME_FILTER = re.compile(r"<i?frame[^>]+src\s*=\s*[\"']?https?://(10\.10\.34\.\d{1,3}|\[?d0:[0:]*11|[^\"'/ >]*peyvandha\.ir)", re.I)
RANK = {"unreachable": 0, "filtered": 1, "unknown": 2, "working": 3}


class GateBlocked(RuntimeError):
    def __init__(self, state: dict):
        super().__init__(state.get("message", "gate closed"))
        self.state = state


@dataclass
class FetchResult:
    url: str
    status: int = 0
    headers: dict = field(default_factory=dict)
    body: str = ""
    elapsed: float = 0.0
    resolver: str = ""
    ips: list = field(default_factory=list)
    error: str = ""
    transport: str = ""
    content_type: str = ""
    blocked: bool = False
    filtered: str = ""
    tls_invalid: bool = False
    redirect_blocked: str = ""


@dataclass
class Verdict:
    status: str
    reason: str
    flags: list = field(default_factory=list)
    js_shell: bool = False


def parse_duration(text) -> float:
    total = 0.0
    for number, unit in re.findall(r"([\d.]+)\s*(ns|µs|us|ms|s|m|h)", str(text or "")):
        total += float(number) * {"ns": 1e-9, "µs": 1e-6, "us": 1e-6, "ms": 1e-3, "s": 1.0, "m": 60.0, "h": 3600.0}[unit]
    return total


def is_binary_url(url: str) -> bool:
    name = urlsplit(url).path.rsplit("/", 1)[-1].lower()
    return "." in name and name.rsplit(".", 1)[-1] in BINARY_EXT


def text_like(content_type: str) -> bool:
    ctype = (content_type or "").lower()
    return not ctype or any(x in ctype for x in ("text/", "html", "xml", "json"))


def iso(epoch) -> str | None:
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat(timespec="seconds") if epoch else None


# --------------------------------------------------------------------------
# HTML extraction (stdlib parser: identical behaviour on every machine)
# --------------------------------------------------------------------------
SKIP_TAGS = {"script", "style", "template", "svg", "textarea", "title"}


class _Extractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.chunks: list[str] = []
        self.length = 0
        self.anchors: list[list] = []
        self.links: list[tuple[str, str]] = []
        self.assets: list[str] = []
        self.iframes: list[str] = []
        self.title_parts: list[str] = []
        self.meta: dict[str, str] = {}
        self.base = ""
        self.skip: list[str] = []
        self.cur = None
        self.password = False
        self.scripts = 0
        self.refresh = ""

    def _pos(self) -> int:
        return self.length + 1 if self.chunks else 0

    def _flush_link(self):
        if self.cur is not None:
            self.links.append((self.cur[0], " ".join(self.cur[1])[:200]))
            self.cur = None

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag in SKIP_TAGS:
            self.skip.append(tag)
        else:
            ident = a.get("id") or (a.get("name") if tag == "a" else "")
            if ident and len(self.anchors) < 800:
                self.anchors.append([self._pos(), ident[:120]])
        if tag == "script":
            self.scripts += 1
        if tag == "a" and a.get("href"):
            self._flush_link()
            self.cur = [a["href"], []]
        elif tag == "base" and a.get("href"):
            self.base = a["href"]
        elif tag == "meta":
            key = (a.get("name") or a.get("property") or "").lower()
            if key:
                self.meta[key] = a.get("content", "")
            if a.get("http-equiv", "").lower() == "refresh":
                self.refresh = a.get("content", "")
        elif tag in ("iframe", "frame"):
            if a.get("src"):
                self.iframes.append(a["src"])
                self.links.append((a["src"], "frame"))
        elif tag == "input" and a.get("type", "").lower() == "password":
            self.password = True
        if tag in ("img", "script", "source", "embed") and a.get("src"):
            self.assets.append(a["src"])
        elif tag == "link" and a.get("href") and any(x in a.get("rel", "").lower() for x in ("stylesheet", "icon", "preload")):
            self.assets.append(a["href"])

    def handle_endtag(self, tag):
        if tag in SKIP_TAGS and tag in self.skip:
            while self.skip and self.skip.pop() != tag:
                pass
        if tag == "a":
            self._flush_link()

    def handle_data(self, data):
        if self.skip:
            if self.skip[-1] == "title":
                self.title_parts.append(data)
            return
        text = normalize_persian(data)
        if not text:
            return
        self.length = self._pos() + len(text)
        self.chunks.append(text)
        if self.cur is not None:
            self.cur[1].append(text)


@dataclass
class Doc:
    title: str
    body: str               # normalized visible text, single-spaced
    anchors: list           # [[offset in body, element id], ...]
    links: list             # [(absolute canonical url, anchor text), ...]
    assets: list
    iframes: list
    password: bool
    scripts: int
    refresh: str
    foreign_assets: int


def extract(html: str, base_url: str) -> Doc:
    parser = _Extractor()
    try:
        parser.feed((html or "")[:2_500_000])
        parser.close()
    except Exception:
        pass
    parser._flush_link()
    base = urljoin(base_url, parser.base) if parser.base else base_url
    links, seen = [], set()
    for href, text in parser.links:
        href = href.strip()
        if not href or href.startswith(("#", "javascript:", "mailto:", "tel:", "data:", "sms:", "whatsapp:", "tg:")):
            continue
        target = canonicalize_url(urljoin(base, href))
        if target and target not in seen:
            seen.add(target)
            links.append((target, text))
    assets = [urljoin(base, a.strip()) for a in parser.assets if a.strip() and not a.strip().startswith("data:")]
    foreign = sum(1 for a in assets if is_foreign_service(host_of(a)) or is_hard_blocked(host_of(a)))
    title = re.sub(r"\s+", " ", "".join(parser.title_parts)).strip()[:300]
    return Doc(title, " ".join(parser.chunks), parser.anchors, links, assets, parser.iframes, parser.password, parser.scripts, parser.refresh, foreign)


def pick_section(anchors: list, offset: int) -> str | None:
    best = None
    for pos, ident in anchors:
        if pos <= offset:
            if offset - pos <= 4000 and ident.lower() not in GENERIC_IDS:
                best = ident
        else:
            break
    return best


def load_fingerprints(path: str) -> list[tuple[str, str, str]]:
    """Iran rows of the blocking-fingerprints database (OONI / Citizen Lab)."""
    body = [("builtin.ir_iframe", "contains", 'iframe src="http://10.10.')]
    try:
        with open(path, encoding="utf-8", newline="") as handle:
            for row in csv.DictReader(handle):
                if (row.get("location_found") or "").strip() == "body" and row.get("pattern"):
                    body.append(((row.get("name") or "fingerprint").strip(), (row.get("pattern_type") or "contains").strip(), row["pattern"].lower()))
    except OSError:
        pass
    return body


# --------------------------------------------------------------------------
# External tools
# --------------------------------------------------------------------------
class Tools:
    def __init__(self, cfg: Config, store: Store):
        self.cfg = cfg
        self.store = store
        home = Path(cfg.db_path).resolve().parent / "pd-home"
        home.mkdir(parents=True, exist_ok=True)
        self.env = {k: v for k, v in os.environ.items() if k.lower() not in ("http_proxy", "https_proxy", "all_proxy", "pdcp_api_key")}
        # Isolated HOME: no stale user config, no cloud credentials, no update state.
        self.env.update({"HOME": str(home), "XDG_CONFIG_HOME": str(home / ".config"), "NO_PROXY": "*", "no_proxy": "*"})

    def binary(self, name: str) -> str | None:
        """Bundle directory only: a PATH lookup could pick the unrelated Python 'httpx' CLI."""
        if not self.cfg.use_pd_tools:
            return None
        candidate = Path(self.cfg.pd_bin_dir) / name
        return str(candidate) if candidate.is_file() and os.access(candidate, os.X_OK) else None

    def run(self, args: list[str], timeout: float, input_text: str | None = None) -> tuple[int, str, str]:
        kwargs = {"input": input_text} if input_text is not None else {"stdin": subprocess.DEVNULL}
        try:
            proc = subprocess.run(args, capture_output=True, text=True, timeout=timeout, env=self.env, **kwargs)
            return proc.returncode, proc.stdout, proc.stderr
        except subprocess.TimeoutExpired as error:
            out = error.stdout.decode("utf-8", "replace") if isinstance(error.stdout, bytes) else (error.stdout or "")
            return -9, out, "timeout"
        except OSError as error:
            return -1, "", str(error)

    def dnsx(self, host: str, resolver: str, quick: bool = False) -> list[str] | None:
        binary = self.binary("dnsx")
        if not binary:
            return None
        _rc, out, _err = self.run([binary, "-r", resolver, "-a", "-resp", "-j", "-retry", "1" if quick else "2", "-timeout", "3s" if quick else "4s", "-duc", "-silent", "-nc"], 25, host + "\n")
        ips: list[str] = []
        for line in out.splitlines():
            if line.startswith("{"):
                try:
                    ips += [x for x in (json.loads(line).get("a") or []) if isinstance(x, str)]
                except ValueError:
                    pass
        return list(dict.fromkeys(ips))

    def httpx(self, url: str, resolver: str) -> FetchResult | None:
        binary = self.binary("httpx")
        if not binary:
            return None
        name = "projectdiscovery-httpx"
        args = [binary, "-u", url, "-r", resolver, "-timeout", str(max(1, int(self.cfg.timeout))), "-retries", "0", "-nfs", "-probe", "-j", "-irr",
                "-rstr", str(self.cfg.max_body), "-rsts", str(self.cfg.max_body), "-random-agent=false", "-H", f"User-Agent: {USER_AGENT}",
                "-duc", "-silent", "-nc", "-no-stdin"]
        started = time.monotonic()
        _rc, out, err = self.run(args, self.cfg.timeout + 25)
        elapsed = time.monotonic() - started
        line = next((x for x in reversed(out.splitlines()) if x.startswith("{")), "")
        if not line:
            return FetchResult(url=url, elapsed=elapsed, resolver=resolver, error=((err.strip().splitlines() or ["httpx returned no result"])[-1])[:200], transport=name)
        try:
            item = json.loads(line)
        except ValueError:
            return FetchResult(url=url, elapsed=elapsed, resolver=resolver, error="invalid httpx JSON", transport=name)
        headers = {str(k).replace("_", "-").lower(): (v if isinstance(v, str) else ", ".join(map(str, v)) if isinstance(v, list) else str(v))
                   for k, v in (item.get("header") or {}).items()}
        ips = [x for x in (item.get("a") or []) if isinstance(x, str)] or ([item["host_ip"]] if item.get("host_ip") else [])
        status = int(item.get("status_code") or 0)
        return FetchResult(url=url, status=status, headers=headers, body=str(item.get("body") or ""), elapsed=parse_duration(item.get("time")) or elapsed,
                           resolver=resolver, ips=ips, error="" if status else str(item.get("error") or "no response")[:200], transport=name,
                           content_type=str(item.get("content_type") or headers.get("content-type", "")))

    def katana(self, url: str, depth: int, max_pages: int, resolvers: list[str], delay: float, out_scope: list[str], stop) -> list[dict] | None:
        """Scoped same-host crawl. No forms, no headless, no knowledge-base model, no JS endpoint guessing."""
        binary = self.binary("katana")
        if not binary:
            return None
        out = tempfile.NamedTemporaryFile(prefix="jostar-katana-", suffix=".jsonl", delete=False)
        args = [binary, "-u", url, "-d", str(max(1, depth)), "-fs", "fqdn", "-s", "breadth-first", "-mdp", str(max(2, max_pages + 1)),
                "-ct", f"{int(self.cfg.katana_seconds)}s", "-c", "1", "-p", "1", "-timeout", str(max(1, int(self.cfg.timeout))), "-retry", "1",
                "-mrs", str(self.cfg.max_body), "-r", ",".join(resolvers), "-H", f"User-Agent: {USER_AGENT}", "-ef", ",".join(sorted(BINARY_EXT)),
                "-jsonl", "-duc", "-silent", "-nc"]
        args += ["-rd", str(math.ceil(delay))] if delay >= 1 else ["-rl", str(max(1, int(1 / delay))) if delay > 0 else "20"]
        for pattern in out_scope[:30]:
            args += ["-cos", pattern]
        pages: list[dict] = []
        try:
            proc = subprocess.Popen(args, stdout=out, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL, env=self.env)
            deadline = time.time() + self.cfg.katana_seconds + 20
            while proc.poll() is None:
                if time.time() > deadline or stop():
                    proc.terminate()
                    try:
                        proc.wait(5)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                    break
                time.sleep(0.2)
            out.close()
            for line in Path(out.name).read_text(encoding="utf-8", errors="replace").splitlines():
                if not line.startswith("{"):
                    continue
                try:
                    item = json.loads(line)
                except ValueError:
                    continue
                request, response = item.get("request") or {}, item.get("response") or {}
                headers = {str(k).replace("_", "-").lower(): str(v) for k, v in (response.get("headers") or {}).items()}
                pages.append({"url": request.get("endpoint") or "", "source": request.get("source") or "", "status": int(response.get("status_code") or 0),
                              "headers": headers, "body": str(response.get("body") or "")})
        except OSError as error:
            self.store.record_outgoing("tool", "katana", "-", f"error: {error}")
            return None
        finally:
            try:
                os.unlink(out.name)
            except OSError:
                pass
        return pages


# --------------------------------------------------------------------------
# Tagging (pyahocorasick over the normalized dictionary, persisted to disk)
# --------------------------------------------------------------------------
def _no_pickle(_data):
    raise ValueError("automaton must store integers; refusing to unpickle")


class Tagger:
    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.terms: list[tuple[str, str]] = []
        seen = set()
        for path in cfg.dictionary_paths:
            try:
                lines = Path(path).read_text(encoding="utf-8").splitlines()
            except OSError:
                continue
            for line in lines:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                term, sep, tag = line.partition("|")
                norm = normalize_persian(term)
                if len(norm) >= 2 and norm not in seen:
                    seen.add(norm)
                    self.terms.append((norm, (tag if sep else term).strip()))
        self.automaton = None
        self.mode = "empty dictionary"
        if not self.terms:
            return
        try:
            import ahocorasick
        except Exception:
            self.mode = "substring fallback (pyahocorasick missing)"
            return
        digest = hashlib.sha256("\n".join(f"{t}|{g}" for t, g in self.terms).encode("utf-8")).hexdigest()
        path, meta = Path(cfg.automaton_path), Path(cfg.automaton_path + ".json")
        try:
            if path.is_file() and meta.is_file() and json.loads(meta.read_text(encoding="utf-8")).get("sha256") == digest:
                self.automaton = ahocorasick.load(str(path), _no_pickle)
                self.mode = "pyahocorasick (persisted automaton loaded from disk)"
        except Exception:
            self.automaton = None
        if self.automaton is None:
            automaton = ahocorasick.Automaton(ahocorasick.STORE_INTS)
            for index, (term, _tag) in enumerate(self.terms):
                automaton.add_word(term, index)
            automaton.make_automaton()
            self.automaton = automaton
            self.mode = "pyahocorasick (built in memory)"
            try:
                path.parent.mkdir(parents=True, exist_ok=True)
                try:
                    automaton.save(str(path))                      # integer values: no serializer, so no pickle at all
                except TypeError:
                    automaton.save(str(path), lambda value: b"")
                meta.write_text(json.dumps({"sha256": digest, "terms": len(self.terms)}), encoding="utf-8")
                self.mode = "pyahocorasick (built and persisted to disk)"
            except Exception as error:
                self.mode = f"pyahocorasick (built in memory; could not persist: {type(error).__name__}: {error})"

    def _hits(self, text: str) -> dict[int, int]:
        counts: dict[int, int] = {}
        size = len(text)

        def bounded(start: int, end: int) -> bool:
            before = text[start - 1] if start > 0 else " "
            after = text[end + 1] if end + 1 < size else " "
            return not (before.isalnum() or before == "_") and not (after.isalnum() or after == "_")
        if self.automaton is not None:
            for end, index in self.automaton.iter(text):
                if bounded(end - len(self.terms[index][0]) + 1, end):
                    counts[index] = counts.get(index, 0) + 1
        else:
            for index, (term, _tag) in enumerate(self.terms):
                pos = text.find(term)
                while pos >= 0:
                    if bounded(pos, pos + len(term) - 1):
                        counts[index] = counts.get(index, 0) + 1
                    pos = text.find(term, pos + 1)
        return counts

    def tags(self, text: str, title: str, url: str) -> list[tuple[str, float]]:
        """Whole-word matches only; a term must recur, or appear in the title/URL."""
        body = self._hits(normalize_persian(text)[:300_000])
        in_title = self._hits(normalize_persian(title))
        in_url = self._hits(normalize_persian(re.sub(r"[/_.\-?=&%+]", " ", unquote(urlsplit(url).path))))
        scores: dict[str, float] = {}
        for index in set(body) | set(in_title) | set(in_url):
            count = body.get(index, 0)
            if count < 2 and index not in in_title and index not in in_url:
                continue
            tag = self.terms[index][1]
            scores[tag] = scores.get(tag, 0.0) + count + (5 if index in in_title else 0) + (3 if index in in_url else 0)
        return sorted(scores.items(), key=lambda kv: -kv[1])[:12]


# --------------------------------------------------------------------------
# Engine
# --------------------------------------------------------------------------
class Engine:
    def __init__(self, cfg: Config):
        cfg.validate()
        self.cfg = cfg
        self.store = Store(cfg.db_path)
        if cfg.bootstrap_snapshot and not cfg.harness and self.store.site_count() == 0:
            self._bootstrap()
        self.resolver_info = select_resolvers(cfg.resolvers, Path(cfg.snapshot_mirrors))
        self.resolvers: list[str] = self.resolver_info["use"]
        self.tools = Tools(cfg, self.store)
        self.fingerprints = load_fingerprints(cfg.fingerprints_path)
        self._policy: Policy | None = None
        self._tagger: Tagger | None = None
        self._dns_cache: dict = {}
        self._robots_cache: dict = {}
        self._crawl_delay: dict = {}
        self._headless_error: str | None = None

    # ---- lazy parts --------------------------------------------------------
    @property
    def policy(self) -> Policy:
        if self._policy is None:
            self._policy = Policy(allow_loopback=self.cfg.allow_loopback, harness=self.cfg.harness)
            self.refresh_policy()
        return self._policy

    def refresh_policy(self) -> None:
        policy = self._policy or Policy(allow_loopback=self.cfg.allow_loopback, harness=self.cfg.harness)
        policy.allowed_hosts = self.store.allowed_hosts()
        policy.denied_hosts, policy.denied_urls = self.store.deleted_sets()
        self._policy = policy
        self.wrong_url, self.wrong_domain = self.store.wrong_tags()

    @property
    def tagger(self) -> Tagger:
        if self._tagger is None:
            self._tagger = Tagger(self.cfg)
        return self._tagger

    def _bootstrap(self) -> None:
        """First run: load the bundled pre-shutdown snapshot (no network). Everything starts unverified."""
        try:
            try:
                from . import offline_import
            except ImportError:
                import offline_import
            rows = offline_import.snapshot_rows(Path(self.cfg.snapshot_domains), Path(self.cfg.snapshot_mirrors))["rows"]
            if rows:
                self.store.add_sites_bulk(rows)
                self.store.kv_set("snapshot", {"entries": len(rows), "importedAt": time.time()})
        except Exception as error:
            self.store.kv_set("snapshot", {"entries": 0, "error": str(error)})

    # ---- DNS / HTTP --------------------------------------------------------
    def resolve(self, host: str, resolver: str, quick: bool = False) -> list[str]:
        if parse_ip(host):
            return [host.strip("[]")]
        key = (host, resolver)
        hit = self._dns_cache.get(key)
        if hit and time.time() - hit[1] < 300:
            return hit[0]
        ips = self.tools.dnsx(host, resolver, quick)
        transport = "projectdiscovery-dnsx"
        if ips is None:
            ips, transport = [], "dnspython (fallback: dnsx binary missing)"
            try:
                import dns.resolver as dns_resolver
                address, port = split_resolver(resolver)
                client = dns_resolver.Resolver(configure=False)   # never reads /etc/resolv.conf
                client.nameservers, client.port, client.lifetime, client.timeout = [address], port, 6.0, 3.0
                answer = client.resolve(host, "A", raise_on_no_answer=False)
                ips = [item.to_text() for item in (answer.rrset or [])]
            except ImportError:
                transport = "none: dnsx and dnspython both missing (the OS resolver is never used)"
            except Exception as error:
                transport += f" [{type(error).__name__}]"
        self.store.record_outgoing("dns", host, resolver, ",".join(ips) if ips else "no-answer", transport)
        self._dns_cache[key] = (ips, time.time())
        return ips

    def delay_for(self, host: str) -> float:
        return max(self.cfg.rate_limit, min(30.0, self._crawl_delay.get(host, 0.0)))

    def fetch(self, url: str, discovered_from: str | None = None, resolver: str | None = None, hop: int = 0) -> FetchResult:
        url = canonicalize_url(url)
        allowed, why = self.policy.allow(url, discovered_from)
        if not allowed:
            self.store.record_outgoing("blocked", url or "?", "-", why, "not contacted")
            return FetchResult(url=url, error="policy:" + why, blocked=True, transport="policy")
        if not self.resolvers:
            return FetchResult(url=url, error="no usable domestic/system resolver configured", transport="dns")
        host = host_of(url)
        resolver = resolver or self.resolvers[0]
        wait = self.store.reserve_host_slot(host, self.delay_for(host))
        if wait > 0:
            time.sleep(min(wait, 60.0))
        ips = self.resolve(host, resolver)
        if not ips:
            return FetchResult(url=url, resolver=resolver, error="dns-no-answer", transport="dns")
        if any(is_filter_ip(ip) for ip in ips):
            return FetchResult(url=url, resolver=resolver, ips=ips, error="filtered-dns", filtered=f"پاسخ DNS در محدودهٔ فیلترینگ: {', '.join(ips)}", transport="dns")
        if not self.cfg.allow_loopback and any(is_blocked_target_ip(ip) for ip in ips):
            return FetchResult(url=url, resolver=resolver, ips=ips, error="private-address", transport="dns")
        result = self.tools.httpx(url, resolver) or self._stdlib_http(url, ips[0], resolver)
        result.ips = result.ips or ips
        if any(is_filter_ip(ip) for ip in result.ips):
            result.filtered = f"اتصال به نشانی فیلترینگ: {', '.join(result.ips)}"
        self.store.record_outgoing("http", url, resolver, str(result.status) if result.status else result.error, result.transport)
        location = result.headers.get("location", "")
        if result.status in (301, 302, 303, 307, 308) and location:
            target = canonicalize_url(urljoin(url, location))
            target_host = host_of(target)
            if target and (is_filter_ip(target_host) or target_host.endswith("peyvandha.ir")):
                result.filtered = f"تغییر مسیر به صفحهٔ فیلترینگ ({target_host})"
            elif target and hop >= 6:
                result.redirect_blocked = "بیش از ۶ تغییر مسیر"
            elif target:
                ok, reason = self.policy.allow(target, discovered_from=url)
                if not ok:
                    result.redirect_blocked = f"{target_host}: {reason}"
                    self.store.record_outgoing("blocked", target, "-", reason, "redirect not followed")
                else:
                    follow = self.fetch(target, discovered_from=url, resolver=resolver, hop=hop + 1)
                    follow.elapsed += result.elapsed
                    return follow
        return result

    def _stdlib_http(self, url: str, ip: str, resolver: str) -> FetchResult:
        """Fallback when the httpx binary is absent: connection pinned to the explicitly resolved IP."""
        name = "stdlib-pinned (fallback: httpx binary missing)"
        parts = urlsplit(url)
        host = parts.hostname or ""
        port = parts.port or (443 if parts.scheme == "https" else 80)
        path = (parts.path or "/") + ("?" + parts.query if parts.query else "")
        started = time.monotonic()
        tls_invalid = False
        for verify in (True, False):
            try:
                sock = socket.create_connection((ip, port), self.cfg.timeout)
                if parts.scheme == "https":
                    context = ssl.create_default_context() if verify else ssl._create_unverified_context()
                    sock = context.wrap_socket(sock, server_hostname=host)
                conn = http.client.HTTPConnection(host, port, timeout=self.cfg.timeout)
                conn.sock = sock
                conn.request("GET", path, headers={"Host": parts.netloc, "User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5",
                                                   "Accept-Encoding": "gzip", "Connection": "close"})
                response = conn.getresponse()
                raw = response.read(self.cfg.max_body)
                conn.close()
                if "gzip" in (response.getheader("Content-Encoding") or "").lower():
                    try:
                        raw = zlib.decompressobj(16 + zlib.MAX_WBITS).decompress(raw)
                    except zlib.error:
                        pass
                ctype = response.getheader("Content-Type") or ""
                match = re.search(r"charset=([\w-]+)", ctype, re.I) or re.search(rb"charset=[\"']?([\w-]+)", raw[:2048], re.I)
                charset = match.group(1) if match else "utf-8"
                charset = charset.decode("ascii", "replace") if isinstance(charset, bytes) else charset
                try:
                    body = raw.decode(charset, errors="replace")
                except LookupError:
                    body = raw.decode("utf-8", errors="replace")
                return FetchResult(url=url, status=response.status, headers={k.lower(): v for k, v in response.getheaders()}, body=body,
                                   elapsed=time.monotonic() - started, resolver=resolver, ips=[ip], transport=name, content_type=ctype, tls_invalid=tls_invalid)
            except ssl.SSLCertVerificationError:
                tls_invalid = True
                continue
            except Exception as error:
                return FetchResult(url=url, elapsed=time.monotonic() - started, resolver=resolver, ips=[ip], error=f"{type(error).__name__}: {error}"[:200], transport=name)
        return FetchResult(url=url, elapsed=time.monotonic() - started, resolver=resolver, ips=[ip], error="tls-failure", transport=name)

    def browser_info(self) -> dict:
        path = self.cfg.browser_path
        if not path:
            found = sorted(Path(self.cfg.browsers_dir).glob("chromium_headless_shell-*/chrome-linux/headless_shell"))
            path = str(found[-1]) if found else ""
        if not path or not Path(path).is_file():
            return {"bundled": False, "runnable": False, "detail": "no headless browser provisioned"}
        _rc, out, _err = self.tools.run(["ldd", path], 15)
        missing = [line.split()[0] for line in out.splitlines() if "not found" in line]
        return {"bundled": True, "path": path, "runnable": not missing, "missingLibraries": missing}

    def headless(self, url: str) -> FetchResult:
        """Last resort. Same-host requests only, explicit DNS mapping, no downloads, no CAPTCHA solving, no login."""
        name = "playwright-headless-chromium"
        if self._headless_error:
            return FetchResult(url=url, error=self._headless_error, transport=name)
        started = time.monotonic()
        host = host_of(url)
        try:
            if Path(self.cfg.browsers_dir).is_dir():
                os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", self.cfg.browsers_dir)
            from playwright.sync_api import sync_playwright
            rules = []
            if not parse_ip(host):
                ips = []
                for resolver in self.resolvers[:3]:
                    ips = self.resolve(host, resolver)
                    if ips:
                        break
                if not ips or any(is_filter_ip(ip) for ip in ips):
                    return FetchResult(url=url, error="dns-no-answer", transport=name)
                rules.append(f"MAP {host} {ips[0]}")
            rules.append("MAP * ~NOTFOUND")   # the browser can never resolve anything on its own
            args = ["--host-resolver-rules=" + ", ".join(rules), "--proxy-server=direct://", "--disable-background-networking", "--disable-component-update",
                    "--disable-sync", "--no-first-run", "--disable-default-apps", "--disable-domain-reliability", "--disable-client-side-phishing-detection",
                    "--disable-features=OptimizationHints,MediaRouter,Translate,DnsOverHttps"]
            with sync_playwright() as play:
                browser = play.chromium.launch(headless=True, executable_path=self.cfg.browser_path, args=args)
                context = browser.new_context(accept_downloads=False, service_workers="block")
                page = context.new_page()

                def route(handler):
                    target = handler.request.url
                    if host_of(target) == host and self.policy.allow(target, url)[0]:
                        self.store.record_outgoing("browser", target, "host-rule", "allowed", name)
                        handler.continue_()
                    else:
                        self.store.record_outgoing("blocked", target[:300], "-", "cross-host-in-browser", "aborted")
                        handler.abort()
                page.route("**/*", route)
                response = page.goto(url, wait_until="domcontentloaded", timeout=int(self.cfg.timeout * 1000))
                try:
                    page.wait_for_load_state("networkidle", timeout=5000)
                except Exception:
                    pass
                body = page.content()
                status = response.status if response else 0
                browser.close()
            return FetchResult(url=url, status=status, body=body, elapsed=time.monotonic() - started, resolver="host-rule", transport=name, content_type="text/html")
        except Exception as error:
            message = f"headless-unavailable: {str(error).strip().splitlines()[0][:160]}"
            if "goto" not in str(error).lower() and "timeout" not in str(error).lower() and "net::" not in str(error):
                self._headless_error = message   # launch problem: do not retry for every page
            return FetchResult(url=url, elapsed=time.monotonic() - started, error=message, transport=name)

    # ---- shutdown gate -------------------------------------------------------
    def _probe(self, kind: str, target: str) -> dict:
        """tcp://host:port = bare connect; tls://ip:port#hostname = handshake with certificate validation
        (a middlebox can fake the former, not the latter). No HTTP request is ever sent."""
        started = time.monotonic()
        scheme = target.split("://", 1)[0] if "://" in target else "tcp"
        rest, _, sni = target.split("://", 1)[-1].partition("#")
        raw = rest.split("/", 1)[0]
        host, port = split_resolver(raw) if ":" in raw else (raw, 80 if scheme == "http" else 443)
        timeout = self.cfg.canary_timeout if kind == "canary" else 1.5 if kind == "guard" else self.cfg.control_timeout
        ok, ambiguous, detail = False, False, ""
        addresses = [host] if parse_ip(host) else []
        if not addresses:
            for resolver in self.resolvers[:2]:
                addresses = self.resolve(host, resolver, quick=True)
                if addresses:
                    break
            if not addresses:
                detail = "dns-no-answer"
            elif any(is_filter_ip(a) for a in addresses):
                addresses, detail = [], "filtered-dns"
        if addresses:
            try:
                sock = socket.create_connection((addresses[0], port), timeout)
                if scheme == "tls":
                    try:
                        with ssl.create_default_context().wrap_socket(sock, server_hostname=sni or host):
                            ok, detail = True, f"tls-verified {sni or host} @ {addresses[0]}:{port}"
                    except (ssl.SSLError, OSError) as error:
                        ambiguous, detail = True, f"tcp-answered but TLS for {sni or host} not verified ({type(error).__name__})"
                        try:
                            sock.close()
                        except OSError:
                            pass
                else:
                    sock.close()
                    ok, detail = True, f"tcp-open {addresses[0]}:{port}"
            except OSError as error:
                detail = f"tcp-failed {addresses[0]}:{port} ({type(error).__name__})"
        return {"kind": kind, "target": target, "ok": ok, "ambiguous": ambiguous, "detail": detail, "ms": int((time.monotonic() - started) * 1000)}

    def evaluate_gate(self, force: bool = False) -> dict:
        cached = self.store.kv_get("gate")
        if cached and not force and time.time() - cached.get("checkedAt", 0) < self.cfg.gate_ttl:
            return cached
        controls = list(self.cfg.domestic_controls)
        if not self.cfg.harness:
            for site_url in self.store.recent_working(3):
                parts = urlsplit(site_url)
                controls.append(f"tcp://{parts.hostname}:{parts.port or (443 if parts.scheme == 'https' else 80)}")
        probes: list[dict] = []
        if self.cfg.canaries:
            jobs = [("canary", t) for t in self.cfg.canaries[:5]]
            if not self.cfg.harness:
                # TEST-NET-1 (RFC 5737) can never answer. If it does, a middlebox completes TCP handshakes
                # for everything (idea: Danialsamadi/iran-internet-monitor).
                jobs.append(("guard", "tcp://192.0.2.1:443"))
            with ThreadPoolExecutor(max_workers=len(jobs)) as pool:
                probes = list(pool.map(lambda job: self._probe(*job), jobs))
        canaries = [p for p in probes if p["kind"] == "canary"]
        verified = any(p["ok"] and p["detail"].startswith("tls-verified") for p in canaries)
        bare_open = any(p["ok"] for p in canaries)
        faked = any(p["ambiguous"] for p in canaries) or any(p["ok"] for p in probes if p["kind"] == "guard")
        if self.cfg.canaries and not (verified or bare_open or faked):
            # Domestic hosts are only asked once no foreign canary answered at all.
            jobs = [("control", t) for t in list(dict.fromkeys(controls))[:6]]
            with ThreadPoolExecutor(max_workers=len(jobs)) as pool:
                probes += list(pool.map(lambda job: self._probe(*job), jobs))
        for probe in probes:
            self.store.record_outgoing("gate-" + probe["kind"], probe["target"], "-",
                                       "open" if probe["ok"] else ("answered-unverified" if probe["ambiguous"] else "no-connection"), probe["detail"])
        control_open = any(p["ok"] for p in probes if p["kind"] == "control")
        international = "اتصال بین‌المللی برقرار است. این برنامه فقط در زمان قطعی کار می‌کند: هیچ سایت، صفحه یا نتیجه‌ای ثبت نمی‌شود."
        if not self.cfg.canaries:
            state, message = "unconfigured", "هیچ نشانگر اتصال بین‌المللی تنظیم نشده است؛ برای ایمنی، ثبت و خزش قفل است."
        elif verified:
            state, message = "international", international
        elif faked:
            state, message = "inconclusive", ("چیزی در شبکه به اتصال‌ها پاسخ می‌دهد ولی مقصد واقعی نیست (واسطهٔ شبکه، پورتال ورود یا ساعت نادرست دستگاه)؛ "
                                              "نه قطعی اثبات شد و نه اتصال بین‌المللی. برای ایمنی، ثبت قفل می‌ماند.")
        elif bare_open:
            state, message = "international", international
        elif control_open:
            state, message = "shutdown", "قطعی بین‌المللی تأیید شد: منابع داخلی در دسترس‌اند و هیچ نشانگر خارجی پاسخ نداد."
        else:
            state, message = "inconclusive", "نه نشانگرهای خارجی پاسخ دادند و نه هیچ منبع داخلی؛ شاید دستگاه اصلاً آفلاین است. برای ایمنی، ثبت قفل می‌ماند."
        result = {"state": state, "canWrite": state == "shutdown", "message": message, "checkedAt": time.time(), "checkedAtIso": iso(time.time()), "probes": probes}
        self.store.kv_set("gate", result)
        return result

    def ensure_shutdown(self) -> dict:
        state = self.evaluate_gate()
        if not state["canWrite"]:
            raise GateBlocked(state)
        return state

    # ---- classification ------------------------------------------------------
    def classify(self, r: FetchResult, doc: Doc | None) -> Verdict:
        """Order matters: filtering evidence first (an HTTP 200 block page is never Working),
        then 'nothing answered', then 'answered but unreadable', and only then Working.
        Mere mentions of captcha/filtering inside a readable page never downgrade it."""
        low = (r.body or "")[:400_000].lower()
        visible = len(doc.body) if doc else 0
        if r.filtered:
            return Verdict("filtered", r.filtered)
        if low:
            if IFRAME_FILTER.search(low):
                return Verdict("filtered", "iframe تزریق‌شده به نشانی فیلترینگ (10.10.34.0/24 / peyvandha.ir)")
            for name, kind, pattern in self.fingerprints:
                if "iframe" not in pattern and visible > 1500:
                    continue   # weak text patterns only count on tiny block-page-sized documents
                if (kind == "contains" and pattern in low) or (kind == "prefix" and low.startswith(pattern)) or (kind == "full" and low.strip() == pattern):
                    return Verdict("filtered", f"اثر انگشت صفحهٔ فیلترینگ ({name})")
            if doc and (re.fullmatch(r"10\.10\.34\.\d{1,3}", doc.title.strip()) or re.search(r"url\s*=\s*https?://(10\.10\.34\.|[^;\s]*peyvandha\.ir)", doc.refresh, re.I)):
                return Verdict("filtered", "عنوان/تغییر مسیر صفحه به نشانی فیلترینگ اشاره دارد")
        if r.blocked:
            return Verdict("unknown", f"طبق قواعد منابع مجاز باز نشد ({r.error})")
        if not r.status:
            if r.error == "private-address":
                return Verdict("unknown", f"نام دامنه به نشانی محلی/خصوصی اشاره می‌کند ({', '.join(r.ips)})؛ باز نشد")
            return Verdict("unreachable", r.error or "هیچ پاسخی دریافت نشد")
        if r.status in (401, 407):
            return Verdict("unknown", f"سرور پاسخ داد ولی ورود می‌خواهد (HTTP {r.status})")
        if r.status in (403, 429) or r.status >= 500:
            return Verdict("unknown", f"سرور پاسخ داد ولی محتوا خوانده نشد (HTTP {r.status})")
        if 300 <= r.status < 400:
            return Verdict("unknown", f"تغییر مسیر دنبال نشد (HTTP {r.status}؛ {r.redirect_blocked or 'بدون مقصد'})")
        if r.status >= 400:
            return Verdict("unknown", f"سرور پاسخ داد ولی این نشانی محتوایی ندارد (HTTP {r.status})")
        if not text_like(r.content_type):
            return Verdict("working", f"سرور محتوای غیرمتنی برگرداند (HTTP {r.status}، {r.content_type})")
        if not low.strip():
            return Verdict("unknown", f"پاسخ خالی (HTTP {r.status})")
        if visible < 700:
            if any(marker in low for marker in CHALLENGE_HTML) or (doc and any(marker in doc.body for marker in CHALLENGE_TEXT)):
                return Verdict("unknown", "صفحهٔ CAPTCHA / ضدربات؛ محتوا خوانده نشد و دور زده نمی‌شود")
            if doc and doc.password:
                return Verdict("unknown", "صفحهٔ ورود؛ محتوای عمومی خوانده نشد")
        flags = ["slow"] if r.elapsed > self.cfg.slow_threshold else []
        if visible < 60 and doc and doc.scripts:
            return Verdict("working", f"سرور خودِ سایت پاسخ داد (HTTP {r.status}) ولی متن صفحه با JavaScript ساخته می‌شود", flags + ["incomplete"], True)
        reason = f"محتوای خود سایت خوانده شد (HTTP {r.status}، {visible} نویسه، {r.elapsed:.2f}s)"
        if r.tls_invalid:
            reason += "؛ گواهی TLS نامعتبر است"
        if doc and doc.foreign_assets:
            reason += f"؛ {doc.foreign_assets} دارایی روی میزبان خارجی است (بررسی نشد)"
        return Verdict("working", reason, flags)

    def _render(self, r: FetchResult, doc: Doc | None, v: Verdict):
        """JS-only shell: give the bundled browser one chance to read it."""
        if not (v.status == "working" and v.js_shell):
            return r, doc, v
        rendered = self.headless(r.url)
        if not rendered.status:
            v.reason += f" ({rendered.error})"
            return r, doc, v
        rendered.elapsed += r.elapsed
        new_doc = extract(rendered.body, rendered.url)
        new_v = self.classify(rendered, new_doc)
        return (rendered, new_doc, new_v) if new_v.status != "unreachable" else (r, doc, v)

    def _finalize(self, site_id: int, v: Verdict, r: FetchResult, extra_flags=(), title: str | None = None) -> None:
        site = self.store.site_by_id(site_id)
        fails = 0 if v.status == "working" else (site["fail_count"] + 1 if v.status == "unreachable" else site["fail_count"])
        wait = {"working": 86400.0, "unknown": 6 * 3600.0, "filtered": 12 * 3600.0}.get(v.status) or min(900.0 * 2 ** min(fails, 6), 12 * 3600.0)
        self.store.finalize_check(site_id, v.status, v.reason, ",".join(sorted(set(v.flags) | set(extra_flags))), r.elapsed if r.status else None,
                                  time.time() + wait, fails, title)

    # ---- verification ----------------------------------------------------------
    def variants(self, url: str) -> list[str]:
        """Only the requested alternatives: other scheme, with/without www. No path guessing."""
        parts = urlsplit(canonicalize_url(url))
        host = parts.hostname or ""
        hosts = [host] if parse_ip(host) else [host, host[4:] if host.startswith("www.") else "www." + host]
        result: list[str] = []
        for scheme in (parts.scheme, "http" if parts.scheme == "https" else "https"):
            for name in hosts:
                netloc = name + (f":{parts.port}" if parts.port else "")
                candidate = canonicalize_url(f"{scheme}://{netloc}{parts.path or '/'}" + (f"?{parts.query}" if parts.query else ""))
                if candidate and candidate not in result:
                    result.append(candidate)
        return result

    def add_source(self, url: str) -> dict:
        self.ensure_shutdown()
        url = canonicalize_url(url)
        if not url:
            raise ValueError("نشانی نامعتبر است")
        self.policy.allowed_hosts.add(site_key(host_of(url)))   # an explicit user source
        ok, why = self.policy.allow(url)
        if not ok:
            raise ValueError(f"این نشانی طبق قواعد منابع مجاز پذیرفته نمی‌شود ({why})")
        site_id = self.store.add_site(url, "user")
        return {"ok": True, "id": site_id, "url": url}

    def verify(self, url: str) -> dict:
        self.ensure_shutdown()
        url = canonicalize_url(url)
        if not url:
            raise ValueError("نشانی نامعتبر است")
        site = self.store.site_by_url(url)
        site_id = int(site["id"]) if site else int(self.add_source(url)["id"])
        self.refresh_policy()
        self.store.set_checking(site_id, True)
        try:
            return self._verify(site_id, url)
        finally:
            self.store.set_checking(site_id, False)

    def _verify(self, site_id: int, url: str) -> dict:
        attempts: list[dict] = []
        best = None
        winner = None
        deadline = time.time() + self.cfg.verify_deadline

        def note(target: str, r: FetchResult, v: Verdict) -> None:
            attempts.append({"url": target, "status": v.status, "reason": v.reason, "httpStatus": r.status, "loadTime": round(r.elapsed, 3),
                             "resolver": r.resolver, "transport": r.transport})
            self.store.record_attempt(site_id, url, target, v.status, v.reason, r.status, r.elapsed, r.resolver, r.transport)

        for variant in self.variants(url):
            move_on = False
            for resolver in self.resolvers[:4]:
                next_resolver = False
                for attempt in range(self.cfg.retries + 1):
                    if time.time() > deadline:
                        move_on = True
                        break
                    r = self.fetch(variant, resolver=resolver)
                    doc = extract(r.body, r.url) if r.body else None
                    v = self.classify(r, doc)
                    r, doc, v = self._render(r, doc, v)
                    note(variant, r, v)
                    if v.status == "working":
                        winner = (r, doc, v)
                        break
                    if best is None or RANK[v.status] > RANK[best[0].status]:
                        best = (v, r)
                    if r.error in ("dns-no-answer", "filtered-dns", "private-address"):
                        next_resolver = True   # another domestic resolver may answer differently
                        break
                    if r.status or r.blocked or r.filtered:
                        move_on = True         # a real HTTP answer: other resolvers cannot change it
                        break
                    if attempt < self.cfg.retries and not self.cfg.harness:
                        time.sleep(min(2.0 * (attempt + 1), 6.0))   # transport failure: wait, retry
                if winner or move_on or not next_resolver:
                    break
            if winner:
                break
        if not winner and (best is None or best[0].status != "filtered"):
            target = next((a["url"] for a in attempts if a["httpStatus"]), url)
            r = self.headless(target)
            if not r.error.startswith("headless-unavailable"):
                doc = extract(r.body, r.url) if r.body else None
                v = self.classify(r, doc)
                note(target, r, v)
                if v.status == "working":
                    winner = (r, doc, v)
                elif best is None or RANK[v.status] > RANK[best[0].status]:
                    best = (v, r)
            else:
                attempts.append({"url": target, "status": "skipped", "reason": r.error, "httpStatus": 0, "loadTime": 0, "resolver": "-", "transport": r.transport})
        if winner:
            r, doc, v = winner
            extra = []
            if doc and text_like(r.content_type):
                bad, checked = self._assets(r, doc)
                if bad:
                    extra.append("incomplete")
                    v.reason += f"؛ {bad} از {checked} دارایی همان سایت بار نشد"
                if not v.js_shell:
                    self.process_page(r.url, r, doc, 0, site_id)
            self._finalize(site_id, v, r, extra, doc.title if doc else None)
            flags = sorted(set(v.flags) | set(extra))
        else:
            v, r = best if best else (Verdict("unreachable", "هیچ پاسخی دریافت نشد"), FetchResult(url=url))
            self._finalize(site_id, v, r)
            flags = v.flags
        site = self.store.site_by_id(site_id)
        return {"ok": True, "url": url, "status": site["status"], "engineStatus": v.status, "reason": site["reason"], "flags": flags,
                "loadTime": round(r.elapsed, 3) if r.status else None, "attempts": attempts}

    def _assets(self, r: FetchResult, doc: Doc) -> tuple[int, int]:
        host, bad, checked = host_of(r.url), 0, 0
        for asset in dict.fromkeys(doc.assets):
            if checked >= 4:
                break
            target = canonicalize_url(asset)
            if not target or host_of(target) != host:
                continue
            checked += 1
            answer = self.fetch(target, discovered_from=r.url)
            if not answer.blocked and (not answer.status or answer.status >= 400):
                bad += 1
        return bad, checked

    # ---- indexing ----------------------------------------------------------------
    def process_page(self, url: str, r: FetchResult, doc: Doc, depth: int, site_id: int) -> dict:
        page_id = self.store.save_page(url, site_id, doc.title, doc.body, doc.anchors, depth, r.status)
        links = doc.links[:600]
        self.store.replace_links(page_id, links)
        text = doc.body
        if r.body and len(r.body) < 1_500_000 and "<" in r.body:
            try:
                import trafilatura   # main-content extraction keeps menus/footers out of the tags
                main = trafilatura.extract(r.body, include_comments=False, favor_recall=True)
                if main and len(main) > 200:
                    text = main
            except Exception:
                pass
        domain = site_key(host_of(url))
        tags = [(tag, score) for tag, score in self.tagger.tags(text, doc.title, url)
                if (normalize_persian(tag), url) not in self.wrong_url and (normalize_persian(tag), domain) not in self.wrong_domain]
        self.store.set_page_tags(site_id, page_id, tags)
        added = 0
        for link, _text in links:      # the database grows from links on verified pages
            key = site_key(host_of(link))
            if added >= 100 or key in self.policy.allowed_hosts or not self.policy.allow(link, discovered_from=url)[0]:
                continue
            parts = urlsplit(link)
            self.store.add_site(f"{parts.scheme}://{parts.netloc}/", "discovered")
            self.policy.allowed_hosts.add(key)
            added += 1
        return {"page_id": page_id, "url": url, "title_norm": normalize_persian(doc.title), "body": doc.body, "links": links}

    def _handle_page(self, url: str, depth: int, r: FetchResult):
        """Classify and index one fetched page. Returns (info | None, verdict)."""
        final = r.url or url
        if r.blocked:
            return None, Verdict("skipped", r.error)
        doc = extract(r.body, final) if r.body else None
        v = self.classify(r, doc)
        r, doc, v = self._render(r, doc, v)
        site_id = self.store.site_for_url(final, "discovered")
        self.store.record_attempt(site_id, final, url, v.status, v.reason, r.status, r.elapsed, r.resolver, r.transport)
        site = self.store.site_by_id(site_id)
        own = site["url"] in (final, url)
        if v.status != "working":
            if own:
                self._finalize(site_id, v, r)
            return None, v
        # A readable inner page proves the site itself opens.
        if own or site["status"] in ("unverified", "unreachable", "unknown"):
            if not own:
                v = Verdict("working", f"صفحهٔ داخلی خوانده شد: {final}", v.flags, v.js_shell)
            self._finalize(site_id, v, r, title=doc.title if (doc and own) else None)
        if v.js_shell or doc is None or not text_like(r.content_type):
            return None, Verdict("working", "محتوای غیرمتنی یا وابسته به JavaScript؛ نمایه نشد")
        return self.process_page(final, r, doc, depth, site_id), v

    # ---- robots.txt ------------------------------------------------------------------
    def _robots(self, url: str, parent: str):
        parts = urlsplit(url)
        origin = f"{parts.scheme}://{parts.netloc}"
        if origin in self._robots_cache:
            return self._robots_cache[origin]
        host = parts.hostname or ""
        row = self.store.robots_get(origin)
        if row is None or time.time() - row["robots_at"] > 86400:
            answer = self.fetch(origin + "/robots.txt", discovered_from=parent or url)
            text = answer.body if answer.status == 200 and "<html" not in answer.body[:500].lower() else ""
            parser = robotparser.RobotFileParser()
            parser.parse(text.splitlines())
            delay = parser.crawl_delay(ROBOTS_AGENT)
            self.store.robots_set(origin, text[:100_000], float(delay) if delay else None)
        else:
            text = row["robots"] or ""
            parser = robotparser.RobotFileParser()
            parser.parse(text.splitlines())
            delay = row["crawl_delay"]
        if delay:
            self._crawl_delay[host] = float(delay)
        disallow, applies = [], False
        for line in text.splitlines():
            key, _, value = line.split("#", 1)[0].partition(":")
            key, value = key.strip().lower(), value.strip()
            if key == "user-agent":
                applies = value == "*" or value.lower() in ROBOTS_AGENT.lower()
            elif key == "disallow" and applies and value:
                disallow.append("^https?://[^/]+" + re.escape(value).replace(r"\*", ".*").replace(r"\$", "$"))
        self._robots_cache[origin] = (parser, disallow)
        return self._robots_cache[origin]

    def _robots_ok(self, url: str, parent: str) -> bool:
        try:
            return self._robots(url, parent)[0].can_fetch(ROBOTS_AGENT, url)
        except Exception:
            return True

    # ---- search ----------------------------------------------------------------------
    def _result(self, row, q: str) -> dict:
        body, title_norm, url_norm = row["body"] or "", row["title_norm"] or "", row["url_norm"] or ""
        offset = body.find(q)
        section = None
        if offset >= 0:
            section = pick_section(json.loads(row["anchors"] or "[]"), offset)
            start = max(0, offset - 90)
            end = offset + len(q) + 170
            snippet = ("… " if start else "") + body[start:end] + (" …" if end < len(body) else "")
        else:
            snippet = body[:220]
        path_norm = url_norm.split("?")[0]
        score = (4 if q in path_norm else 0) + (2 if q in title_norm else 0) + (1 if offset >= 0 else 0)
        return {"id": row["id"], "url": row["url"], "exactUrl": row["url"] + ("#" + quote(section, safe="") if section else ""),
                "title": row["title"] or row["domain"] or row["url"], "domain": row["domain"] or host_of(row["url"]), "section": section,
                "snippet": snippet, "matchIn": "url" if q in path_norm else "title" if q in title_norm else "body", "depth": row["depth"],
                "status": row["status"] or "working", "flags": [f for f in (row["flags"] or "").split(",") if f], "loadTime": row["load_time"],
                "crawledAt": iso(row["crawled_at"]), "siteId": row["site_id"], "tags": [], "_score": score}

    def search(self, query: str) -> dict:
        """Instant, read-only answer from the local index. Never touches the network."""
        raw = (query or "").strip()
        q = normalize_persian(raw)
        if not q:
            raise ValueError("عبارت جستجو خالی است")
        deleted_domains, deleted_urls = self.store.deleted_sets()
        wrong_url, wrong_domain = self.store.wrong_tags()
        results, hidden = [], 0
        for row in self.store.search_pages(q, 400):
            if (row["domain"] or "") in deleted_domains or row["url"] in deleted_urls or host_of(row["url"]) == BERTINA_HOST:
                continue
            if row["status"] in ("filtered", "unreachable"):
                hidden += 1     # only Working and Unknown sites are shown
                continue
            results.append(self._result(row, q))
        results.sort(key=lambda item: (-item["_score"], item["depth"]))
        results = results[:100]
        page_tags = self.store.tags_for("page_id", [r["id"] for r in results], 8)
        site_tags = self.store.tags_for("site_id", list({r["siteId"] for r in results if r["siteId"]}), 6)
        for item in results:
            merged = list(dict.fromkeys(page_tags.get(item["id"], []) + site_tags.get(item["siteId"], [])))
            item["tags"] = [t for t in merged if (normalize_persian(t), item["url"]) not in wrong_url and (normalize_persian(t), item["domain"]) not in wrong_domain][:8]
            item.pop("_score")
        stats = self.store.stats()
        last = self.store.last_job_for(q)
        sites = len({r["domain"] for r in results})
        if results:
            message = f"در {len(results)} صفحه از {sites} سایت یافت شد (از میان {stats['pages']} صفحهٔ ذخیره‌شده)."
        elif last:
            message = (f"«{raw}» در {last['pages_scanned']} صفحه‌ای که برای این عبارت اسکن شد و در کل {stats['pages']} صفحهٔ ذخیره‌شده یافت نشد. "
                       "دربارهٔ صفحاتی که اسکن نشده‌اند هیچ ادعایی نمی‌شود.")
        else:
            message = f"در {stats['pages']} صفحهٔ ذخیره‌شده یافت نشد و هنوز خزشی برای این عبارت انجام نشده است."
        return {"ok": True, "query": raw, "results": results, "hiddenUnavailable": hidden, "indexedPages": stats["pages"], "message": message,
                "lastJob": self._job_view(last) if last else None}

    # ---- crawl jobs ------------------------------------------------------------------
    def _job_view(self, job) -> dict:
        job = dict(job)
        alive = bool(job["heartbeat_at"] and time.time() - job["heartbeat_at"] < 180)
        status = "stalled" if job["status"] in ("running", "pausing") and not alive else job["status"]
        return {"id": job["id"], "query": job["query"], "status": status, "depthLimit": job["depth_limit"], "pageLimit": job["page_limit"],
                "pagesScanned": job["pages_scanned"], "foundCount": job["found_count"], "message": job["message"], "complete": bool(job["complete"]),
                "createdAt": job["created_at"], "updatedAt": job["updated_at"]}

    def crawl_start(self, query: str, depth: int | None = None, page_limit: int | None = None) -> dict:
        self.ensure_shutdown()
        raw = (query or "").strip()
        q = normalize_persian(raw)
        if not q:
            raise ValueError("عبارت جستجو خالی است")
        active = self.store.active_job()
        if active:
            return {"ok": False, "error": f"خزش «{active['query']}» هنوز در حال اجراست؛ برای رعایت نرخ درخواست، هم‌زمان فقط یک خزش اجرا می‌شود.", "jobId": active["id"]}
        depth = self.cfg.depth_limit if depth is None else min(12, max(0, depth))
        page_limit = self.cfg.page_limit if page_limit is None else min(5000, max(1, page_limit))
        job_id = self.store.create_job(raw, depth, page_limit)
        if self.cfg.use_bertina and not self.cfg.harness:
            self.store.enqueue(job_id, canonicalize_url(BERTINA_URL.format(query=quote(raw))), 0, "", 1)
        for url, priority in self.store.seed_candidates(q):
            self.store.enqueue(job_id, url, 0, "", priority)
        return {"ok": True, "jobId": job_id, "seeds": self.store.queue_counts(job_id).get("pending", 0)}

    def run_job(self, job_id: int) -> dict:
        job = self.store.job(job_id)
        if not job:
            raise ValueError("job not found")
        if job["status"] in ("done", "paused"):
            return self.job_status(job_id)      # a pause issued before the worker started is honoured
        if job["status"] == "running" and job["worker_pid"] != os.getpid() and job["heartbeat_at"] and time.time() - job["heartbeat_at"] < 90:
            return self.job_status(job_id)      # another worker already owns this job
        try:
            self.ensure_shutdown()
        except GateBlocked as blocked:
            self.store.update_job(job_id, status="blocked", message=blocked.state["message"])
            raise
        q, depth_limit, page_limit = job["normalized_query"], job["depth_limit"], job["page_limit"]
        scanned = job["pages_scanned"]
        found = len(self.store.result_urls(job_id))
        found_before = found
        expanded = set(json.loads(job["expanded_hosts"] or "[]"))
        per_host: dict[str, int] = {}
        self.store.update_job(job_id, status="running", worker_pid=os.getpid(), heartbeat_at=time.time(), message="در حال خزش…")
        final, note, last_gate = "done", "", time.time()

        def skip(url: str, why: str) -> None:
            self.store.mark_queue(job_id, url, "skipped", why)

        def index(url: str, depth: int, r: FetchResult):
            final_url = r.url or url
            if host_of(final_url) == BERTINA_HOST:    # a results page: follow its links, never index it
                doc = extract(r.body, final_url) if r.status and r.body else None
                self.store.mark_queue(job_id, url, "done" if doc else "skipped", "bertina" if doc else f"bertina: {r.error or r.status}")
                return {"serp": True, "url": final_url, "links": [(u, t) for u, t in doc.links if host_of(u) != BERTINA_HOST]} if doc else None
            info, verdict = self._handle_page(url, depth, r)
            if info is None:
                skip(url, f"{verdict.status}: {verdict.reason}")
                return None
            self.store.mark_queue(job_id, url, "done", "")
            if final_url != url:
                self.store.enqueue(job_id, final_url, depth, url, 2)
                self.store.mark_queue(job_id, final_url, "done", "redirect-target")
            return info

        def after(info: dict, depth: int) -> None:
            nonlocal scanned, found
            if not info.get("serp"):
                scanned += 1
                host = host_of(info["url"])
                per_host[host] = per_host.get(host, 0) + 1
                if q in info["body"] or q in info["title_norm"] or q in normalize_persian(unquote(info["url"])):
                    self.store.add_result(job_id, info["url"], info["page_id"])
                    found = len(self.store.result_urls(job_id))
            if depth < depth_limit:
                for link, text in info["links"][:600]:
                    hot = q in normalize_persian(text) or q in normalize_persian(unquote(link))
                    self.store.enqueue(job_id, link, depth + 1, info["url"], 0 if hot else (1 if info.get("serp") else 2))
            self.store.update_job(job_id, pages_scanned=scanned, found_count=found, heartbeat_at=time.time())

        try:
            while True:
                if self.store.job(job_id)["status"] == "pausing":
                    final = "paused"
                    break
                if scanned >= page_limit:
                    note = f"سقف {page_limit} صفحه پر شد"
                    break
                if found - found_before >= self.cfg.result_limit:
                    note = f"سقف {self.cfg.result_limit} نتیجه پر شد"
                    break
                if time.time() - last_gate > self.cfg.gate_ttl:
                    try:
                        self.ensure_shutdown()
                        last_gate = time.time()
                    except GateBlocked as blocked:
                        final, note = "blocked", blocked.state["message"]
                        break
                item = self.store.next_queue(job_id)
                if not item:
                    break
                url, depth, parent = item["url"], item["depth"], item["parent"]
                host = host_of(url)
                ok, why = self.policy.allow(url, parent or None)
                if not ok:
                    skip(url, why)
                    continue
                if is_binary_url(url):
                    skip(url, "non-html-extension")
                    continue
                if per_host.get(host, 0) >= self.cfg.per_host_limit:
                    skip(url, "per-host-limit")
                    continue
                if host != BERTINA_HOST and not self._robots_ok(url, parent):
                    skip(url, "robots.txt")
                    continue
                page = self.store.get_page(url)
                if page and time.time() - page["crawled_at"] < self.cfg.page_ttl_hours * 3600:
                    self.store.mark_queue(job_id, url, "done", "reused-from-index")
                    after({"page_id": page["id"], "url": url, "title_norm": page["title_norm"], "body": page["body"], "links": self.store.page_links(page["id"])}, depth)
                    continue
                r = self.fetch(url, discovered_from=parent or None)
                if not r.status and not r.blocked and not r.filtered and r.error not in ("dns-no-answer", "private-address"):
                    again = self.fetch(url, discovered_from=parent or None)   # one polite retry
                    r = again if again.status else r
                info = index(url, depth, r)
                if info is None:
                    continue
                after(info, depth)
                if info.get("serp") or host in expanded or depth >= depth_limit or not self.tools.binary("katana"):
                    continue
                # One host may not eat the whole budget: sample each source, follow term-bearing links eagerly.
                budget = min(page_limit - scanned, self.cfg.per_host_limit - per_host.get(host, 0), max(8, page_limit // 6))
                if budget <= 0:
                    continue
                try:
                    out_scope = self._robots(info["url"], parent)[1]
                except Exception:
                    out_scope = []
                pages = self.tools.katana(info["url"], depth_limit - depth, budget, self.resolvers, self.delay_for(host), out_scope,
                                          lambda: self.store.job(job_id)["status"] == "pausing")
                depths = {info["url"]: depth, url: depth}
                self.store.record_outgoing("katana", info["url"], ",".join(self.resolvers[:3]), f"{len(pages or [])} responses", "projectdiscovery-katana (scoped same-host crawl)")
                if self.store.job(job_id)["status"] != "pausing":
                    # Only a crawl that ran to its own end counts as "this host is expanded";
                    # an interrupted one is repeated from the next page after resume.
                    expanded.add(host)
                    self.store.update_job(job_id, expanded_hosts=json.dumps(sorted(expanded)))
                for entry in pages or []:
                    if scanned >= page_limit or self.store.job(job_id)["status"] == "pausing":
                        break
                    endpoint, source = canonicalize_url(entry["url"]), canonicalize_url(entry["source"])
                    if not endpoint or host_of(endpoint) != host:
                        continue
                    level = depths.setdefault(endpoint, depths.get(source, depth) + 1)
                    if endpoint in (url, info["url"]) or level > depth_limit:
                        continue
                    self.store.enqueue(job_id, endpoint, level, source or info["url"], 2)
                    if self.store.queue_state(job_id, endpoint) != "pending":
                        continue
                    ok, why = self.policy.allow(endpoint, info["url"])
                    if not ok or is_binary_url(endpoint) or not self._robots_ok(endpoint, info["url"]):
                        skip(endpoint, why if not ok else "robots.txt-or-binary")
                        continue
                    kr = FetchResult(url=endpoint, status=entry["status"], headers=entry["headers"], body=entry["body"], resolver=",".join(self.resolvers[:2]),
                                     transport="projectdiscovery-katana", content_type=entry["headers"].get("content-type", ""))
                    self.store.record_outgoing("http", endpoint, kr.resolver, str(kr.status), kr.transport)
                    kinfo = index(endpoint, level, kr)
                    if kinfo:
                        after(kinfo, level)
        except Exception as error:   # never leave a job silently "running"
            final, note = "failed", f"{type(error).__name__}: {error}"[:300]
        pending = self.store.queue_counts(job_id).get("pending", 0)
        if final == "done":
            head = (f"در {found} صفحه یافت شد؛ {scanned} صفحه اسکن شد." if found else
                    f"در {scanned} صفحهٔ اسکن‌شده یافت نشد. دربارهٔ صفحات اسکن‌نشده هیچ ادعایی نمی‌شود.")
            message = head + (f" ({note}؛ {pending} نشانی هنوز در صف است.)" if note or pending else "")
        elif final == "paused":
            message = f"متوقف شد: {scanned} صفحه اسکن شده و {pending} نشانی در صف مانده است."
        else:
            message = note
        self.store.update_job(job_id, status=final, pages_scanned=scanned, found_count=found, complete=int(final == "done" and pending == 0),
                              message=message, heartbeat_at=time.time())
        return self.job_status(job_id)

    def job_status(self, job_id: int) -> dict:
        job = self.store.job(job_id)
        if not job:
            raise ValueError("job not found")
        answer = self.search(job["query"])
        return {"ok": True, "job": self._job_view(job), "results": answer["results"], "hiddenUnavailable": answer["hiddenUnavailable"],
                "indexedPages": answer["indexedPages"], "queue": self.store.queue_counts(job_id), "skipped": self.store.queue_notes(job_id)}

    def pause(self, job_id: int) -> dict:
        job = self.store.job(job_id)
        if not job:
            raise ValueError("job not found")
        alive = job["heartbeat_at"] and time.time() - job["heartbeat_at"] < 180
        if job["status"] in ("running", "queued", "pausing", "stalled"):
            self.store.update_job(job_id, status="pausing" if (job["status"] == "running" and alive) else "paused")
        return {"ok": True, "job": self._job_view(self.store.job(job_id))}

    def resume(self, job_id: int) -> dict:
        self.ensure_shutdown()
        job = self.store.job(job_id)
        if not job:
            raise ValueError("job not found")
        if job["status"] == "done" and job["complete"]:
            return {"ok": False, "error": "این خزش کامل شده است."}
        if job["status"] in ("running", "pausing") and job["heartbeat_at"] and time.time() - job["heartbeat_at"] < 90:
            return {"ok": True, "job": self._job_view(job)}     # already running: never start a second worker
        extra = {"page_limit": job["pages_scanned"] + self.cfg.page_limit} if job["pages_scanned"] >= job["page_limit"] else {}
        self.store.update_job(job_id, status="queued", message="در صف ادامه", **extra)
        return {"ok": True, "job": self._job_view(self.store.job(job_id))}

    # ---- overrides (permanent) --------------------------------------------------------
    def override(self, action: str, url: str | None, tag: str | None = None, scope: str = "domain") -> dict:
        self.ensure_shutdown()
        url = canonicalize_url(url) if url else None
        if not url:
            raise ValueError("نشانی لازم است")
        domain = site_key(host_of(url))
        if action == "delete":          # the whole site, forever
            self.store.add_override("delete", url, domain, None)
        elif action == "manual-working":
            self.store.add_override("manual-working", url, None if self.store.site_by_url(url) else domain, None)
        elif action == "wrong-tag":
            if not tag:
                raise ValueError("برچسب لازم است")
            self.store.add_override("wrong-tag", None if scope == "domain" else url, domain if scope == "domain" else None, tag)
        else:
            raise ValueError("unknown override")
        self.refresh_policy()
        return {"ok": True}

    # ---- views -------------------------------------------------------------------------
    def dashboard(self, query: str = "", status: str = "all", limit: int = 60, offset: int = 0) -> dict:
        rows, total = self.store.list_sites(query, status, min(200, max(1, limit)), max(0, offset))
        tags = self.store.tags_for("site_id", [r["id"] for r in rows], 8)
        wrong_url, wrong_domain = self.store.wrong_tags()
        now = time.time()
        sites = [{"id": r["id"], "url": r["url"], "domain": r["domain"], "title": r["title"], "status": r["status"], "reason": r["reason"],
                  "flags": [f for f in (r["flags"] or "").split(",") if f], "loadTime": r["load_time"], "lastCheckedAt": r["last_checked_at"],
                  "nextCheckAt": iso(r["next_check_at"]), "source": r["source"], "manualWorking": bool(r["manual_working"]),
                  "checking": bool(r["checking"] and now - r["checking"] < 900),
                  "tags": [t for t in tags.get(r["id"], []) if (normalize_persian(t), r["url"]) not in wrong_url and (normalize_persian(t), r["domain"]) not in wrong_domain]}
                 for r in rows]
        return {"ok": True, "sites": sites, "total": total, "stats": self.store.stats(), "jobs": [self._job_view(j) for j in self.store.jobs(12)],
                "gate": self.store.kv_get("gate"), "snapshot": self.store.kv_get("snapshot"),
                "settings": {"depth": self.cfg.depth_limit, "pageLimit": self.cfg.page_limit, "rateLimit": self.cfg.rate_limit, "timeout": self.cfg.timeout,
                             "retries": self.cfg.retries, "resultLimit": self.cfg.result_limit}}

    def site_detail(self, url: str) -> dict:
        site = self.store.site_by_url(url)
        if not site:
            return {"ok": False, "error": "site not found"}
        view = self.dashboard(site["url"], "all", 5)["sites"]
        return {"ok": True, "site": next((s for s in view if s["id"] == site["id"]), None), "history": self.store.history(site["id"])}

    def recheck_due(self, limit: int = 20) -> dict:
        """Periodic re-check (Unreachable with back-off first, then the unverified backlog)."""
        self.ensure_shutdown()
        done = []
        for url in self.store.due_sites(limit):
            try:
                outcome = self.verify(url)
                done.append({"url": url, "status": outcome["status"]})
            except GateBlocked:
                raise
            except Exception as error:
                done.append({"url": url, "error": str(error)[:120]})
        return {"ok": True, "checked": done}

    def report(self) -> dict:
        libraries = {}
        for name, module in (("dnspython", "dns"), ("pyahocorasick", "ahocorasick"), ("trafilatura", "trafilatura"), ("playwright", "playwright")):
            try:
                __import__(module)
                libraries[name] = True
            except Exception:
                libraries[name] = False
        tagger = self.tagger
        return {"ok": True, "outgoing": self.store.outgoing(300), "outgoingTotal": self.store.outgoing_count(),
                "tools": {name: bool(self.tools.binary(name)) for name in ("httpx", "dnsx", "katana")}, "python": libraries,
                "tagger": {"mode": tagger.mode, "terms": len(tagger.terms)}, "fts": self.store.fts_mode, "browser": self.browser_info(),
                "resolvers": self.resolver_info, "canaries": self.cfg.canaries, "domesticControls": self.cfg.domestic_controls,
                "fingerprints": [name for name, _kind, _pattern in self.fingerprints], "overrides": self.store.overrides(),
                "gate": self.store.kv_get("gate"), "userAgent": USER_AGENT}


# --------------------------------------------------------------------------
# CLI (one JSON document on stdout)
# --------------------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Jostar local shutdown-only engine")
    parser.add_argument("--db")
    for flag, kind in (("--timeout", float), ("--retries", int), ("--slow-threshold", float), ("--depth", int), ("--page-limit", int),
                       ("--result-limit", int), ("--rate-limit", float)):
        parser.add_argument(flag, type=kind)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("init")
    gate = sub.add_parser("gate"); gate.add_argument("--force", action="store_true")
    dash = sub.add_parser("dashboard"); dash.add_argument("--q", default=""); dash.add_argument("--status", default="all")
    dash.add_argument("--limit", type=int, default=60); dash.add_argument("--offset", type=int, default=0)
    for name in ("add", "check", "site"):
        sub.add_parser(name).add_argument("url")
    for name in ("search", "crawl-start"):
        sub.add_parser(name).add_argument("query")
    for name in ("crawl-run", "job", "pause", "resume"):
        sub.add_parser(name).add_argument("--job", type=int, required=True)
    over = sub.add_parser("override"); over.add_argument("action", choices=["delete", "wrong-tag", "manual-working"])
    over.add_argument("--url", required=True); over.add_argument("--tag"); over.add_argument("--scope", choices=["url", "domain"], default="domain")
    recheck = sub.add_parser("recheck-due"); recheck.add_argument("--limit", type=int, default=20)
    sub.add_parser("report")
    args = parser.parse_args(argv)

    cfg = Config.from_env()   # note: no flag or variable can enable loopback/mock mode here
    if args.db:
        cfg.db_path = args.db
    for attr, value in (("timeout", args.timeout), ("retries", args.retries), ("slow_threshold", args.slow_threshold), ("depth_limit", args.depth),
                        ("page_limit", args.page_limit), ("result_limit", args.result_limit), ("rate_limit", args.rate_limit)):
        if value is not None:
            setattr(cfg, attr, value)
    code, engine = 0, None
    try:
        engine = Engine(cfg)
        command = args.command
        if command == "init":
            output = {"ok": True, "tagger": {"mode": engine.tagger.mode, "terms": len(engine.tagger.terms)}, "stats": engine.store.stats(), "fts": engine.store.fts_mode}
        elif command == "gate":
            output = {"ok": True, "gate": engine.evaluate_gate(force=args.force)}
        elif command == "dashboard":
            output = engine.dashboard(args.q, args.status, args.limit, args.offset)
        elif command == "add":
            output = engine.add_source(args.url)
        elif command == "check":
            output = engine.verify(args.url)
        elif command == "site":
            output = engine.site_detail(args.url)
        elif command == "search":
            output = engine.search(args.query)
        elif command == "crawl-start":
            output = engine.crawl_start(args.query, args.depth, args.page_limit)
        elif command == "crawl-run":
            output = engine.run_job(args.job)
        elif command == "job":
            output = engine.job_status(args.job)
        elif command == "pause":
            output = engine.pause(args.job)
        elif command == "resume":
            output = engine.resume(args.job)
        elif command == "override":
            output = engine.override(args.action, args.url, args.tag, args.scope)
        elif command == "recheck-due":
            output = engine.recheck_due(args.limit)
        else:
            output = engine.report()
    except GateBlocked as blocked:
        output, code = {"ok": False, "error": blocked.state["message"], "gate": blocked.state}, 3
    except Exception as error:
        output, code = {"ok": False, "error": str(error) or type(error).__name__}, 2
    finally:
        if engine is not None:
            engine.store.close()
    print(json.dumps(output, ensure_ascii=False, default=str))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
