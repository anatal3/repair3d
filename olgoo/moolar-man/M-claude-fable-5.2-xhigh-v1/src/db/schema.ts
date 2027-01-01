import { integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/** پشتیبان سمت سرور برای الگوهای پیراهن (اختیاری؛ برنامهٔ اصلی آفلاین و با حافظهٔ مرورگر کار می‌کند). */
export const shirtBackups = pgTable("shirt_backups", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  count: integer("count").notNull().default(0),
  docs: jsonb("docs").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
