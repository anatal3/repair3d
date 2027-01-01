// Imports the initial database (built before the shutdown) from the local file.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { sites, sources } from "../db/schema";
import { isDeleted, loadOverrides } from "./store";

const g = globalThis as typeof globalThis & { __seed?: Promise<number> | null };

export function ensureSeeded(): Promise<number> {
  g.__seed ??= importSeed().catch((e) => {
    g.__seed = null;
    throw e;
  });
  return g.__seed;
}

async function importSeed() {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from settings where key = 'seeded'`)).rows as { n: number }[];
  if (n) return 0;
  const file = path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "seed.tsv.gz");
  if (!fs.existsSync(file)) return 0;
  const lines = zlib.gunzipSync(fs.readFileSync(file)).toString("utf8").split("\n").filter(Boolean);
  const o = await loadOverrides();
  let batch: (typeof sites.$inferInsert)[] = [];
  let count = 0;
  const flush = async () => {
    if (batch.length) await db.insert(sites).values(batch).onConflictDoNothing();
    count += batch.length;
    batch = [];
  };
  for (const line of lines) {
    const [host, url, source, priority, kind] = line.split("\t");
    if (isDeleted(o, url)) continue;
    batch.push({ host, url, source, priority: Number(priority) });
    if (kind) await db.insert(sources).values({ url, kind }).onConflictDoNothing();
    if (batch.length >= 3000) await flush();
  }
  await flush();
  await db.execute(sql`insert into settings(key, value) values ('seeded', 'true'::jsonb) on conflict do nothing`);
  return count;
}
