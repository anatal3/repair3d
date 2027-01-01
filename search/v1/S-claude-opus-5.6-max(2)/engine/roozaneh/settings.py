"""defaults.json plus data/settings.json (edited from the Settings page).

The anchors are foreign hosts used for ONE thing: noticing that the international
internet is back. Nothing is requested from them; the guard opens a TLS handshake
to the fixed address and checks that the certificate belongs to the name, which a
middlebox answering every SYN cannot fake. None is Google, a DNS service or a CDN.

The resolvers are Mirava's "local" list reduced to addresses that really are in
Iranian or national-intranet ranges; netinfo checks this again at every start.
"""
import copy
import json

from . import paths

DEFAULTS: dict = json.loads((paths.PKG / "defaults.json").read_text("utf-8"))
ANCHORS: list[dict] = DEFAULTS["anchors"]


def load() -> dict:
    merged = copy.deepcopy(DEFAULTS)
    try:
        merged.update(json.loads(paths.SETTINGS.read_text("utf-8")))
    except FileNotFoundError:
        pass
    except (ValueError, OSError):
        merged["_settings_error"] = True
    return merged
