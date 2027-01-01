import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/**
 * "کویر" — Shutdown-only Intranet Search Engine for Iran's national intranet.
 * All timestamps are timestamptz. Status enum (text):
 *   unverified | working | slow->working(slow=true) | unknown | unreachable | filtered
 * Effective status is computed at read time: manual override wins over engine.
 */

export const sites = pgTable(
  "sites",
  {
    id: serial("id").primaryKey(),
    url: text("url").notNull(),
    domain: text("domain").notNull(),
    name: text("name"),
    description: text("description"),
    category: text("category"),
    source: text("source").notNull().default("user"),
    status: text("status").notNull().default("unverified"),
    slow: boolean("slow").notNull().default(false),
    incomplete: boolean("incomplete").notNull().default(false),
    httpStatus: integer("http_status"),
    loadTimeMs: integer("load_time_ms"),
    reason: text("reason"),
    deleted: boolean("deleted").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("sites_url_key").on(t.url),
    index("sites_domain_idx").on(t.domain),
    index("sites_status_idx").on(t.status),
    index("sites_deleted_idx").on(t.deleted),
  ]
);

export const pages = pgTable(
  "pages",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    depth: integer("depth").notNull().default(0),
    httpStatus: integer("http_status"),
    finalUrl: text("final_url"),
    title: text("title"),
    text: text("text"),
    normText: text("norm_text"),
    wordCount: integer("word_count").notNull().default(0),
    bytes: integer("bytes").notNull().default(0),
    contentHash: text("content_hash"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("pages_url_key").on(t.url), index("pages_site_idx").on(t.siteId)]
);

export const links = pgTable(
  "links",
  {
    id: serial("id").primaryKey(),
    sourcePageId: integer("source_page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    targetUrl: text("target_url").notNull(),
    anchor: text("anchor"),
  },
  (t) => [index("links_target_idx").on(t.targetUrl), index("links_source_idx").on(t.sourcePageId)]
);

export const checkHistory = pgTable(
  "check_history",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
    outcome: text("outcome").notNull(), // working | unknown | unreachable | filtered
    httpStatus: integer("http_status"),
    loadTimeMs: integer("load_time_ms"),
    reason: text("reason"),
    resolver: text("resolver"),
    method: text("method"), // https | http | https-www | http-www | headless
    error: text("error"),
  },
  (t) => [index("check_site_idx").on(t.siteId), index("check_time_idx").on(t.checkedAt)]
);

export const tags = pgTable(
  "tags",
  {
    id: serial("id").primaryKey(),
    word: text("word").notNull(),
    norm: text("norm").notNull(),
    lang: text("lang").notNull().default("fa"),
  },
  (t) => [uniqueIndex("tags_norm_key").on(t.norm)]
);

export const siteTags = pgTable(
  "site_tags",
  {
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    tagId: integer("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    source: text("source").notNull().default("auto"), // auto | manual
  },
  (t) => [uniqueIndex("site_tags_key").on(t.siteId, t.tagId)]
);

/** «Wrong tag» — permanent suppression of a tag for a URL or a whole domain. */
export const tagSuppressions = pgTable(
  "tag_suppressions",
  {
    id: serial("id").primaryKey(),
    scope: text("scope").notNull(), // url | domain
    target: text("target").notNull(),
    tagNorm: text("tag_norm").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tag_sup_key").on(t.scope, t.target, t.tagNorm)]
);

/** Manual overrides that beat the engine. type: mark_working */
export const userOverrides = pgTable(
  "user_overrides",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("user_overrides_site_idx").on(t.siteId)]
);

export const crawlJobs = pgTable(
  "crawl_jobs",
  {
    id: serial("id").primaryKey(),
    term: text("term").notNull(),
    status: text("status").notNull().default("queued"), // queued|running|paused|done|error
    maxDepth: integer("max_depth").notNull().default(4),
    maxPages: integer("max_pages").notNull().default(120),
    pagesCrawled: integer("pages_crawled").notNull().default(0),
    pagesMatched: integer("pages_matched").notNull().default(0),
    message: text("message"),
    log: jsonb("log").notNull().default([]),
    startedAt: timestamp("started_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("crawl_jobs_status_idx").on(t.status)]
);

export const frontier = pgTable(
  "frontier",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id")
      .notNull()
      .references(() => crawlJobs.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    depth: integer("depth").notNull(),
    status: text("status").notNull().default("pending"), // pending|done|failed|skipped
    error: text("error"),
  },
  (t) => [
    uniqueIndex("frontier_job_url_key").on(t.jobId, t.url),
    index("frontier_status_idx").on(t.jobId, t.status),
  ]
);

export const matches = pgTable(
  "matches",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id")
      .notNull()
      .references(() => crawlJobs.id, { onDelete: "cascade" }),
    pageId: integer("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    term: text("term").notNull(),
    snippet: text("snippet"),
  },
  (t) => [index("matches_job_idx").on(t.jobId)]
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});
