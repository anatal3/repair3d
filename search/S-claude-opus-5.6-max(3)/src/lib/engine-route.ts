import type { NextRequest } from "next/server";
import { callEngine, engineLog } from "./engine-process";

type Context = { params: Promise<Record<string, string>> };

async function forward(request: NextRequest, context: Context): Promise<Response> {
  const { section, id, action } = await context.params;
  const segments = [section, id, action].filter((part): part is string => Boolean(part));
  const target = `/${segments.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  try {
    const answer = await callEngine(target, {
      method: request.method,
      body: request.method === "POST" ? await request.text() : undefined,
    });
    return new Response(await answer.text(), {
      status: answer.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json(
      { error: "engine_down", message: "موتور روزنه هنوز پاسخ نمی‌دهد.", detail: engineLog() },
      { status: 503 },
    );
  }
}

/**
 * Pages opened from the results run in the same browser. Without this check
 * any of them could delete sites or start searches through this address.
 */
function fromThisApp(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get("host");
}

/** Shared handlers of the three /api/engine routes. */
export const engineRoute = {
  GET: (request: NextRequest, context: Context) => forward(request, context),
  POST: (request: NextRequest, context: Context) =>
    fromThisApp(request)
      ? forward(request, context)
      : Promise.resolve(
          Response.json({ error: "forbidden", message: "این درخواست از خود برنامه نیامده است." }, { status: 403 }),
        ),
};
