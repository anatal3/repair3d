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
} from "drizzle-orm/pg-core";

// ---- Sites (one row per host) --------------------------------------------
// status: unverified | working | unknown | unreachable | filtered
export const sites = pgTable(
  "sites",
  {
    id: serial("id").primaryKey(),
    host: text("host").notNull(),
    status: text("status").notNull().default("unverified"),
    manualStatus: text("manual_status"), // "working" when user overrides the engine
    bestUrl: text("best_url"), // the variant that actually opened
    title: text("title"),
    source: text("source").notNull().default("seed"),
    flags: jsonb("flags").$type<string[]>().notNull().default([]), // slow | incomplete
    lastReason: text("last_reason"),
    lastLoadMs: integer("last_load_ms"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    nextCheckAt: timestamp("next_check_at", { withTimezone: true }),
    checkCount: integer("check_count").notNull().default(0),
    deleted: boolean("deleted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("sites_host_uq").on(t.host),
    index("sites_status_idx").on(t.status),
    index("sites_next_check_idx").on(t.nextCheckAt),
  ],
);

// ---- Pages (every crawled page, its text/words and metadata) --------------
export const pages = pgTable(
  "pages",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id").references(() => sites.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    host: text("host").notNull(),
    title: text("title"),
    text: text("text").notNull().default(""),
    normalizedText: text("normalized_text").notNull().default(""),
    wordCount: integer("word_count").notNull().default(0),
    contentHash: text("content_hash"),
    httpStatus: integer("http_status"),
    loadMs: integer("load_ms"),
    depth: integer("depth").notNull().default(0),
    sections: jsonb("sections").$type<{ id: string; heading: string }[]>().notNull().default([]),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("pages_url_uq").on(t.url), index("pages_host_idx").on(t.host)],
);

// ---- Links found on pages --------------------------------------------------
export const links = pgTable(
  "links",
  {
    id: serial("id").primaryKey(),
    fromPageId: integer("from_page_id").references(() => pages.id, { onDelete: "cascade" }),
    fromUrl: text("from_url").notNull(),
    toUrl: text("to_url").notNull(),
    toHost: text("to_host").notNull(),
    anchorText: text("anchor_text"),
    discoveredAt: timestamp("discovered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("links_from_to_uq").on(t.fromUrl, t.toUrl),
    index("links_to_host_idx").on(t.toHost),
  ],
);

// ---- Check history (every attempt of the verification engine) -------------
export const checkHistory = pgTable(
  "check_history",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id").references(() => sites.id, { onDelete: "cascade" }),
    host: text("host").notNull(),
    result: text("result").notNull(), // working | unknown | unreachable | filtered
    reason: text("reason").notNull(),
    urlTried: text("url_tried"),
    method: text("method").notNull(), // node-http | httpx | dnsx | chromium | manual
    resolver: text("resolver"),
    httpStatus: integer("http_status"),
    loadMs: integer("load_ms"),
    attempts: jsonb("attempts").$type<unknown[]>().notNull().default([]),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("check_history_site_idx").on(t.siteId, t.checkedAt)],
);

// ---- Tags (#keywords from the dictionary) ---------------------------------
export const tags = pgTable(
  "tags",
  {
    id: serial("id").primaryKey(),
    siteId: integer("site_id").references(() => sites.id, { onDelete: "cascade" }),
    pageId: integer("page_id").references(() => pages.id, { onDelete: "cascade" }),
    host: text("host").notNull(),
    tag: text("tag").notNull(),
    hits: integer("hits").notNull().default(1),
    source: text("source").notNull().default("dictionary"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tags_page_tag_uq").on(t.pageId, t.tag), index("tags_host_idx").on(t.host), index("tags_tag_idx").on(t.tag)],
);

// ---- Permanent user overrides ---------------------------------------------
// kind: delete | wrong_tag | mark_working
// scope: host | url
export const userOverrides = pgTable(
  "user_overrides",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(),
    scope: text("scope").notNull(),
    target: text("target").notNull(),
    value: text("value"), // tag name for wrong_tag
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("overrides_uq").on(t.kind, t.scope, t.target, t.value), index("overrides_target_idx").on(t.target)],
);

// ---- Discovery sources (seed lists, directory pages, Bertina) --------------
export const sources = pgTable(
  "sources",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(), // directory | seedlist | engine
    url: text("url").notNull(),
    label: text("label"),
    enabled: boolean("enabled").notNull().default(true),
    lastExtractedAt: timestamp("last_extracted_at", { withTimezone: true }),
    lastResult: text("last_result"),
    linksFound: integer("links_found").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sources_url_uq").on(t.url)],
);

// ---- Dictionary for the Aho-Corasick automaton -----------------------------
export const dictionary = pgTable(
  "dictionary",
  {
    id: serial("id").primaryKey(),
    term: text("term").notNull(),
    normalized: text("normalized").notNull(),
    lang: text("lang").notNull().default("fa"),
    tag: text("tag").notNull(), // the #tag emitted when matched
  },
  (t) => [uniqueIndex("dictionary_normalized_uq").on(t.normalized)],
);

// ---- Deep search jobs ------------------------------------------------------
// status: queued | running | paused | done | stopped | error
export const searchJobs = pgTable(
  "search_jobs",
  {
    id: serial("id").primaryKey(),
    term: text("term").notNull(),
    normalizedTerm: text("normalized_term").notNull(),
    status: text("status").notNull().default("queued"),
    maxDepth: integer("max_depth").notNull().default(5),
    maxPages: integer("max_pages").notNull().default(300),
    pagesScanned: integer("pages_scanned").notNull().default(0),
    pagesQueued: integer("pages_queued").notNull().default(0),
    hitsCount: integer("hits_count").notNull().default(0),
    lastMessage: text("last_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

// frontier state: queued | done | failed | skipped
export const crawlFrontier = pgTable(
  "crawl_frontier",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id").notNull().references(() => searchJobs.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    host: text("host").notNull(),
    depth: integer("depth").notNull().default(0),
    priority: integer("priority").notNull().default(5),
    state: text("state").notNull().default("queued"),
    parentUrl: text("parent_url"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("frontier_job_url_uq").on(t.jobId, t.url), index("frontier_job_state_idx").on(t.jobId, t.state, t.priority)],
);

export const searchHits = pgTable(
  "search_hits",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id").notNull().references(() => searchJobs.id, { onDelete: "cascade" }),
    pageId: integer("page_id").references(() => pages.id, { onDelete: "set null" }),
    url: text("url").notNull(), // exact page / section / folder URL
    host: text("host").notNull(),
    kind: text("kind").notNull(), // text | section | link
    snippet: text("snippet"),
    depth: integer("depth").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("hits_job_url_uq").on(t.jobId, t.url)],
);

// ---- Settings (key/value) -------------------------------------------------
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---- Every outgoing connection the app makes --------------------------------
export const connectionLog = pgTable(
  "connection_log",
  {
    id: serial("id").primaryKey(),
    host: text("host").notNull(),
    ip: text("ip"),
    port: integer("port"),
    protocol: text("protocol").notNull(), // https | http | dns | tcp-probe
    purpose: text("purpose").notNull(),
    resolver: text("resolver"),
    outcome: text("outcome"),
    ms: integer("ms"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("connlog_at_idx").on(t.at)],
);
