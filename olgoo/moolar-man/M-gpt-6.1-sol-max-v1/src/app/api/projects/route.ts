import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { shirtProjects } from "@/db/schema";
import { validateProject } from "../../../../olgoo/shirt-mueller/src/core/fields";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const COOKIE = "olgoo-workspace", UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function session(request: NextRequest) { const current = request.cookies.get(COOKIE)?.value; return current && UUID.test(current) ? current : randomUUID(); }
function response(request: NextRequest, owner: string, data: unknown, status = 200) {
  const result = NextResponse.json(data, { status });
  result.cookies.set(COOKIE, owner, { httpOnly: true, sameSite: "strict", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 60 * 60 * 24 * 365 });
  result.headers.set("Cache-Control", "private, no-store"); return result;
}
function originAllowed(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === request.headers.get("host") || new URL(origin).host === request.headers.get("x-forwarded-host"); } catch { return false; }
}
export async function GET(request: NextRequest) {
  const owner = session(request);
  try { const projects = await db.select({ id: shirtProjects.id, name: shirtProjects.name, payload: shirtProjects.payload, updatedAt: shirtProjects.updatedAt }).from(shirtProjects).where(eq(shirtProjects.owner, owner)).orderBy(desc(shirtProjects.updatedAt)).limit(100); return response(request, owner, { projects }); }
  catch { return response(request, owner, { error: "سرور ذخیره‌سازی در دسترس نیست؛ نسخهٔ محلی محفوظ است." }, 503); }
}
export async function POST(request: NextRequest) {
  const owner = session(request);
  if (!originAllowed(request)) return response(request, owner, { error: "مبدأ درخواست مجاز نیست" }, 403);
  try {
    const text = await request.text(); if (text.length > 100_000) return response(request, owner, { error: "حجم پروژه بیش از حد مجاز است" }, 413);
    const input = validateProject(JSON.parse(text));
    const id = UUID.test(input.id) ? input.id : randomUUID(), now = new Date(), payload = { ...input, id, updatedAt: now.toISOString() };
    const saved = await db.insert(shirtProjects).values({ id, owner, name: payload.name, payload, updatedAt: now }).onConflictDoUpdate({ target: shirtProjects.id, set: { name: payload.name, payload, updatedAt: now }, setWhere: eq(shirtProjects.owner, owner) }).returning({ id: shirtProjects.id, payload: shirtProjects.payload });
    if (!saved.length) return response(request, owner, { error: "این پروژه متعلق به این کارگاه نیست" }, 403);
    return response(request, owner, { project: saved[0] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "ذخیره‌سازی ناموفق بود";
    const validation = /معتبر|پشتیبانی|سرشانه|JSON/.test(message);
    return response(request, owner, { error: validation ? message : "سرور ذخیره‌سازی در دسترس نیست؛ نسخهٔ محلی محفوظ است." }, validation ? 400 : 503);
  }
}
export async function DELETE(request: NextRequest) {
  const owner = session(request), id = request.nextUrl.searchParams.get("id");
  if (!originAllowed(request)) return response(request, owner, { error: "مبدأ درخواست مجاز نیست" }, 403);
  if (!id || !UUID.test(id)) return response(request, owner, { error: "شناسه معتبر نیست" }, 400);
  try { const deleted = await db.delete(shirtProjects).where(and(eq(shirtProjects.id, id), eq(shirtProjects.owner, owner))).returning({ id: shirtProjects.id }); return response(request, owner, { deleted: deleted.length > 0 }); }
  catch { return response(request, owner, { error: "حذف از سرور ناموفق بود" }, 503); }
}
