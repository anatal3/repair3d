import { readFile } from "node:fs/promises";
import { STATE_FILE } from "./paths";
import type { Guard } from "./types";

const STALE = 90_000;

/** What the engine last proved about connectivity. Unreadable or old = not proven. */
export async function readGuard(): Promise<Guard> {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(await readFile(STATE_FILE, "utf8"));
  } catch {
    // no engine yet
  }
  const alive = Date.now() - Number(raw.heartbeat ?? 0) < STALE;
  return {
    state: alive ? (raw.state as Guard["state"]) : "engine-off",
    confirmedAt: Number(raw.confirmed_at ?? 0),
    checkedAt: Number(raw.checked_at ?? 0),
    anchors: (raw.anchors as Guard["anchors"]) ?? [],
    anchorsNeeded: Number(raw.anchors_needed ?? 2),
    resolvers: (raw.resolvers as Guard["resolvers"]) ?? [],
    rejected: (raw.rejected_resolvers as Guard["rejected"]) ?? [],
    intercepted: (raw.intercepted as boolean | null) ?? null,
    background: alive ? String(raw.background ?? "") : "",
    browser: Boolean(raw.browser),
    sandbox: (raw.sandbox as boolean | null) ?? null,
    dictionary: Number(raw.dictionary ?? 0),
    egress: (raw.egress as Record<string, number>) ?? {},
  };
}

const CLOSED: Record<Exclude<Guard["state"], "shutdown">, string> = {
  international: "اینترنت بین‌الملل وصل است؛ هیچ چیزی ثبت نمی‌شود.",
  offline: "شبکه پاسخ نمی‌دهد؛ تا برگشتن آن چیزی ثبت نمی‌شود.",
  starting: "وضعیت شبکه هنوز مشخص نشده است. چند ثانیه دیگر دوباره امتحان کنید.",
  "engine-off": "موتور روزنه روشن نیست؛ کاری ثبت نشد.",
};

type Handler<C> = (request: Request, context: C) => Promise<Response>;

/**
 * Wraps every route that writes to the database. Refuses requests sent by other
 * web pages, and refuses all writes unless a shutdown is proven right now.
 */
export function recording<C>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    if (request.headers.get("sec-fetch-site") === "cross-site") {
      return Response.json({ error: "این درخواست از سایت دیگری آمده است." }, { status: 403 });
    }
    const guard = await readGuard();
    if (guard.state !== "shutdown") return Response.json({ error: CLOSED[guard.state] }, { status: 423 });
    return handler(request, context);
  };
}
