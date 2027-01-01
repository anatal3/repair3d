import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { characterDossier } from "@/db/schema";
import { DOSSIER, type DossierEntry } from "./dossier";

let synced = false;

/** The dossier lives in PostgreSQL (seeded from the research notes shipped with the code).
 *  If the database is unreachable the page still works from the bundled notes. */
export async function getDossier(): Promise<{ entries: DossierEntry[]; source: string }> {
  try {
    if (!synced) {
      await db.execute(sql`create table if not exists character_dossier (id text primary key, sort integer not null, data jsonb not null)`);
      for (const [i, e] of DOSSIER.entries()) {
        await db.insert(characterDossier).values({ id: e.id, sort: i, data: e }).onConflictDoUpdate({ target: characterDossier.id, set: { sort: i, data: e } });
      }
      synced = true;
    }
    const known = new Set(DOSSIER.map((e) => e.id));
    const rows = await db.select().from(characterDossier).orderBy(asc(characterDossier.sort));
    const entries = rows.map((r) => r.data as DossierEntry).filter((e) => e && known.has(e.id));
    if (entries.length) return { entries, source: "PostgreSQL · character_dossier" };
  } catch (e) {
    console.warn("dossier: database unavailable, using the bundled notes", e);
  }
  return { entries: DOSSIER, source: "bundled research notes" };
}
