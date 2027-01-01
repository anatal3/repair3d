/**
 * Aho-Corasick automaton — same algorithm as WojciechMula/pyahocorasick,
 * implemented natively so the app needs no Python runtime.
 *
 * The dictionary is persisted in the `dictionary` table (the "automaton
 * persisted to disk" requirement); the automaton itself is built once at
 * startup and cached in memory for instant loading.
 */

interface Node {
  next: Map<string, number>;
  fail: number;
  out: number[]; // pattern indices ending at this node (incl. via fail chain)
}

export class AhoCorasick {
  private nodes: Node[] = [];
  readonly patterns: string[] = [];

  constructor(patterns: string[]) {
    this.nodes = [{ next: new Map(), fail: 0, out: [] }];
    for (const p of patterns) {
      if (!p) continue;
      const idx = this.patterns.length;
      this.patterns.push(p);
      let v = 0;
      for (const ch of p) {
        let nxt = this.nodes[v].next.get(ch);
        if (nxt === undefined) {
          nxt = this.nodes.length;
          this.nodes[v].next.set(ch, nxt);
          this.nodes.push({ next: new Map(), fail: 0, out: [] });
        }
        v = nxt;
      }
      this.nodes[v].out.push(idx);
    }
    this.build();
  }

  private build() {
    const queue: number[] = [];
    // Depth-1 nodes fail to root.
    for (const child of this.nodes[0].next.values()) {
      this.nodes[child].fail = 0;
      queue.push(child);
    }
    while (queue.length) {
      const v = queue.shift()!;
      // Merge outputs of the failure link (suffix patterns).
      const failOut = this.nodes[this.nodes[v].fail].out;
      if (failOut.length) this.nodes[v].out.push(...failOut);
      for (const [ch, u] of this.nodes[v].next) {
        let f = this.nodes[v].fail;
        while (f !== 0 && !this.nodes[f].next.has(ch)) {
          f = this.nodes[f].fail;
        }
        this.nodes[u].fail = this.nodes[f].next.get(ch) ?? 0;
        if (this.nodes[u].fail === u) this.nodes[u].fail = 0;
        queue.push(u);
      }
    }
  }

  /** Scan text; returns Map<patternIndex, occurrenceCount>. */
  search(text: string): Map<number, number> {
    const hits = new Map<number, number>();
    let v = 0;
    for (const ch of text) {
      while (v !== 0 && !this.nodes[v].next.has(ch)) {
        v = this.nodes[v].fail;
      }
      v = this.nodes[v].next.get(ch) ?? 0;
      for (const idx of this.nodes[v].out) {
        hits.set(idx, (hits.get(idx) ?? 0) + 1);
      }
    }
    return hits;
  }

  get size() {
    return this.patterns.length;
  }
}

let cached: { key: string; ac: AhoCorasick } | null = null;

/** Build (or reuse) the automaton for a dictionary snapshot. */
export function getAutomaton(
  entries: { normalized: string }[],
): AhoCorasick {
  const key = entries.map((e) => e.normalized).join("|");
  if (cached && cached.key === key) return cached.ac;
  const ac = new AhoCorasick(entries.map((e) => e.normalized));
  cached = { key, ac };
  return ac;
}
