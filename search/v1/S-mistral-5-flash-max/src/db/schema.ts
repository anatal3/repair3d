import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";

export const sites = pgTable("sites", {
  id: serial("id").primaryKey(),
  url: text("url").notNull().unique(),
  domain: text("domain").notNull(),
  title: text("title"),
  status: text("status").notNull().default("unverified"),
  reason: text("reason"),
  loadTime: integer("load_time"),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  source: text("source").notNull().default("offline-bundle"),
  deleted: boolean("deleted").notNull().default(false),
  manualWorking: boolean("manual_working").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pages = pgTable("pages", {
  id: serial("id").primaryKey(),
  siteId: integer("site_id").references(() => sites.id, { onDelete: "cascade" }),
  url: text("url").notNull().unique(),
  title: text("title"),
  text: text("text").notNull().default(""),
  section: text("section"),
  depth: integer("depth").notNull().default(0),
  contentHash: text("content_hash"),
  crawledAt: timestamp("crawled_at", { withTimezone: true }).notNull().defaultNow(),
});

export const links = pgTable("links", {
  id: serial("id").primaryKey(),
  fromPageId: integer("from_page_id").references(() => pages.id, { onDelete: "cascade" }),
  toUrl: text("to_url").notNull(),
  discoveredAt: timestamp("discovered_at", { withTimezone: true }).notNull().defaultNow(),
});

export const checkHistory = pgTable("check_history", {
  id: serial("id").primaryKey(),
  siteId: integer("site_id").references(() => sites.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  reason: text("reason").notNull(),
  loadTime: integer("load_time"),
  resolver: text("resolver"),
  attemptedUrl: text("attempted_url").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tags = pgTable("tags", {
  id: serial("id").primaryKey(),
  siteId: integer("site_id").references(() => sites.id, { onDelete: "cascade" }),
  pageId: integer("page_id").references(() => pages.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull(),
  source: text("source").notNull().default("ahocorasick"),
  suppressed: boolean("suppressed").notNull().default(false),
});

export const userOverrides = pgTable("user_overrides", {
  id: serial("id").primaryKey(),
  url: text("url"),
  domain: text("domain"),
  action: text("action").notNull(),
  tag: text("tag"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const crawlJobs = pgTable("crawl_jobs", {
  id: serial("id").primaryKey(),
  query: text("query").notNull(),
  normalizedQuery: text("normalized_query").notNull(),
  status: text("status").notNull().default("queued"),
  depthLimit: integer("depth_limit").notNull().default(4),
  pageLimit: integer("page_limit").notNull().default(100),
  pagesScanned: integer("pages_scanned").notNull().default(0),
  foundCount: integer("found_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const connectionEvents = pgTable("connection_events", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(),
  target: text("target").notNull(),
  outcome: text("outcome").notNull(),
  detail: text("detail"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SiteRecord = typeof sites.$inferSelect;
export type PageRecord = typeof pages.$inferSelect;
export type CrawlJobRecord = typeof crawlJobs.$inferSelect;
