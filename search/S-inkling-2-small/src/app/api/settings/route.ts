import { getSettings, updateSettings, DEFAULT_SETTINGS, type AppSettings } from "@/lib/settings";
import { assertRecordingAllowed, ConnectivityError } from "@/lib/connectivity";

export const dynamic = "force-dynamic";

const ALLOWED: (keyof AppSettings)[] = [
  "dnsResolvers", "requestTimeoutMs", "dnsTimeoutMs", "slowThresholdMs",
  "maxDepth", "maxPages", "hostDelayMs", "bertinaEnabled", "bertinaUrl",
  "probeTargets", "filterRanges", "filterFingerprints", "userAgent",
];

export async function GET() {
  return Response.json(await getSettings());
}

export async function PUT(req: Request) {
  try {
    await assertRecordingAllowed();
  } catch (e) {
    if (e instanceof ConnectivityError) return Response.json({ error: e.message, code: e.code }, { status: 423 });
    throw e;
  }
  const body = (await req.json().catch(() => ({}))) as Partial<AppSettings>;
  const patch: Partial<AppSettings> = {};
  for (const k of ALLOWED) {
    if (k in body) (patch as Record<string, unknown>)[k] = body[k];
  }
  const merged = { ...DEFAULT_SETTINGS, ...patch };
  // sanity clamping
  merged.requestTimeoutMs = Math.min(30000, Math.max(2000, Number(merged.requestTimeoutMs) || 12000));
  merged.dnsTimeoutMs = Math.min(15000, Math.max(1000, Number(merged.dnsTimeoutMs) || 5000));
  merged.slowThresholdMs = Math.min(30000, Math.max(500, Number(merged.slowThresholdMs) || 4000));
  merged.maxDepth = Math.min(8, Math.max(0, Number(merged.maxDepth) || 4));
  merged.maxPages = Math.min(500, Math.max(1, Number(merged.maxPages) || 120));
  merged.hostDelayMs = Math.min(10000, Math.max(0, Number(merged.hostDelayMs) || 1200));
  if (!Array.isArray(merged.dnsResolvers)) merged.dnsResolvers = DEFAULT_SETTINGS.dnsResolvers;
  if (!Array.isArray(merged.filterRanges)) merged.filterRanges = DEFAULT_SETTINGS.filterRanges;
  if (!Array.isArray(merged.filterFingerprints)) merged.filterFingerprints = DEFAULT_SETTINGS.filterFingerprints;
  if (!Array.isArray(merged.probeTargets)) merged.probeTargets = DEFAULT_SETTINGS.probeTargets;
  const saved = await updateSettings(merged);
  return Response.json(saved);
}
