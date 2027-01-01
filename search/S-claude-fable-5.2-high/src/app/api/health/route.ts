import { count } from "drizzle-orm";
import { db } from "@/db";
import { sources } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.select({ n: count() }).from(sources);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
