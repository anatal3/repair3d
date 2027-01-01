import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  customType,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Storage design (adapted from the spec's SQLite FTS5 layout):
 *  - sites          : the initial database + everything discovered later.
 *                     All entries start as "unverified".
 *  - check_history  : every verification attempt (status, reason, load time).
 *  - pages          : every crawled page, its extracted words (FTS) and links.
 *  - links          : out-links found on verified/crawled pages (BFS frontier).
 *  - tags           : Aho-Corasick keyword tags per site.
 *  - overrides      : permanent user overrides (wrong tag / deleted / mark working).
 *  - crawl_jobs     : deep-search jobs (pause / resume / limits).
 *  - verify_jobs    : batch verification jobs (uptime-kuma style re-checks).
 *  - connections    : honest audit log of EVERY outgoing connection.
 *  - settings       : resolvers, timeouts, gate strictness, crawl defaults.
 *  - dictionary     : the persisted Aho-Corasick dictionary (FA + EN).
 */

export const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const sites = pgTable(
  "sites",
  {
    id: serial("id").primaryKey(),
    url: text("url").notNull().unique(),
    domain: text("domain").notNull(),
    // unverified | working | unknown | unreachable | filtered
    status: text("status").notNull().default("unverified"),
    reason: text("reason"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastLoadMs: integer("last_load_ms"),
    isSlow: boolean("is_slow").notNull().default(false),
    isIncomplete: boolean("is_incomplete").notNull().default(false),
    // Manual "mark as working" override — wins over the engine, permanently.
    manualWorking: boolean("manual_working").notNull().default(false),
    // "Delete" stays deleted; deleted sites never return in any result.
    deleted: boolean("deleted").notNull().default(false),
    source: text("source").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("sites_domain_idx").on(t.domain),
    index("sites_status_idx").on(t.status),
    index("sites_deleted_idx").on(t.deleted),
  ],
);

export const checkHistory = pgTable(
  "check_history",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    reason: text("reason"),
    loadMs: integer("load_ms"),
    resolver: text("resolver"),
    method: text("method"),
    checkedAt: timestamp("checked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("check_history_site_idx").on(t.siteId, t.checkedAt)],
);

export const pages = pgTable(
  "pages",
  {
    id: serial("id").primaryKey(),
    url: text("url").notNull().unique(),
    siteId: integer("site_id").references(() => sites.id, {
      onDelete: "set null",
    }),
    title: text("title"),
    // Extracted readable text (trafilatura-style extraction).
    text: text("text").notNull().default(""),
    // Persian-normalized text (ی/ي ، ک/ك ، نیم‌فاصله) for exact matching.
    normText: text("norm_text").notNull().default(""),
    // FTS vector (PostgreSQL equivalent of SQLite FTS5).
    tsv: tsvector("tsv"),
    depth: integer("depth").notNull().default(0),
    statusCode: integer("status_code"),
    // Content hash for change detection (changedetection.io style).
    contentHash: text("content_hash"),
    crawledAt: timestamp("crawled_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("pages_site_idx").on(t.siteId),
    index("pages_tsv_idx").using("gin", t.tsv),
    index("pages_norm_trgm_idx").using("gin", sql`${t.normText} gin_trgm_ops`),
  ],
);

export const links = pgTable(
  "links",
  {
    id: serial("id").primaryKey(),
    fromPageId: integer("from_page_id").references(() => pages.id, {
      onDelete: "cascade",
    }),
    toUrl: text("to_url").notNull(),
    domain: text("domain").notNull(),
    depth: integer("depth").notNull().default(1),
    followed: boolean("followed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("links_from_idx").on(t.fromPageId),
    index("links_followed_idx").on(t.followed),
    uniqueIndex("links_from_to_idx").on(t.fromPageId, t.toUrl),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    keyword: text("keyword").notNull(),
    normalized: text("normalized").notNull(),
    hits: integer("hits").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("tags_site_keyword_idx").on(t.siteId, t.normalized),
    index("tags_keyword_idx").on(t.keyword),
  ],
);

/**
 * Permanent user overrides. "Wrong tag" suppresses that tag for the URL or
 * domain; "Delete" stays deleted; "mark as working" wins over the engine.
 */
export const overrides = pgTable(
  "overrides",
  {
    id: serial("id").primaryKey(),
    // wrong_tag | deleted | mark_working
    kind: text("kind").notNull(),
    siteId: integer("site_id").references(() => sites.id, {
      onDelete: "cascade",
    }),
    domain: text("domain"),
    keyword: text("keyword"),
    normalized: text("normalized"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("overrides_site_idx").on(t.siteId),
    index("overrides_domain_idx").on(t.domain),
  ],
);

export const crawlJobs = pgTable("crawl_jobs", {
  id: serial("id").primaryKey(),
  term: text("term").notNull(),
  // running | paused | done | cancelled
  status: text("status").notNull().default("running"),
  depthLimit: integer("depth_limit").notNull().default(3),
  pageLimit: integer("page_limit").notNull().default(200),
  pagesScanned: integer("pages_scanned").notNull().default(0),
  // Exact pages where the term was found (URL + snippet).
  found: jsonb("found").notNull().default([]),
  message: text("message"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const verifyJobs = pgTable("verify_jobs", {
  id: serial("id").primaryKey(),
  scope: text("scope").notNull().default("unverified"),
  // running | paused | done | cancelled
  status: text("status").notNull().default("running"),
  total: integer("total").notNull().default(0),
  done: integer("done").notNull().default(0),
  message: text("message"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const connections = pgTable(
  "connections",
  {
    id: serial("id").primaryKey(),
    url: text("url").notNull(),
    resolver: text("resolver"),
    // verify | crawl | bertina | import | gate | asset
    purpose: text("purpose").notNull(),
    status: integer("status"),
    ok: boolean("ok").notNull().default(false),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("connections_created_idx").on(t.createdAt)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const dictionary = pgTable(
  "dictionary",
  {
    id: serial("id").primaryKey(),
    word: text("word").notNull(),
    normalized: text("normalized").notNull(),
    category: text("category").notNull().default("general"),
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("dictionary_norm_idx").on(t.normalized)],
);
