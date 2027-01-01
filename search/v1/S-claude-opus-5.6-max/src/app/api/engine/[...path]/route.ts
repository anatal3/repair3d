import { callEngine } from "@/lib/engine";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ path: string[] }> };

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Installed copies answer only to this computer's own name, which defeats DNS rebinding. */
function allowedHost(request: Request): boolean {
  if (process.env.PEYDA_LOCAL_ONLY !== "1") return true;
  return LOOPBACK.has((request.headers.get("host") ?? "").replace(/:\d+$/, ""));
}

/** Another web page must not be able to delete sites or start searches. */
function sameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return new URL(origin).host === host;
}

async function forward(request: Request, context: Context): Promise<Response> {
  if (!allowedHost(request) || (request.method !== "GET" && !sameOrigin(request))) {
    return Response.json({ error: "این درخواست پذیرفته نشد", code: "forbidden" }, { status: 403 });
  }
  const { path } = await context.params;
  const target = `/${path.map(encodeURIComponent).join("/")}${new URL(request.url).search}`;
  try {
    const answer = await callEngine(target, {
      method: request.method,
      body: request.method === "GET" ? undefined : (await request.text()) || "{}",
    });
    return new Response(answer.body, {
      status: answer.status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ error: "موتور جست‌وجو روشن نیست", code: "engine-down" }, { status: 503 });
  }
}

export const GET = forward;
export const POST = forward;
