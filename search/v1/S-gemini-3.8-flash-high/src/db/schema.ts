import { pgTable, serial, text, timestamp, boolean, integer, jsonb } from 'drizzle-orm/pg-core';

export const intranetAuditLogs = pgTable('intranet_audit_logs', {
  id: serial('id').primaryKey(),
  action: text('action').notNull(), // 'search', 'verify', 'crawl', 'override', 'test'
  target: text('target'),
  details: text('details'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const intranetSources = pgTable('intranet_sources', {
  id: serial('id').primaryKey(),
  url: text('url').notNull().unique(),
  domain: text('domain').notNull(),
  title: text('title'),
  sourceType: text('source_type').default('directory').notNull(), // 'seed', 'user_added', 'bertina'
  extractedLinksCount: integer('extracted_links_count').default(0),
  lastVerifiedAt: timestamp('last_verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const intranetSettings = pgTable('intranet_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const intranetUserOverrides = pgTable('intranet_user_overrides', {
  id: serial('id').primaryKey(),
  overrideType: text('override_type').notNull(), // 'delete', 'wrong_tag', 'mark_working'
  targetDomain: text('target_domain').notNull(),
  targetUrl: text('target_url'),
  value: text('value'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
