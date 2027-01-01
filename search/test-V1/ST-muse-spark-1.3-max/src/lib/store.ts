import { db } from "@/db";
import { implementations, componentScores, testkitResults, reusableParts } from "@/db/schema";
import { IMPLS, SCORES, TESTKIT, PARTS, TOTALS } from "@/data/analysis";
import { sql } from "drizzle-orm";

let seeded: boolean | null = null;

const DDL = `
CREATE TABLE IF NOT EXISTS implementations (id serial PRIMARY KEY, slug text NOT NULL UNIQUE, name text NOT NULL, stack text NOT NULL, files integer NOT NULL DEFAULT 0, loc integer NOT NULL DEFAULT 0, vendored text NOT NULL DEFAULT '', run_status text NOT NULL DEFAULT 'not-run', suite_result text NOT NULL DEFAULT '', total integer NOT NULL DEFAULT 0, notes_fa text NOT NULL DEFAULT '', created_at timestamp DEFAULT now());
CREATE TABLE IF NOT EXISTS component_scores (id serial PRIMARY KEY, impl_slug text NOT NULL, component text NOT NULL, score integer NOT NULL DEFAULT 0, evidence text NOT NULL DEFAULT 'READ', note text NOT NULL DEFAULT '', refs text NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS testkit_results (id serial PRIMARY KEY, impl_slug text NOT NULL, test_id text NOT NULL, expected text NOT NULL DEFAULT '', actual text NOT NULL DEFAULT '', pass boolean, evidence text NOT NULL DEFAULT 'READ', detail text NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS reusable_parts (id serial PRIMARY KEY, impl_slug text NOT NULL, component text NOT NULL, paths text NOT NULL DEFAULT '', score integer NOT NULL DEFAULT 0, deps text NOT NULL DEFAULT '', license text NOT NULL DEFAULT '', extraction text NOT NULL DEFAULT 'standalone', evidence text NOT NULL DEFAULT 'READ', reason text NOT NULL DEFAULT '');
`;

export async function ensureSeeded(): Promise<boolean> {
  if (seeded !== null) return seeded;
  try {
    try {
      await db.execute(sql`select 1 from implementations limit 1`);
    } catch {
      await db.execute(sql.raw(DDL));
    }
    const rows = await db.select({ c: sql<number>`count(*)` }).from(implementations);
    const count = Number(rows[0]?.c ?? 0);
    if (count === 0) {
      await db.insert(implementations).values(
        IMPLS.map((i) => ({
          slug: i.slug, name: i.folder, stack: i.stack, files: i.files, loc: i.loc,
          vendored: i.vendored, runStatus: i.runStatus, suiteResult: i.suiteResult,
          total: TOTALS[i.slug] ?? 0, notesFa: i.notesFa,
        })),
      );
      await db.insert(componentScores).values(
        SCORES.map((s) => ({ implSlug: s.impl, component: s.comp, score: s.score, evidence: s.ev, note: s.note, refs: s.refs })),
      );
      await db.insert(testkitResults).values(
        TESTKIT.map((t) => ({ implSlug: t.impl, testId: t.test, expected: "", actual: t.actual, pass: t.pass, evidence: t.ev, detail: t.detail })),
      );
      await db.insert(reusableParts).values(
        PARTS.map((p) => ({ implSlug: p.impl, component: p.comp, paths: p.paths, score: p.score, deps: p.deps, license: p.license, extraction: p.extraction, evidence: p.ev, reason: p.reason })),
      );
    }
    seeded = true;
  } catch {
    seeded = false;
  }
  return seeded;
}

export type ImplRow = typeof implementations.$inferSelect;
export type ScoreRow = typeof componentScores.$inferSelect;
export type TResRow = typeof testkitResults.$inferSelect;
export type PartRow = typeof reusableParts.$inferSelect;

export async function getImpls(): Promise<{ rows: ImplRow[]; fromDb: boolean }> {
  const ok = await ensureSeeded();
  if (ok) {
    try {
      const rows = await db.select().from(implementations);
      rows.sort((a, b) => a.slug.localeCompare(b.slug));
      return { rows, fromDb: true };
    } catch { /* fall through */ }
  }
  return {
    fromDb: false,
    rows: IMPLS.map((i, n) => ({
      id: n + 1, slug: i.slug, name: i.folder, stack: i.stack, files: i.files, loc: i.loc,
      vendored: i.vendored, runStatus: i.runStatus, suiteResult: i.suiteResult,
      total: TOTALS[i.slug] ?? 0, notesFa: i.notesFa, createdAt: null,
    })),
  };
}

export async function getScores(): Promise<ScoreRow[]> {
  const ok = await ensureSeeded();
  if (ok) {
    try {
      return await db.select().from(componentScores);
    } catch { /* fall through */ }
  }
  return SCORES.map((s, n) => ({ id: n + 1, implSlug: s.impl, component: s.comp, score: s.score, evidence: s.ev, note: s.note, refs: s.refs }));
}

export async function getTestkit(impl?: string): Promise<TResRow[]> {
  const ok = await ensureSeeded();
  if (ok) {
    try {
      const all = await db.select().from(testkitResults);
      return impl ? all.filter((r) => r.implSlug === impl) : all;
    } catch { /* fall through */ }
  }
  const all = TESTKIT.map((t, n) => ({ id: n + 1, implSlug: t.impl, testId: t.test, expected: "", actual: t.actual, pass: t.pass, evidence: t.ev, detail: t.detail }));
  return impl ? all.filter((r) => r.implSlug === impl) : all;
}

export async function getParts(impl?: string): Promise<PartRow[]> {
  const ok = await ensureSeeded();
  if (ok) {
    try {
      const all = await db.select().from(reusableParts);
      return impl ? all.filter((r) => r.implSlug === impl) : all;
    } catch { /* fall through */ }
  }
  const all = PARTS.map((p, n) => ({ id: n + 1, implSlug: p.impl, component: p.comp, score: p.score, paths: p.paths, deps: p.deps, license: p.license, extraction: p.extraction, evidence: p.ev, reason: p.reason }));
  return impl ? all.filter((r) => r.implSlug === impl) : all;
}
