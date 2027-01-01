// Aho-Corasick multi-pattern matcher. A TypeScript port of the classic
// algorithm as implemented by pyahocorasick (https://github.com/WojciechMula/pyahocorasick,
// BSD-3). pyahocorasick itself is a CPython C extension, so it cannot be loaded
// in a Node.js process; this port keeps the same API shape
// (add_word / make_automaton / iter) and adds JSON persistence so the built
// automaton loads instantly from disk.

export interface AcMatch {
  end: number; // index of last char of the match (inclusive)
  start: number;
  value: string; // payload (tag)
  pattern: string;
}

interface Node {
  next: Map<string, number>;
  fail: number;
  out: number[]; // indices into patterns[]
}

interface SerializedAutomaton {
  version: 1;
  patterns: string[];
  values: string[];
  nodes: { n: [string, number][]; f: number; o: number[] }[];
}

export class AhoCorasick {
  private nodes: Node[] = [{ next: new Map(), fail: 0, out: [] }];
  private patterns: string[] = [];
  private values: string[] = [];
  private built = false;

  get size(): number {
    return this.patterns.length;
  }

  addWord(pattern: string, value: string): void {
    if (!pattern) return;
    let cur = 0;
    for (const ch of pattern) {
      let nxt = this.nodes[cur].next.get(ch);
      if (nxt === undefined) {
        nxt = this.nodes.length;
        this.nodes.push({ next: new Map(), fail: 0, out: [] });
        this.nodes[cur].next.set(ch, nxt);
      }
      cur = nxt;
    }
    const idx = this.patterns.length;
    this.patterns.push(pattern);
    this.values.push(value);
    this.nodes[cur].out.push(idx);
    this.built = false;
  }

  makeAutomaton(): void {
    const queue: number[] = [];
    for (const [, child] of this.nodes[0].next) {
      this.nodes[child].fail = 0;
      queue.push(child);
    }
    while (queue.length) {
      const cur = queue.shift()!;
      for (const [ch, child] of this.nodes[cur].next) {
        queue.push(child);
        let f = this.nodes[cur].fail;
        while (f !== 0 && !this.nodes[f].next.has(ch)) f = this.nodes[f].fail;
        const target = this.nodes[f].next.get(ch);
        this.nodes[child].fail = target !== undefined && target !== child ? target : 0;
        const failOut = this.nodes[this.nodes[child].fail].out;
        if (failOut.length) this.nodes[child].out = this.nodes[child].out.concat(failOut);
      }
    }
    this.built = true;
  }

  /** Iterate matches. When wholeWords is true, only matches bounded by non-letters count. */
  *iter(text: string, wholeWords = true): Generator<AcMatch> {
    if (!this.built) this.makeAutomaton();
    const chars = Array.from(text);
    let cur = 0;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      while (cur !== 0 && !this.nodes[cur].next.has(ch)) cur = this.nodes[cur].fail;
      cur = this.nodes[cur].next.get(ch) ?? 0;
      const out = this.nodes[cur].out;
      if (!out.length) continue;
      for (const idx of out) {
        const pat = this.patterns[idx];
        const plen = Array.from(pat).length;
        const start = i - plen + 1;
        if (wholeWords) {
          const before = start > 0 ? chars[start - 1] : " ";
          const after = i + 1 < chars.length ? chars[i + 1] : " ";
          if (isWordChar(before) || isWordChar(after)) continue;
        }
        yield { start, end: i, pattern: pat, value: this.values[idx] };
      }
    }
  }

  serialize(): string {
    if (!this.built) this.makeAutomaton();
    const data: SerializedAutomaton = {
      version: 1,
      patterns: this.patterns,
      values: this.values,
      nodes: this.nodes.map((n) => ({ n: Array.from(n.next.entries()), f: n.fail, o: n.out })),
    };
    return JSON.stringify(data);
  }

  static deserialize(json: string): AhoCorasick {
    const data = JSON.parse(json) as SerializedAutomaton;
    const ac = new AhoCorasick();
    ac.patterns = data.patterns;
    ac.values = data.values;
    ac.nodes = data.nodes.map((n) => ({ next: new Map(n.n), fail: n.f, out: n.o }));
    ac.built = true;
    return ac;
  }
}

function isWordChar(ch: string): boolean {
  return /[\p{L}\p{N}]/u.test(ch);
}
