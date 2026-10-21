import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const boothConfigs = sqliteTable("booth_configs", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  note: text("note").notNull().default(""),
  itemsJson: text("items_json").notNull(),
  machinesJson: text("machines_json").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

/** Jediný řádek (id = "default") — sdílená live scéna. */
export const liveScene = sqliteTable("live_scene", {
  id: text("id").primaryKey(),
  revision: integer("revision").notNull().default(0),
  itemsJson: text("items_json").notNull(),
  machinesJson: text("machines_json").notNull(),
  boothShiftJson: text("booth_shift_json").notNull(),
  viewToken: text("view_token"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export type BoothConfigRow = typeof boothConfigs.$inferSelect;
export type LiveSceneRow = typeof liveScene.$inferSelect;
