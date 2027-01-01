import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const time = (name: string) => timestamp(name, { withTimezone: true });

export const sites = pgTable(
  "sites",
  {
    id: serial("id").primaryKey(),
    host: text("host").notNull().unique(), // lower-case, without "www."
    url: text("url").notNull(),
    source: text("source").notNull(),
    priority: integer("priority").notNull().default(10),
    status: text("status").notNull().default("unverified"),
    reason: text("reason").notNull().default(""),
    flags: text("flags").array().notNull().default(sql`'{}'::text[]`),
    title: text("title").notNull().default(""),
    loadMs: integer("load_ms"),
    lastChecked: time("last_checked"),
    nextCheck: time("next_check"),
    failStreak: integer("fail_streak").notNull().default(0),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [index("sites_due_idx").on(t.priority, t.nextCheck), index("sites_status_idx").on(t.status)],
);

export const pages = pgTable(
  "pages",
  {
    id: serial("id").primaryKey(),
    url: text("url").notNull().unique(),
    host: text("host").notNull(),
    title: text("title").notNull().default(""),
    text: text("text").notNull().default(""),
    norm: text("norm").notNull().default(""),
    tsv: tsvector("tsv").generatedAlwaysAs((): SQL => sql`to_tsvector('simple'::regconfig, "norm")`),
    sections: jsonb("sections").$type<{ id: string; text: string }[]>().notNull().default([]),
    status: text("status").notNull(),
    reason: text("reason").notNull().default(""),
    flags: text("flags").array().notNull().default(sql`'{}'::text[]`),
    httpStatus: integer("http_status"),
    loadMs: integer("load_ms"),
    contentHash: text("content_hash").notNull().default(""),
    fetchedAt: time("fetched_at").notNull().defaultNow(),
  },
  (t) => [index("pages_tsv_idx").using("gin", t.tsv), index("pages_host_idx").on(t.host)],
);

export const links = pgTable(
  "links",
  {
    id: serial("id").primaryKey(),
    fromUrl: text("from_url").notNull(),
    toUrl: text("to_url").notNull(),
    toHost: text("to_host").notNull(),
    anchor: text("anchor").notNull().default(""),
    kind: text("kind").notNull().default("page"), // page | file
    norm: text("norm").notNull().default(""),
    tsv: tsvector("tsv").generatedAlwaysAs((): SQL => sql`to_tsvector('simple'::regconfig, "norm")`),
  },
  (t) => [uniqueIndex("links_pair_idx").on(t.fromUrl, t.toUrl), index("links_tsv_idx").using("gin", t.tsv)],
);

export const checkHistory = pgTable(
  "check_history",
  {
    id: serial("id").primaryKey(),
    target: text("target").notNull(),
    status: text("status").notNull(),
    reason: text("reason").notNull().default(""),
    loadMs: integer("load_ms"),
    method: text("method").notNull().default(""),
    checkedAt: time("checked_at").notNull().defaultNow(),
  },
  (t) => [index("history_target_idx").on(t.target)],
);

export const tags = pgTable(
  "tags",
  {
    id: serial("id").primaryKey(),
    host: text("host").notNull(),
    url: text("url").notNull(),
    tag: text("tag").notNull(),
    count: integer("count").notNull().default(1),
  },
  (t) => [uniqueIndex("tags_url_tag_idx").on(t.url, t.tag), index("tags_host_idx").on(t.host), index("tags_tag_idx").on(t.tag)],
);

export const userOverrides = pgTable(
  "user_overrides",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(), // delete | wrong_tag | mark_working
    scope: text("scope").notNull(), // url | domain
    target: text("target").notNull(),
    tag: text("tag").notNull().default(""),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("overrides_unique_idx").on(t.kind, t.scope, t.target, t.tag)],
);

export const sources = pgTable("sources", {
  id: serial("id").primaryKey(),
  url: text("url").notNull().unique(),
  kind: text("kind").notNull().default("site"), // site | directory
  linkCount: integer("link_count").notNull().default(0),
  lastExtracted: time("last_extracted"),
  createdAt: time("created_at").notNull().defaultNow(),
});

export const jobs = pgTable("jobs", {
  id: serial("id").primaryKey(),
  term: text("term").notNull(),
  norm: text("norm").notNull(),
  status: text("status").notNull().default("running"), // running | paused | done
  maxDepth: integer("max_depth").notNull(),
  maxPages: integer("max_pages").notNull(),
  scanned: integer("scanned").notNull().default(0),
  found: integer("found").notNull().default(0),
  message: text("message").notNull().default(""),
  createdAt: time("created_at").notNull().defaultNow(),
});

export const frontier = pgTable(
  "frontier",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id").notNull(),
    url: text("url").notNull(),
    host: text("host").notNull(),
    depth: integer("depth").notNull().default(0),
    priority: integer("priority").notNull().default(0),
    done: boolean("done").notNull().default(false),
  },
  (t) => [
    uniqueIndex("frontier_job_url_idx").on(t.jobId, t.url),
    index("frontier_next_idx").on(t.jobId, t.done, t.priority),
    index("frontier_host_idx").on(t.jobId, t.host),
  ],
);

export const netLog = pgTable("net_log", {
  id: serial("id").primaryKey(),
  at: time("at").notNull().defaultNow(),
  via: text("via").notNull(),
  host: text("host").notNull(),
  address: text("address").notNull().default(""),
  url: text("url").notNull().default(""),
  outcome: text("outcome").notNull().default(""),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});
