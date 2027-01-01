import { integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const systemSnapshots = pgTable("system_snapshots", {
  id: serial("id").primaryKey(),
  totalSites: integer("total_sites").notNull().default(0),
  totalPages: integer("total_pages").notNull().default(0),
  totalLinks: integer("total_links").notNull().default(0),
  totalTags: integer("total_tags").notNull().default(0),
  sitesByStatus: jsonb("sites_by_status").$type<Record<string, number>>().notNull().default({}),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull(),
});

export const shutdownAuditEvents = pgTable("shutdown_audit_events", {
  id: serial("id").primaryKey(),
  action: text("action").notNull(),
  target: text("target").notNull().default(""),
  verdict: text("verdict").notNull().default(""),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
