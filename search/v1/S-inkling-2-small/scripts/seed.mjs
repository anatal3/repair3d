/** Idempotent seed of the initial intranet database (all entries start as "unverified"). */
import pg from "pg";
import fs from "fs";
import path from "path";

const url = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/app_db";
const entries = JSON.parse(fs.readFileSync(path.join(process.cwd(), "src/data/seed.json"), "utf8"));
const pool = new pg.Pool({ connectionString: url });

const client = await pool.connect();
try {
  const existing = await client.query("SELECT url FROM sites");
  const have = new Set(existing.rows.map((r) => r.url));
  const toInsert = [];
  for (const e of entries) {
    if (have.has(e.url)) continue;
    let domain;
    try { domain = new URL(e.url).hostname.replace(/^www\./, ""); } catch { continue; }
    toInsert.push([e.url, domain, e.name ?? null, e.description ?? null, e.category ?? null, e.source ?? "seed", "unverified"]);
  }
  console.log(`seed: ${entries.length} total, ${have.size} already present, inserting ${toInsert.length}`);
  const CHUNK = 400;
  let inserted = 0;
  for (let i = 0; i < toInsert.length; i += CHUNK) {
    const chunk = toInsert.slice(i, i + CHUNK);
    const values = [];
    const params = [];
    let p = 1;
    for (const row of chunk) {
      values.push(`($${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++})`);
      params.push(...row);
    }
    const res = await client.query(
      `INSERT INTO sites (url, domain, name, description, category, source, status) VALUES ${values.join(",")} ON CONFLICT (url) DO NOTHING`,
      params
    );
    inserted += res.rowCount;
  }
  const counts = await client.query("SELECT source, count(*) FROM sites GROUP BY source ORDER BY 2 DESC");
  console.log("inserted:", inserted);
  console.table(counts.rows);
} finally {
  client.release();
  await pool.end();
}
