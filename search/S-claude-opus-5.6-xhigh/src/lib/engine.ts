import "server-only";

import { spawn } from "node:child_process";
import { mkdirSync, openSync } from "node:fs";
import path from "node:path";

const PORT = process.env.JOSTAR_ENGINE_PORT || "8799";
let starting: Promise<void> | null = null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function alive() {
  try {
    await fetch(`http://127.0.0.1:${PORT}/state`, { headers: { "X-Jostar": "1" }, cache: "no-store", signal: AbortSignal.timeout(5000) });
    return true;
  } catch {
    return false;
  }
}

/** Starts the local Python service when it is not running. The port it listens on guarantees a single instance. */
async function startEngine() {
  if (await alive()) return;
  const root = process.env.JOSTAR_ROOT || process.cwd();
  const data = path.join(/* turbopackIgnore: true */ root, "var");
  mkdirSync(data, { recursive: true });
  const log = openSync(path.join(data, "engine.log"), "a");
  const child = spawn(/* turbopackIgnore: true */ process.env.JOSTAR_PYTHON || "python3", [path.join(/* turbopackIgnore: true */ root, "engine", "daemon.py")], {
    cwd: root,
    detached: true,
    stdio: ["ignore", log, log],
    env: { ...process.env, PYTHONPATH: path.join(data, "python"), PYTHONWARNINGS: "ignore" },
  });
  child.on("error", () => undefined);
  child.unref();
  for (let i = 0; i < 90; i++) {
    await sleep(500);
    if (await alive()) return;
  }
  throw new Error("موتور محلی اجرا نشد؛ فایل var/engine.log را ببینید");
}

export async function callEngine(pathAndQuery: string, init?: { method: string; body: string }) {
  const request = () =>
    fetch(`http://127.0.0.1:${PORT}${pathAndQuery}`, {
      ...init,
      headers: { "X-Jostar": "1", "Content-Type": "application/json" },
      cache: "no-store",
    });
  try {
    return await request();
  } catch {
    starting ??= startEngine().finally(() => {
      starting = null;
    });
    await starting;
    return request();
  }
}
