import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { request } from "node:http";
import { homedir, tmpdir, userInfo } from "node:os";
import { join } from "node:path";

/**
 * The Python engine owns the SQLite index and all network access. This file
 * starts it next to the web server and talks to it over a private Unix socket.
 */
type EngineProcess = {
  child: ChildProcess | null;
  problem: string;
  failures: number;
  stopping: boolean;
};

const globalForEngine = globalThis as typeof globalThis & { __rozanehEngine?: EngineProcess };

const state: EngineProcess = (globalForEngine.__rozanehEngine ??= {
  child: null,
  problem: "",
  failures: 0,
  stopping: false,
});

function root(): string {
  return process.env.ROZANEH_HOME || /* turbopackIgnore: true */ process.cwd();
}

function dataFolder(): string {
  return process.env.ROZANEH_DATA || join(root(), ".data");
}

function socketPath(): string {
  if (process.env.ROZANEH_SOCKET) return process.env.ROZANEH_SOCKET;
  const base = process.env.XDG_RUNTIME_DIR || join(tmpdir(), `rozaneh-${userInfo().uid}`);
  return join(base, `rozaneh-${process.env.PORT || "3000"}.sock`);
}

/** Tools, Python and Chromium: next to the program, or from a copy installed on this machine. */
function runtimeFolder(): string {
  const own = join(root(), ".runtime");
  const data = process.env.XDG_DATA_HOME || join(homedir(), ".local/share");
  const installed = join(data, "rozaneh/app/.runtime");
  return !existsSync(/* turbopackIgnore: true */ own) && existsSync(/* turbopackIgnore: true */ installed) ? installed : own;
}

export function startEngine(): void {
  if (state.child || state.stopping || process.env.ROZANEH_SOCKET) return;
  const socket = socketPath();
  mkdirSync(/* turbopackIgnore: true */ join(socket, ".."), { recursive: true, mode: 0o700 });
  mkdirSync(/* turbopackIgnore: true */ dataFolder(), { recursive: true, mode: 0o700 });

  const runtime = runtimeFolder();
  const bundled = join(runtime, "python/bin/python3");
  const child = spawn(
    existsSync(/* turbopackIgnore: true */ bundled) ? bundled : "python3",
    ["-u", "-m", "rozaneh", "--data", dataFolder(), "--socket", socket, "--runtime", runtime, "--follow-parent"],
    {
      cwd: join(root(), "engine"),
      // The engine follows this process: when stdin closes, it exits too.
      stdio: ["pipe", "inherit", "pipe"],
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1", PYTHONUNBUFFERED: "1" },
    },
  );
  state.child = child;
  let lastError = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    process.stderr.write(chunk);
    lastError = chunk.toString().trim().split("\n").pop()?.slice(0, 200) || lastError;
  });
  child.on("error", (error) => {
    state.child = null;
    state.problem = `پایتون اجرا نشد: ${error.message}`;
  });
  child.on("exit", (code) => {
    state.child = null;
    if (state.stopping) return;
    state.failures += 1;
    state.problem = lastError || `موتور با کد ${code} بسته شد`;
    setTimeout(startEngine, Math.min(30_000, 1000 * 2 ** Math.min(state.failures, 5))).unref();
  });
  const stop = () => {
    state.stopping = true;
    child.kill("SIGTERM");
  };
  process.once("exit", stop);
}

export type EngineReply = { status: number; body: string };

export function callEngine(method: string, path: string, body?: string): Promise<EngineReply> {
  return new Promise((resolve) => {
    const failed = (message: string) =>
      resolve({ status: 503, body: JSON.stringify({ error: message, engine: "down", detail: state.problem }) });
    const call = request(
      {
        socketPath: socketPath(),
        method,
        path,
        timeout: 45_000,
        headers: body ? { "content-type": "application/json", "content-length": Buffer.byteLength(body) } : {},
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => {
          state.failures = 0;
          resolve({ status: response.statusCode ?? 500, body: Buffer.concat(chunks).toString("utf8") });
        });
      },
    );
    call.on("timeout", () => call.destroy(new Error("timeout")));
    call.on("error", () => failed("موتور جست‌وجو هنوز آماده نیست"));
    call.end(body);
  });
}
