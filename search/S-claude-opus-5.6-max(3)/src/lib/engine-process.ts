import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Starts the Python engine next to the web server and keeps it running.
 * The engine owns the SQLite database and every network connection; this
 * server only draws the interface and forwards requests to 127.0.0.1.
 */

const home = path.join(homedir(), ".local", "share", "rozaneh");
const appDir = process.env.ROZANEH_APP ?? /* turbopackIgnore: true */ process.cwd();
const dataDir = process.env.ROZANEH_DATA ?? path.join(home, "data");

export const enginePort = Number(process.env.ROZANEH_ENGINE_PORT ?? 8765);

type EngineState = { child: ChildProcess | null; log: string; failures: number };

const shared = globalThis as typeof globalThis & { __rozanehEngine?: EngineState };
const state: EngineState = (shared.__rozanehEngine ??= { child: null, log: "", failures: 0 });

function findPython(): string {
  const candidates = [
    process.env.ROZANEH_PYTHON,
    path.join(/* turbopackIgnore: true */ appDir, "runtime", "python", "bin", "python3"),
    path.join(home, "runtime", "python", "bin", "python3"),
  ];
  return candidates.find((file) => file && existsSync(/* turbopackIgnore: true */ file)) ?? "python3";
}

export function startEngine(): void {
  if (state.child) return;
  const child = spawn(/* turbopackIgnore: true */ findPython(), ["-m", "rozaneh", "serve", "--port", String(enginePort)], {
    cwd: path.join(/* turbopackIgnore: true */ appDir, "engine"),
    env: { ...process.env, ROZANEH_CHILD: "1", PYTHONDONTWRITEBYTECODE: "1", PYTHONWARNINGS: "ignore" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  state.child = child;
  const startedAt = Date.now();
  child.stderr?.on("data", (chunk: Buffer) => {
    state.log = (state.log + chunk.toString("utf8")).slice(-4000);
  });

  let ended = false;
  const restart = (reason: string) => {
    if (ended) return;
    ended = true;
    if (reason) state.log = `${state.log}\n${reason}`.slice(-4000);
    state.child = null;
    state.failures = Date.now() - startedAt > 60_000 ? 1 : state.failures + 1;
    setTimeout(startEngine, Math.min(1000 * 2 ** state.failures, 30_000)).unref();
  };
  child.on("error", (error) => restart(error.message));
  child.on("exit", (code) => restart(code ? `exit code ${code}` : ""));
}

process.once("exit", () => state.child?.kill());

function readToken(): string {
  try {
    return readFileSync(path.join(/* turbopackIgnore: true */ dataDir, "engine.token"), "utf8").trim();
  } catch {
    return "";
  }
}

/** Last line the engine printed, shown when it is not answering. */
export function engineLog(): string {
  return state.log.trim().split("\n").slice(-1)[0]?.slice(0, 300) ?? "";
}

export async function callEngine(pathAndQuery: string, init: { method?: string; body?: string } = {}): Promise<Response> {
  return fetch(`http://127.0.0.1:${enginePort}${pathAndQuery}`, {
    method: init.method ?? "GET",
    body: init.body,
    headers: { "X-Rozaneh-Token": readToken(), "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(100_000),
  });
}
