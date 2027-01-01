import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/** Approval decisions recorded by the reviewer of the analysis (phase gate before assembly). */
export const decisions = pgTable("decisions", {
  id: serial("id").primaryKey(),
  topic: text("topic").notNull(),
  decision: text("decision").notNull(),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Decision = typeof decisions.$inferSelect;
