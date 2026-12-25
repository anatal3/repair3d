import { integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";

// Research dossier for every character in the film: what each face is based on
// (photograph / age regression / artistic reconstruction / unnamed composite).
export const characterDossier = pgTable("character_dossier", {
  id: text("id").primaryKey(),
  sort: integer("sort").notNull(),
  data: jsonb("data").notNull(),
});
