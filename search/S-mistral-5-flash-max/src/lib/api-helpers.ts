import "server-only";

import { isIP } from "node:net";
import { GateBlockedError } from "./connectivity";

export function apiError(error: unknown) {
  if (error instanceof GateBlockedError) {
    return Response.json({ ok: false, error: error.message, connectivity: error.state }, { status: 403 });
  }
  const message = error instanceof Error ? error.message : "درخواست انجام نشد";
  return Response.json({ ok: false, error: message }, { status: 400 });
}

export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  try { return await request.json() as Record<string, unknown>; } catch { return {}; }
}

export function publicUrl(input: unknown) {
  const raw = String(input || "").trim();
  if (!raw) throw new Error("نشانی سایت را وارد کنید");
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const url = new URL(withScheme);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error("فقط نشانی عمومی HTTP/HTTPS مجاز است");
  const host = url.hostname.toLowerCase();
  const blocked = ["google.", "googleapis.", "gstatic.", "cloudflare.", "fastly.", "amazonaws.", "jsdelivr.", "unpkg.", "cdnjs.", "huggingface."];
  if (blocked.some((part) => host.includes(part)) || host === "localhost" || host === "::1" || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || (isIP(host) && isIP(host) === 6 && host.startsWith("fc"))) {
    throw new Error("این میزبان به دلیل قوانین منابع مجاز مسدود است");
  }
  url.hash = "";
  if (url.pathname !== "/") url.pathname = url.pathname.replace(/\/$/, "");
  return url.toString();
}

export function numberIn(value: unknown, fallback: number, min: number, max: number) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : fallback;
}
