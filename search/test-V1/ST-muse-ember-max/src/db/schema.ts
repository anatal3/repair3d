import { integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const implementations = pgTable("implementations", {
  id: serial("id").primaryKey(),
  folder: text("folder").notNull().unique(),
  stack: text("stack").notNull(),
  size: text("size").notNull(),
  files: integer("files").notNull(),
  loc: integer("loc").notNull(),
  total: integer("total").notNull(),
  runStatus: text("run_status").notNull(),
  strengths: text("strengths").notNull(),
  weaknesses: text("weaknesses").notNull(),
  reusable: text("reusable").notNull(),
  vendored: text("vendored").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const componentScores = pgTable("component_scores", {
  id: serial("id").primaryKey(),
  implFolder: text("impl_folder").notNull(),
  component: text("component").notNull(), // A..M
  score: integer("score").notNull(),
  evidence: text("evidence").notNull(), // VERIFIED | READ | CLAIMED
  note: text("note").notNull(),
});

export const reusableComponents = pgTable("reusable_components", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  sourceFolder: text("source_folder").notNull(),
  paths: jsonb("paths").notNull(),
  component: text("component").notNull(),
  score: integer("score").notNull(),
  dependencies: text("dependencies").notNull(),
  license: text("license").notNull(),
  difficulty: text("difficulty").notNull(),
  evidence: text("evidence").notNull(),
  notes: text("notes").notNull(),
});

export const testResults = pgTable("test_results", {
  id: serial("id").primaryKey(),
  implFolder: text("impl_folder").notNull(),
  testName: text("test_name").notNull(),
  result: text("result").notNull(), // pass | fail | not-run | verified
  evidence: text("evidence").notNull(),
  detail: text("detail").notNull(),
});
