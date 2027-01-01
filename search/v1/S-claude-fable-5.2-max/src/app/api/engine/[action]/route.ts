import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { clampSettings, loadSettings, runEngine, spawnWorker, type EngineOutput } from "@/lib/engine-adapter";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ action: string }> };

function reply(output: EngineOutput) {
  return Response.json(output, { status: output.ok === false ? (output.gate ? 403 : 400) : 200 });
}

const text = (value: unknown, max = 2000) => String(value ?? "").trim().slice(0, max);
const whole = (value: unknown, fallback: number, min: number, max: number) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : fallback;
};

/** The gate is evaluated by the engine itself; this only turns a closed gate into an immediate answer. */
async function closedGate(): Promise<EngineOutput | null> {
  const output = await runEngine("gate", [], 40_000);
  const gate = output.gate as { canWrite?: boolean; message?: string } | undefined;
  if (gate?.canWrite) return null;
  return { ok: false, error: gate?.message || output.error || "وضعیت اتصال مشخص نیست", gate: gate || { canWrite: false } };
}

export async function GET(request: Request, context: Context) {
  const { action } = await context.params;
  const params = new URL(request.url).searchParams;
  switch (action) {
    case "dashboard":
      return reply(await runEngine("dashboard", [
        `--q=${text(params.get("q"), 200)}`,
        `--status=${["working", "unknown", "unreachable", "filtered", "unverified"].includes(text(params.get("status"))) ? text(params.get("status")) : "all"}`,
        `--limit=${whole(params.get("limit"), 60, 1, 200)}`,
        `--offset=${whole(params.get("offset"), 0, 0, 10_000_000)}`,
      ]));
    case "search": {
      const query = text(params.get("q"), 300);
      if (!query) return reply({ ok: false, error: "عبارت جستجو را بنویسید" });
      return reply(await runEngine("search", ["--", query]));
    }
    case "job":
      return reply(await runEngine("job", ["--job", String(whole(params.get("id"), 0, 0, 2_000_000_000))]));
    case "site": {
      const url = text(params.get("url"));
      if (!url) return reply({ ok: false, error: "نشانی لازم است" });
      return reply(await runEngine("site", ["--", url]));
    }
    case "report": {
      const output = await runEngine("report", [], 40_000);
      let acceptance: unknown = null;
      try {
        acceptance = JSON.parse(await readFile(path.join(process.cwd(), "docs/acceptance-report.json"), "utf8"));
      } catch {
        acceptance = null;
      }
      return reply({ ...output, acceptance });
    }
    case "settings":
      return Response.json({ ok: true, settings: await loadSettings() });
    default:
      return Response.json({ ok: false, error: "unknown action" }, { status: 404 });
  }
}

export async function POST(request: Request, context: Context) {
  const { action } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  switch (action) {
    case "gate":
      return reply(await runEngine("gate", ["--force"], 40_000));
    case "add": {
      const url = text(body.url);
      if (!url) return reply({ ok: false, error: "نشانی سایت یا صفحهٔ فهرست را وارد کنید" });
      const output = await runEngine("add", ["--", url]);
      if (output.ok) await spawnWorker("check", ["--", String(output.url)]);   // verify + extract its links in the background
      return reply(output);
    }
    case "check": {
      const url = text(body.url);
      if (!url) return reply({ ok: false, error: "نشانی لازم است" });
      const closed = await closedGate();
      if (closed) return reply(closed);
      await spawnWorker("check", ["--", url]);
      return reply({ ok: true, started: true });
    }
    case "crawl": {
      const query = text(body.query, 300);
      if (!query) return reply({ ok: false, error: "عبارت جستجو را بنویسید" });
      const output = await runEngine("crawl-start", ["--", query]);
      if (output.ok) await spawnWorker("crawl-run", ["--job", String(output.jobId)]);
      return reply(output);
    }
    case "pause":       // always allowed: stopping is a safety action
      return reply(await runEngine("pause", ["--job", String(whole(body.id, 0, 0, 2_000_000_000))]));
    case "resume": {
      const id = String(whole(body.id, 0, 0, 2_000_000_000));
      const output = await runEngine("resume", ["--job", id]);
      if (output.ok) await spawnWorker("crawl-run", ["--job", id]);
      return reply(output);
    }
    case "override": {
      const kind = text(body.action);
      const url = text(body.url);
      const tag = text(body.tag, 200);
      if (!["delete", "wrong-tag", "manual-working"].includes(kind) || !url) return reply({ ok: false, error: "درخواست نامعتبر است" });
      const args = [kind, `--url=${url}`, `--scope=${body.scope === "url" ? "url" : "domain"}`];
      if (tag) args.push(`--tag=${tag}`);
      return reply(await runEngine("override", args));
    }
    case "recheck": {
      const closed = await closedGate();
      if (closed) return reply(closed);
      await spawnWorker("recheck-due", ["--limit", String(whole(body.limit, 20, 1, 100))]);
      return reply({ ok: true, started: true });
    }
    case "settings": {
      const settings = clampSettings(body);
      for (const [key, value] of Object.entries(settings)) {
        await db
          .insert(appSettings)
          .values({ key, value: String(value), updatedAt: new Date() })
          .onConflictDoUpdate({ target: appSettings.key, set: { value: String(value), updatedAt: new Date() } });
      }
      return Response.json({ ok: true, settings });
    }
    default:
      return Response.json({ ok: false, error: "unknown action" }, { status: 404 });
  }
}
