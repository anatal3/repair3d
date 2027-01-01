import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const shirtPatterns = pgTable("shirt_patterns", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  client: text("client").notNull().default(""),
  payload: jsonb("payload").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
