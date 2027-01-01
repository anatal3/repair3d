import { integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/** پشتیبان‌های سروری الگوهای پیراهن (همان JSON پشتیبان فایلی برنامهٔ تک‌فایل) */
export const shirtBackups = pgTable("shirt_backups", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  docCount: integer("doc_count").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
