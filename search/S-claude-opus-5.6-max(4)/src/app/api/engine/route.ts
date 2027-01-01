import type { NextRequest } from "next/server";
import { callEngine } from "@/lib/engine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** /api/engine?path=/sites&status=working  ->  GET /sites?status=working on the engine socket */
const ALLOWED = /^\/(status|search|searches|sites|pages|overrides|sources|settings|connections|net)(\/[a-z0-9]+)*$/;

async function forward(request: NextRequest, body?: string) {
  const query = new URLSearchParams(request.nextUrl.searchParams);
  const path = query.get("path") ?? "";
  query.delete("path");
  if (!ALLOWED.test(path)) return Response.json({ error: "not found" }, { status: 404 });
  const reply = await callEngine(request.method, query.size ? `${path}?${query}` : path, body);
  return new Response(reply.body, {
    status: reply.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function GET(request: NextRequest) {
  return forward(request);
}

export async function POST(request: NextRequest) {
  // Another site open in the same browser must not be able to change anything here.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let sameSite = false;
  try {
    sameSite = !!origin && new URL(origin).host === host;
  } catch {
    sameSite = false;
  }
  if (!sameSite) {
    return Response.json({ error: "درخواست از بیرون این برنامه پذیرفته نمی‌شود" }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ error: "درخواست نامعتبر است" }, { status: 415 });
  }
  return forward(request, (await request.text()).slice(0, 2_000_000));
}
