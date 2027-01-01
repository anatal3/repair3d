import { NextResponse } from "next/server";
import { getConnectivity, LockedError } from "@/lib/net/connectivity";

export const LOCKED_MESSAGE = "اتصال بین‌الملل شناسایی شد. این برنامه فقط در زمان قطعی اینترنت بین‌الملل کار می‌کند و اکنون چیزی ثبت نمی‌کند.";

/** Guard for every write path: records nothing while international connectivity exists. */
export async function requireShutdown(): Promise<NextResponse | null> {
  const s = await getConnectivity();
  if (s.mode !== "shutdown") {
    return NextResponse.json({ error: "locked", message: LOCKED_MESSAGE, connectivity: s }, { status: 423 });
  }
  return null;
}

export function handleError(e: unknown): NextResponse {
  if (e instanceof LockedError) return NextResponse.json({ error: "locked", message: LOCKED_MESSAGE, connectivity: e.state }, { status: 423 });
  const message = e instanceof Error ? e.message : String(e);
  return NextResponse.json({ error: message }, { status: 500 });
}
