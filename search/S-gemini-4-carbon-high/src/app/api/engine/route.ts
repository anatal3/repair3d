import { NextRequest, NextResponse } from "next/server";
import { EngineAction, invokePythonEngine } from "@/lib/engine-bridge";

export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS = new Set<EngineAction>([
  "status",
  "search",
  "list-sites",
  "add-source",
  "verify-now",
  "verify-batch",
  "crawl-start",
  "crawl-step",
  "crawl-control",
  "crawl-state",
  "override",
  "save-resolvers",
  "run-acceptance-tests",
  "init-db",
]);

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const rawAction = (sp.get("action") || "status") as EngineAction;
    if (!ALLOWED_ACTIONS.has(rawAction)) {
      return NextResponse.json(
        { ok: false, error_fa: "عملیات نامعتبر است." },
        { status: 400 },
      );
    }

    const payload: Record<string, unknown> = {};
    if (rawAction === "search") {
      payload.query = sp.get("q") || "";
      payload.tag_filter = sp.get("tag") || "";
    } else if (rawAction === "list-sites") {
      payload.status_filter = sp.get("status") || "all";
      payload.search_text = sp.get("filter") || "";
      payload.limit = Number(sp.get("limit") || "80");
    } else if (rawAction === "crawl-state") {
      payload.job_id = sp.get("job_id") || "";
    }

    const data = await invokePythonEngine(rawAction, payload);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "خطای ناشناخته در موتور محلی";
    return NextResponse.json({ ok: false, error_fa: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const rawAction = String(body.action || "") as EngineAction;
    if (!ALLOWED_ACTIONS.has(rawAction)) {
      return NextResponse.json(
        { ok: false, error_fa: "عملیات درخواستی مجاز نیست." },
        { status: 400 },
      );
    }

    const timeoutMs = rawAction === "run-acceptance-tests" ? 180_000 : 120_000;
    const data = await invokePythonEngine(rawAction, body, timeoutMs);
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "خطای اجرایی در موتور محلی";
    return NextResponse.json({ ok: false, error_fa: message }, { status: 500 });
  }
}
