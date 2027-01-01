import { integer, pgTable, serial, text, boolean, timestamp } from "drizzle-orm/pg-core";

// Analysis workbench for the shutdown-only intranet search project.
// Static source of truth lives in src/data/analysis.ts; these tables mirror it
// in PostgreSQL so the dashboard is a real fullstack app (Drizzle ORM).

export const implementations = pgTable("implementations", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  stack: text("stack").notNull(),
  files: integer("files").notNull().default(0),
  loc: integer("loc").notNull().default(0),
  vendored: text("vendored").notNull().default(""),
  runStatus: text("run_status").notNull().default("not-run"),
  suiteResult: text("suite_result").notNull().default(""),
  total: integer("total").notNull().default(0),
  notesFa: text("notes_fa").notNull().default(""),
  createdAt: timestamp("created_at").defaultNow(),
});

export const componentScores = pgTable("component_scores", {
  id: serial("id").primaryKey(),
  implSlug: text("impl_slug").notNull(),
  component: text("component").notNull(),
  score: integer("score").notNull().default(0),
  evidence: text("evidence").notNull().default("READ"),
  note: text("note").notNull().default(""),
  refs: text("refs").notNull().default(""),
});

export const testkitResults = pgTable("testkit_results", {
  id: serial("id").primaryKey(),
  implSlug: text("impl_slug").notNull(),
  testId: text("test_id").notNull(),
  expected: text("expected").notNull().default(""),
  actual: text("actual").notNull().default(""),
  pass: boolean("pass"),
  evidence: text("evidence").notNull().default("READ"),
  detail: text("detail").notNull().default(""),
});

export const reusableParts = pgTable("reusable_parts", {
  id: serial("id").primaryKey(),
  implSlug: text("impl_slug").notNull(),
  component: text("component").notNull(),
  paths: text("paths").notNull().default(""),
  score: integer("score").notNull().default(0),
  deps: text("deps").notNull().default(""),
  license: text("license").notNull().default(""),
  extraction: text("extraction").notNull().default("standalone"),
  evidence: text("evidence").notNull().default("READ"),
  reason: text("reason").notNull().default(""),
});
