import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ENGINE, RUNTIME } from "./paths";

const python = join(RUNTIME, "python/bin/python3");

/**
 * Keeps the Python engine running next to the UI. The engine takes a file lock,
 * so a second copy exits at once, and it leaves when this process does.
 */
function launch(): void {
  let wait = 1000;
  const run = () => {
    const began = Date.now();
    const child = spawn(python, ["-m", "roozaneh"], {
      cwd: ENGINE,
      stdio: "ignore",
      env: { ...process.env, ROOZANEH_PARENT: String(process.pid), PYTHONDONTWRITEBYTECODE: "1" },
    });
    child.on("error", (error) => console.error("[roozaneh] engine:", error.message));
    child.on("exit", () => {
      wait = Date.now() - began > 60_000 ? 1000 : Math.min(wait * 2, 60_000);
      setTimeout(run, wait).unref();
    });
  };
  run();
}

export function startEngine(): void {
  // A source checkout carries bundle/fetch-runtime.sh and may have no runtime
  // yet; it fetches the pinned one once. An installed copy has no such file and
  // never downloads anything.
  const fetcher = join(/* turbopackIgnore: true */ process.cwd(), "bundle/fetch-runtime.sh");
  const checkout = existsSync(fetcher) && process.env.ROOZANEH_NO_BOOTSTRAP !== "1";
  if (!checkout || existsSync(join(RUNTIME, ".complete"))) {
    if (existsSync(python)) launch();
    else console.warn(`[roozaneh] engine runtime not found at ${python}; the UI runs read-only`);
    return;
  }
  console.warn("[roozaneh] source checkout without a runtime: fetching the pinned engine runtime once");
  const fetching = spawn("bash", [fetcher, RUNTIME], { stdio: "ignore" });
  let failed = false;
  fetching.on("error", () => (failed = true));
  fetching.on("exit", (code) => {
    if (code) console.error("[roozaneh] could not fetch the engine runtime; the UI runs read-only");
    failed = Boolean(code);
  });
  // Python and its packages are enough for the shutdown detector; the tools follow.
  const poll = setInterval(() => {
    const ready = existsSync(join(RUNTIME, ".engine-ok"));
    if (ready || failed) clearInterval(poll);
    if (ready) launch();
  }, 2000);
  poll.unref();
}
