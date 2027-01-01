// Keeps one tools/tagger.py (pyahocorasick) process alive.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import path from "node:path";
import readline from "node:readline";

type State = {
  child: ChildProcessWithoutNullStreams | null;
  waiting: Map<number, (tags: Record<string, number>) => void>;
  next: number;
  terms: number;
  error: string;
  ready: Promise<boolean> | null;
};
const g = globalThis as typeof globalThis & { __tagger?: State };
const state: State = (g.__tagger ??= { child: null, waiting: new Map(), next: 1, terms: 0, error: "", ready: null });

function start(): Promise<boolean> {
  state.ready ??= new Promise((resolve) => {
    const root = /*turbopackIgnore: true*/ process.cwd();
    const child = spawn(
      "python3",
      [path.join(root, "tools", "tagger.py"), "serve", path.join(root, "data", "dictionary.tsv"), path.join(root, "data", "cache", "automaton.bin")],
      { env: { ...process.env, PYTHONPATH: path.join(root, "vendor", "python") } },
    );
    state.child = child;
    let stderr = "";
    child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-500)));
    const fail = () => {
      state.error = stderr || "tagger stopped";
      state.child = null;
      state.ready = null;
      state.waiting.forEach((done) => done({}));
      state.waiting.clear();
      resolve(false);
    };
    child.on("error", fail);
    child.on("exit", fail);
    child.stdin.on("error", () => {});
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      const message = JSON.parse(line);
      if (message.ready !== undefined) {
        state.terms = message.ready;
        state.error = "";
        resolve(true);
      } else {
        state.waiting.get(message.id)?.(message.tags);
        state.waiting.delete(message.id);
      }
    });
  });
  return state.ready;
}

export async function tagText(normalizedText: string): Promise<Record<string, number>> {
  if (!(await start()) || !state.child) return {};
  const id = state.next++;
  return new Promise((resolve) => {
    state.waiting.set(id, resolve);
    state.child!.stdin.write(JSON.stringify({ id, text: normalizedText.slice(0, 100_000) }) + "\n");
  });
}

export async function taggerStatus() {
  const ok = await start();
  return { ok, terms: state.terms, error: ok ? "" : state.error };
}

export function stopTagger() {
  state.child?.kill();
}
