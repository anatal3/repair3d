import { integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Typed view of engine/roozaneh/schema.sql, which is the source of truth (it
// also defines the FTS5 tables and triggers Drizzle cannot express).

export const STATUSES = ["working", "unknown", "filtered", "unreachable", "unverified"] as const;
export type Status = (typeof STATUSES)[number];

export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const sites = sqliteTable("sites", {
  id: integer("id").primaryKey(),
  host: text("host").notNull().unique(),
  title: text("title").notNull().default(""),
  url: text("url").notNull().default(""),
  source: text("source").notNull().default(""),
  status: text("status", { enum: STATUSES }).notNull().default("unverified"),
  reason: text("reason").notNull().default(""),
  flags: text("flags").notNull().default(""),
  loadMs: integer("load_ms"),
  checkedAt: integer("checked_at"),
  lastOkAt: integer("last_ok_at"),
  nextCheckAt: integer("next_check_at"),
  priority: integer("priority").notNull().default(0),
  addedAt: integer("added_at").notNull().default(0),
});

export const siteUrls = sqliteTable(
  "site_urls",
  {
    siteId: integer("site_id").notNull(),
    url: text("url").notNull(),
    source: text("source").notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.url] })],
);

export const pages = sqliteTable("pages", {
  id: integer("id").primaryKey(),
  url: text("url").notNull().unique(),
  siteId: integer("site_id").notNull(),
  title: text("title").notNull().default(""),
  loadMs: integer("load_ms"),
  depth: integer("depth").notNull().default(0),
  truncated: integer("truncated").notNull().default(0),
  via: text("via").notNull().default("scrapy"),
  fetchedAt: integer("fetched_at").notNull(),
  changedAt: integer("changed_at"),
});

export const links = sqliteTable("links", {
  id: integer("id").primaryKey(),
  pageId: integer("page_id").notNull(),
  url: text("url").notNull(),
  anchor: text("anchor").notNull().default(""),
  kind: text("kind", { enum: ["page", "file"] }).notNull().default("page"),
});

export const checkHistory = sqliteTable("check_history", {
  id: integer("id").primaryKey(),
  siteId: integer("site_id").notNull(),
  checkedAt: integer("checked_at").notNull(),
  status: text("status", { enum: STATUSES }).notNull(),
  reason: text("reason").notNull(),
  flags: text("flags").notNull(),
  loadMs: integer("load_ms"),
  httpStatus: integer("http_status"),
  finalUrl: text("final_url").notNull(),
  attempts: text("attempts").notNull(),
  via: text("via").notNull(),
});

export const tags = sqliteTable(
  "tags",
  {
    siteId: integer("site_id").notNull(),
    pageId: integer("page_id").notNull().default(0),
    tag: text("tag").notNull(),
    score: real("score").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.pageId, t.tag] })],
);

export const userOverrides = sqliteTable("user_overrides", {
  id: integer("id").primaryKey(),
  kind: text("kind", { enum: ["delete", "wrong_tag", "working"] }).notNull(),
  scope: text("scope", { enum: ["url", "domain"] }).notNull(),
  target: text("target").notNull(),
  tag: text("tag").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});

export const sources = sqliteTable("sources", {
  id: integer("id").primaryKey(),
  url: text("url").notNull().unique(),
  kind: text("kind", { enum: ["bertina", "directory", "list", "search"] }).notNull(),
  title: text("title").notNull().default(""),
  addedAt: integer("added_at").notNull().default(0),
  lastRunAt: integer("last_run_at"),
  lastResult: text("last_result").notNull().default(""),
  linksFound: integer("links_found").notNull().default(0),
});

export const jobs = sqliteTable("jobs", {
  id: integer("id").primaryKey(),
  kind: text("kind", { enum: ["search", "verify", "extract"] }).notNull(),
  term: text("term").notNull().default(""),
  params: text("params").notNull().default("{}"),
  state: text("state", { enum: ["queued", "running", "paused", "done", "stopped", "failed"] }).notNull().default("queued"),
  want: text("want", { enum: ["run", "pause", "stop"] }).notNull().default("run"),
  phase: text("phase").notNull().default(""),
  fed: integer("fed").notNull().default(0),
  pages: integer("pages").notNull().default(0),
  hits: integer("hits").notNull().default(0),
  maxDepth: integer("max_depth").notNull().default(0),
  message: text("message").notNull().default(""),
  createdAt: integer("created_at").notNull(),
  startedAt: integer("started_at"),
  finishedAt: integer("finished_at"),
});

export const frontier = sqliteTable(
  "frontier",
  {
    jobId: integer("job_id").notNull(),
    url: text("url").notNull(),
    host: text("host").notNull(),
    depth: integer("depth").notNull(),
    state: integer("state").notNull().default(0),
    note: text("note").notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.url] })],
);

export const hits = sqliteTable("hits", {
  id: integer("id").primaryKey(),
  jobId: integer("job_id").notNull(),
  url: text("url").notNull(),
  pageUrl: text("page_url").notNull(),
  kind: text("kind").notNull(),
  depth: integer("depth").notNull(),
  trail: text("trail").notNull(),
  foundAt: integer("found_at").notNull(),
});
