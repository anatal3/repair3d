/**
 * Aho-Corasick automaton — reimplements the role of pyahocorasick for this
 * Node/Next runtime. pyahocorasick is the intended runtime component in the
 * offline Ubuntu bundle (per spec, installed from the bundle); here we keep
 * the same algorithm semantics and persist the built automaton to disk so
 * restarts load it instantly instead of rebuilding.
 */
import fs from "fs";
import pathModule from "path";
import crypto from "crypto";

export interface SerializedAC {
  version: 1;
  hash: string;
  patterns: string[]; // index = pattern id
  nodes: { child: Record<string, number>; fail: number; out: number[] }[];
}

export class AhoCorasick {
  private patterns: string[] = [];
  private nodes: { child: Record<string, number>; fail: number; out: number[] }[] = [];

  constructor() {
    this.nodes.push({ child: {}, fail: 0, out: [] });
  }

  static fromPatterns(patterns: string[]): AhoCorasick {
    const ac = new AhoCorasick();
    const seen = new Set<string>();
    for (const p of patterns) {
      const w = p.trim();
      if (!w || seen.has(w)) continue;
      seen.add(w);
      ac.insert(w);
    }
    ac.buildFailLinks();
    return ac;
  }

  private insert(word: string) {
    let cur = 0;
    for (const ch of word) {
      let next = this.nodes[cur].child[ch];
      if (next === undefined) {
        next = this.nodes.length;
        this.nodes.push({ child: {}, fail: 0, out: [] });
        this.nodes[cur].child[ch] = next;
      }
      cur = next;
    }
    const id = this.patterns.length;
    this.patterns.push(word);
    this.nodes[cur].out.push(id);
  }

  private buildFailLinks() {
    const queue: number[] = [];
    const root = this.nodes[0];
    for (const ch of Object.keys(root.child)) {
      const c = root.child[ch];
      this.nodes[c].fail = 0;
      queue.push(c);
    }
    while (queue.length) {
      const r = queue.shift()!;
      for (const ch of Object.keys(this.nodes[r].child)) {
        const u = this.nodes[r].child[ch];
        queue.push(u);
        let f = this.nodes[r].fail;
        while (f !== 0 && this.nodes[f].child[ch] === undefined) f = this.nodes[f].fail;
        const v = this.nodes[f].child[ch];
        this.nodes[u].fail = v !== undefined && v !== u ? v : 0;
        this.nodes[u].out = this.nodes[u].out.concat(this.nodes[this.nodes[u].fail].out);
      }
    }
  }

  /** Returns list of [patternId, endIndex] pairs (text end offsets). */
  findAll(text: string): { patternId: number; end: number }[] {
    const out: { patternId: number; end: number }[] = [];
    let cur = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      while (cur !== 0 && this.nodes[cur].child[ch] === undefined) cur = this.nodes[cur].fail;
      const next = this.nodes[cur].child[ch];
      cur = next === undefined ? 0 : next;
      for (const pid of this.nodes[cur].out) out.push({ patternId: pid, end: i });
    }
    return out;
  }

  pattern(id: number): string {
    return this.patterns[id];
  }

  get size() {
    return this.patterns.length;
  }

  serialize(): SerializedAC {
    return { version: 1, hash: hashPatterns(this.patterns), patterns: this.patterns, nodes: this.nodes };
  }

  static deserialize(data: SerializedAC): AhoCorasick {
    const ac = new AhoCorasick();
    ac.patterns = data.patterns.slice();
    ac.nodes = data.nodes.map((n) => ({ child: { ...n.child }, fail: n.fail, out: n.out.slice() }));
    return ac;
  }
}

export function hashPatterns(patterns: string[]): string {
  return crypto.createHash("sha256").update(patterns.join("")).digest("hex").slice(0, 32);
}

export interface DiskCache {
  load(hash: string, path: string): SerializedAC | null;
  save(data: SerializedAC, path: string): void;
}

export function loadAutomatonCache(path: string, expectedHash: string): AhoCorasick | null {
  try {
    if (!fs.existsSync(path)) return null;
    const raw = JSON.parse(fs.readFileSync(path, "utf8")) as SerializedAC;
    if (raw.hash !== expectedHash || raw.version !== 1) return null;
    return AhoCorasick.deserialize(raw);
  } catch {
    return null;
  }
}

export function saveAutomatonCache(ac: AhoCorasick, path: string): void {
  try {
    fs.mkdirSync(pathModule.dirname(path), { recursive: true });
    fs.writeFileSync(path, JSON.stringify(ac.serialize()));
  } catch {
    /* cache is optional */
  }
}
