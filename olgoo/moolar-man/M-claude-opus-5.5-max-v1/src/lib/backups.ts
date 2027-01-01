import { db } from "@/db";
import { sql } from "drizzle-orm";

let ready: Promise<unknown> | null = null;
/** جدول را در محیط تازه هم می‌سازد (هم‌ارز drizzle-kit push برای همین یک جدول). */
export function ensureBackupsTable() {
  ready ??= db.execute(sql`create table if not exists shirt_backups (
    id serial primary key,
    label text not null,
    doc_count integer not null,
    payload jsonb not null,
    created_at timestamptz not null default now()
  )`).catch((e) => { ready = null; throw e; });
  return ready;
}
