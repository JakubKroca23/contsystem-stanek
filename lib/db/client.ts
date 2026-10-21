import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

type SqliteDb = InstanceType<typeof Database>;

const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "booth.db");

function resolveDbPath() {
  return process.env.BOOTH_DB_PATH || DEFAULT_DB_PATH;
}

function ensureSchema(sqlite: SqliteDb) {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS booth_configs (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL,
      machines_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS booth_configs_updated_at_idx ON booth_configs (updated_at DESC);

    CREATE TABLE IF NOT EXISTS live_scene (
      id TEXT PRIMARY KEY NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0,
      items_json TEXT NOT NULL,
      machines_json TEXT NOT NULL,
      booth_shift_json TEXT NOT NULL,
      view_token TEXT,
      updated_at INTEGER NOT NULL
    );
  `);
}

declare global {
  // eslint-disable-next-line no-var
  var __boothSqlite: SqliteDb | undefined;
  // eslint-disable-next-line no-var
  var __boothDb: ReturnType<typeof drizzle<typeof schema>> | undefined;
}

export function getDb() {
  if (globalThis.__boothDb && globalThis.__boothSqlite) return globalThis.__boothDb;

  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  ensureSchema(sqlite);

  const db = drizzle(sqlite, { schema });
  globalThis.__boothSqlite = sqlite;
  globalThis.__boothDb = db;
  return db;
}
