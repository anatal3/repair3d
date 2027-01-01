import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ENGINE, RUNTIME } from "./paths";

/**
 * Keeps the Python engine running next to the UI. The engine takes a file lock,
 * so a second copy exits at once, and it leaves when this process does.
 */
export function startEngine(): void {
  const python = join(RUNTIME, "python/bin/python3");
  if (!existsSync(python)) {
    console.warn(`[roozaneh] engine runtime not found at ${python}; the UI runs read-only`);
    return;
  }
  let wait = 1000;
  const launch = () => {
    const began = Date.now();
    const child = spawn(python, ["-m", "roozaneh"], {
      cwd: ENGINE,
      stdio: "ignore",
      env: { ...process.env, ROOZANEH_PARENT: String(process.pid), PYTHONDONTWRITEBYTECODE: "1" },
    });
    child.on("error", (error) => console.error("[roozaneh] engine:", error.message));
    child.on("exit", () => {
      wait = Date.now() - began > 60_000 ? 1000 : Math.min(wait * 2, 60_000);
      setTimeout(launch, wait).unref();
    });
  };
  launch();
}
