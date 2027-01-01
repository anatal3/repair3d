import { db } from "@/db";
import { shirtBackups } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

let ready: Promise<unknown> | null = null;
/** جدول اگر با drizzle-kit push ساخته نشده باشد، همین‌جا یک بار ساخته می‌شود. */
const ensure = () =>
  (ready ??= db.execute(sql`
    create table if not exists shirt_backups (
      id serial primary key,
      label text not null,
      count integer not null default 0,
      docs jsonb not null,
      created_at timestamptz not null default now()
    )`).catch((e) => {
    ready = null;
    throw e;
  }));

export async function GET(req: Request) {
  try {
    await ensure();
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (Number.isInteger(id) && id > 0) {
      const [row] = await db.select().from(shirtBackups).where(eq(shirtBackups.id, id)).limit(1);
      if (!row) return NextResponse.json({ error: "پشتیبان پیدا نشد." }, { status: 404 });
      return NextResponse.json({ id: row.id, label: row.label, docs: row.docs });
    }
    const rows = await db
      .select({ id: shirtBackups.id, label: shirtBackups.label, count: shirtBackups.count, createdAt: shirtBackups.createdAt })
      .from(shirtBackups).orderBy(desc(shirtBackups.id)).limit(10);
    return NextResponse.json({ backups: rows });
  } catch {
    return NextResponse.json({ error: "پایگاه داده در دسترس نیست." }, { status: 503 });
  }
}

export async function POST(req: Request) {
  try {
    const text = await req.text();
    if (text.length > 4_000_000) return NextResponse.json({ error: "پشتیبان بزرگ‌تر از ۴ مگابایت است." }, { status: 413 });
    const body = JSON.parse(text) as { label?: unknown; docs?: unknown };
    if (!Array.isArray(body.docs) || body.docs.length === 0 || body.docs.length > 1000) {
      return NextResponse.json({ error: "فهرست الگوها نامعتبر است." }, { status: 400 });
    }
    const label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 120) : "پشتیبان";
    await ensure();
    const [row] = await db.insert(shirtBackups).values({ label, count: body.docs.length, docs: body.docs }).returning({ id: shirtBackups.id });
    return NextResponse.json({ id: row.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ذخیرهٔ پشتیبان انجام نشد." }, { status: 400 });
  }
}
