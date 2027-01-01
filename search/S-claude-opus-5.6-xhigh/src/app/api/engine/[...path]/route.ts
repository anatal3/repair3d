import { callEngine } from "@/lib/engine";

export const dynamic = "force-dynamic";

const READ = new Set(["state", "search", "sites", "history", "report"]);
const WRITE = new Set(["sites", "check", "deep", "job", "override", "settings", "gate"]);

type Context = { params: Promise<{ path: string[] }> };

async function forward(target: string, init?: { method: string; body: string }) {
  try {
    const response = await callEngine(target, init);
    return new Response(await response.text(), {
      status: response.status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "موتور محلی پاسخ نداد" }, { status: 503 });
  }
}

export async function GET(request: Request, { params }: Context) {
  const name = (await params).path.join("/");
  if (!READ.has(name)) return Response.json({ error: "not found" }, { status: 404 });
  return forward(`/${name}${new URL(request.url).search}`);
}

export async function POST(request: Request, { params }: Context) {
  const name = (await params).path.join("/");
  if (!WRITE.has(name)) return Response.json({ error: "not found" }, { status: 404 });
  // Other web pages open in the same browser must not be able to change this app's data.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return Response.json({ error: "forbidden" }, { status: 403 });
  return forward(`/${name}`, { method: "POST", body: await request.text() });
}
