import { NextResponse } from "next/server";
import { handleError } from "@/lib/api";
import { DEFAULTS, getAllSettings, setSetting, type AppSettings } from "@/lib/settings";
import { schedulerState, setSchedulerEnabled } from "@/lib/scheduler";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ settings: await getAllSettings(), defaults: DEFAULTS, scheduler: schedulerState() });
  } catch (e) {
    return handleError(e);
  }
}

const EDITABLE: (keyof AppSettings)[] = ["resolvers", "probeTargets", "probeTimeoutMs", "httpTimeoutMs", "httpLongTimeoutMs", "slowThresholdMs", "crawlMaxDepth", "crawlMaxPages", "perHostDelayMs", "recheckIntervalHours", "concurrency", "toolsDir"];

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Partial<AppSettings> & { schedulerEnabled?: boolean };
    if (typeof body.schedulerEnabled === "boolean") setSchedulerEnabled(body.schedulerEnabled);
    for (const k of EDITABLE) if (k in body && body[k] !== undefined) await setSetting(k, body[k]);
    return NextResponse.json({ settings: await getAllSettings(), scheduler: schedulerState() });
  } catch (e) {
    return handleError(e);
  }
}
