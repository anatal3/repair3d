import "server-only";

import { execFile, spawn } from "node:child_process";
import path from "node:path";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import type { Settings } from "./types";

const root = /*turbopackIgnore: true*/ process.cwd();
const enginePath = path.join(root, "engine", "engine.py");

export const defaultSettings: Settings = { depth: 4, pageLimit: 100, rateLimit: 1, timeout: 20, retries: 2, resultLimit: 20 };
const limits: Record<keyof Settings, [number, number]> = {
  depth: [0, 12],
  pageLimit: [1, 5000],
  rateLimit: [0.2, 60],
  timeout: [1, 120],
  retries: [0, 5],
  resultLimit: [1, 500],
};

export function clampSettings(input: Partial<Record<keyof Settings, unknown>>): Settings {
  const out = { ...defaultSettings };
  for (const key of Object.keys(limits) as Array<keyof Settings>) {
    const value = Number(input[key]);
    if (Number.isFinite(value)) {
      const [min, max] = limits[key];
      out[key] = Math.min(max, Math.max(min, key === "rateLimit" ? value : Math.round(value)));
    }
  }
  return out;
}

export async function loadSettings(): Promise<Settings> {
  try {
    const rows = await db.select().from(appSettings);
    return clampSettings(Object.fromEntries(rows.map((row) => [row.key, row.value])));
  } catch {
    return defaultSettings;
  }
}

function engineEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PYTHONPATH: [path.join(root, "var/python"), process.env.PYTHONPATH || ""].filter(Boolean).join(":"),
    PYTHONWARNINGS: "ignore",
    PYTHONIOENCODING: "utf-8",
  };
}

function globalArgs(settings: Settings) {
  return [
    "--depth", String(settings.depth),
    "--page-limit", String(settings.pageLimit),
    "--rate-limit", String(settings.rateLimit),
    "--timeout", String(settings.timeout),
    "--retries", String(settings.retries),
    "--result-limit", String(settings.resultLimit),
  ];
}

export type EngineOutput = Record<string, unknown> & { ok?: boolean; error?: string; gate?: unknown };

/** Run one engine command and parse its single JSON document (also on a non-zero exit, e.g. a closed gate). */
export async function runEngine(command: string, args: string[] = [], timeoutMs = 60_000): Promise<EngineOutput> {
  const settings = await loadSettings();
  return new Promise((resolve) => {
    execFile(
      /*turbopackIgnore: true*/ process.env.JOSTAR_PYTHON || "python3",
      [enginePath, ...globalArgs(settings), command, ...args],
      { cwd: root, env: engineEnv(), timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const line = String(stdout || "").trim().split(/\r?\n/).filter(Boolean).at(-1);
        if (line) {
          try {
            resolve(JSON.parse(line) as EngineOutput);
            return;
          } catch {
            // fall through to the error below
          }
        }
        resolve({ ok: false, error: `موتور محلی پاسخ نداد: ${(error?.message || String(stderr || "")).slice(0, 300)}` });
      },
    );
  });
}

/** Long work (a check with every retry, a deep crawl) runs detached and reports through the index. */
export async function spawnWorker(command: string, args: string[]): Promise<number | undefined> {
  const settings = await loadSettings();
  const child = spawn(/*turbopackIgnore: true*/ process.env.JOSTAR_PYTHON || "python3", [enginePath, ...globalArgs(settings), command, ...args], {
    cwd: root,
    env: engineEnv(),
    detached: true,
    stdio: "ignore",
  });
  child.on("error", () => undefined);
  child.unref();
  return child.pid;
}
