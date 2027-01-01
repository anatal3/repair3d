import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ENGINE_PORT, engineIsUp } from "./engine";

const RESTART_LIMIT = 5;

/**
 * Starts the Python engine next to the web server, unless one is already running
 * or the launcher script manages it. The engine locks its own folder, so two
 * copies can never write to the same database.
 */
export async function ensureEngine(restarts = 0): Promise<void> {
  if (process.env.PEYDA_ENGINE_URL || (await engineIsUp())) return;

  const home = process.env.PEYDA_HOME ?? join(/* turbopackIgnore: true */ homedir(), ".local/share/peyda");
  const python = process.env.PEYDA_PYTHON ?? join(home, "runtime/python/bin/python3");
  const engine = process.env.PEYDA_ENGINE_DIR ?? join(/* turbopackIgnore: true */ process.cwd(), "engine");
  if (!existsSync(/* turbopackIgnore: true */ python) || !existsSync(/* turbopackIgnore: true */ engine)) {
    console.warn(`[peyda] engine not started: ${existsSync(/* turbopackIgnore: true */ python) ? engine : python} is missing. Run install.sh from the bundle.`);
    return;
  }

  mkdirSync(/* turbopackIgnore: true */ home, { recursive: true });
  const log = openSync(/* turbopackIgnore: true */ join(home, "engine.log"), "a");
  const child = spawn(/* turbopackIgnore: true */ python, ["-W", "ignore", "-m", "peyda", "serve", "--port", String(ENGINE_PORT)], {
    cwd: engine,
    env: { ...process.env, PYTHONPATH: engine, PYTHONUNBUFFERED: "1" },
    stdio: ["ignore", log, log],
  });
  const stop = () => child.kill("SIGTERM");
  process.once("exit", stop);
  child.once("exit", (code) => {
    process.removeListener("exit", stop);
    if (code === 0 || restarts >= RESTART_LIMIT) return;
    setTimeout(() => void ensureEngine(restarts + 1), 2000 * (restarts + 1)).unref();
  });
}
