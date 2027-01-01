import { existsSync, linkSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { DATA, DB_FILE, ENGINE } from "@/lib/paths";
import * as schema from "./schema";

const holder = globalThis as typeof globalThis & { __roozanehDb?: DatabaseSync };

/** First run: unpack the seed database that shipped with the app. */
function install(): void {
  if (existsSync(DB_FILE)) return;
  mkdirSync(DATA, { recursive: true });
  const temp = `${DB_FILE}.ui${process.pid}`;
  writeFileSync(temp, gunzipSync(readFileSync(join(ENGINE, "seed/seed.db.gz"))));
  try {
    linkSync(temp, DB_FILE); // the engine may be doing the same; whoever is first wins
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  } finally {
    unlinkSync(temp);
  }
}

function connection(): DatabaseSync {
  if (!holder.__roozanehDb) {
    install();
    const opened = new DatabaseSync(DB_FILE);
    opened.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=8000;");
    holder.__roozanehDb = opened;
  }
  return holder.__roozanehDb;
}

/** Drizzle over Node's built-in SQLite: no native module to ship in the bundle. */
export const db = drizzle(
  async (query, params, method) => {
    const statement = connection().prepare(query);
    const values = params as SQLInputValue[];
    if (method === "run") {
      statement.run(...values);
      return { rows: [] };
    }
    statement.setReturnArrays(true);
    if (method === "get") return { rows: statement.get(...values) as unknown as unknown[] };
    return { rows: statement.all(...values) as unknown as unknown[][] };
  },
  { schema },
);

let queue: Promise<unknown> = Promise.resolve();

/** One write transaction at a time on the shared connection. */
export function transaction<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(async () => {
    connection().exec("BEGIN IMMEDIATE");
    try {
      const result = await work();
      connection().exec("COMMIT");
      return result;
    } catch (error) {
      connection().exec("ROLLBACK");
      throw error;
    }
  });
  queue = next.catch(() => undefined);
  return next;
}
