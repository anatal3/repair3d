"""Compares every verdict of a rehearsal with what the fake network really did."""
from __future__ import annotations

import collections
import sqlite3
import sys

from tests.fake_iran import fate

EXPECTED = {
    "fine": {"working"}, "slow": {"working"}, "forbidden": {"unknown"}, "captcha": {"unknown"},
    "filtered-dns": {"filtered"}, "filtered-page": {"filtered"},
    "missing": {"unreachable"}, "closed": {"unreachable"},
}


def main(path: str) -> int:
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    table: collections.Counter = collections.Counter()
    wrong = []
    for host, status, reason in conn.execute("SELECT host, status, reason FROM sites WHERE status<>'unverified'"):
        kind = fate(host)
        table[(kind, status)] += 1
        if status not in EXPECTED[kind]:
            wrong.append((host, kind, status, reason))
    print("== What the fake network did, and what Peyda concluded")
    for (kind, status), count in sorted(table.items()):
        print(f"  {kind:14} {status:12} {count:6}  {'ok' if status in EXPECTED[kind] else 'WRONG'}")
    for row in wrong[:10]:
        print("  wrong:", *row)
    false_dead = sum(1 for _, kind, status, _ in wrong if status == "unreachable" and kind in ("fine", "slow", "forbidden", "captcha"))
    print(f"wrong verdicts: {len(wrong)} | open sites called unreachable: {false_dead}")
    return 1 if wrong else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
