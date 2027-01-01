import { pgTable, uuid, varchar, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import type { Project } from "../../olgoo/shirt-mueller/src/core/fields";
export const shirtProjects = pgTable("shirt_projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  owner: varchar("owner", { length: 64 }).notNull(),
  name: varchar("name", { length: 80 }).notNull(),
  payload: jsonb("payload").$type<Project>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("shirt_projects_owner_updated_idx").on(table.owner, table.updatedAt)]);
