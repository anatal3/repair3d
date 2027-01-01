import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

// PostgreSQL holds only the operator's settings. Everything the crawler learns
// (sites, pages, links, check history, tags, overrides, jobs, connection log)
// lives in the local SQLite/FTS5 index owned by engine/.
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
