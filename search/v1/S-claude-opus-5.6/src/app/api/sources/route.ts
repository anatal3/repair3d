import { desc } from "drizzle-orm";
import { db } from "@/db";
import { sources } from "@/db/schema";
import { addSource } from "@/engine/sources";
import { body, handle } from "../respond";

export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => ({ sources: await db.select().from(sources).orderBy(desc(sources.createdAt)).limit(200) }));
}

export async function POST(request: Request) {
  return handle(async () => {
    const data = await body(request);
    return { url: await addSource(String(data.url ?? ""), data.kind === "directory" ? "directory" : "site") };
  });
}
