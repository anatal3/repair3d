import { spawn } from "node:child_process";
import { db } from "@/db";
import { shutdownAuditEvents } from "@/db/schema";

export type EngineAction =
  | "status"
  | "search"
  | "list-sites"
  | "add-source"
  | "verify-now"
  | "verify-batch"
  | "crawl-start"
  | "crawl-step"
  | "crawl-control"
  | "crawl-state"
  | "override"
  | "save-resolvers"
  | "run-acceptance-tests"
  | "init-db";

const MUTATING_ACTIONS = new Set<EngineAction>([
  "add-source",
  "verify-now",
  "verify-batch",
  "crawl-start",
  "crawl-step",
  "crawl-control",
  "override",
  "save-resolvers",
]);

export async function invokePythonEngine<T = Record<string, unknown>>(
  action: EngineAction,
  payload: Record<string, unknown> = {},
  timeoutMs = 120_000,
): Promise<T> {
  const projectRoot = process.cwd();
  const cliRelPath = ["engine", "cli.py"].join("/");
  const pyLibsPath = [projectRoot, "offline_bundle", "pylibs"].join("/");
  const pythonCmd = process.env.INTRANET_PYTHON_BIN || "python3";

  const result = await new Promise<T>((resolve, reject) => {
    const child = spawn(/*turbopackIgnore: true*/ pythonCmd, [cliRelPath, action], {
      cwd: projectRoot,
      env: {
        ...process.env,
        PYTHONPATH: `${pyLibsPath}:${projectRoot}`,
        PYTHONWARNINGS: "ignore",
        PYTHONIOENCODING: "utf-8",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`مهلت زمانی اجرای موتور محلی (${action}) به پایان رسید.`));
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      const trimmed = stdout.trim();
      if (!trimmed) {
        reject(
          new Error(
            `خروجی خالی از موتور پایتون (کد ${code}): ${stderr.slice(0, 400)}`,
          ),
        );
        return;
      }
      try {
        const parsed = JSON.parse(trimmed) as T;
        resolve(parsed);
      } catch {
        reject(
          new Error(
            `خطا در تجزیه پاسخ JSON موتور (${action}): ${trimmed.slice(0, 300)} | ${stderr.slice(0, 200)}`,
          ),
        );
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });

  // Strictly obey Shutdown Guard: ONLY record operational audit in PostgreSQL
  // when international connectivity is confirmed OFF (`recording_allowed === true`)
  // and NEVER during acceptance tests!
  const resRecord = result as Record<string, unknown>;
  const netObj = resRecord?.network as Record<string, unknown> | undefined;
  if (
    MUTATING_ACTIONS.has(action) &&
    resRecord?.ok === true &&
    netObj?.recording_allowed === true
  ) {
    try {
      await db.insert(shutdownAuditEvents).values({
        action,
        target: String(payload.url ?? payload.query ?? ""),
        verdict: "recorded_during_shutdown",
        details: { ok: true },
      });
    } catch {
      // Non-fatal if PG table not yet pushed
    }
  }

  return result;
}
