import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ponds (
  id TEXT PRIMARY KEY,
  number INTEGER NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_te TEXT NOT NULL,
  side_en TEXT NOT NULL,
  side_te TEXT NOT NULL,
  stocking_date TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS feed_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pond_id TEXT NOT NULL REFERENCES ponds(id),
  date TEXT NOT NULL,
  qty_kg REAL NOT NULL,
  source TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pond_id TEXT NOT NULL REFERENCES ponds(id),
  taken_at TEXT NOT NULL,
  param TEXT NOT NULL,
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  source TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS concerns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pond_id TEXT NOT NULL REFERENCES ponds(id),
  opened_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'closed')),
  symptoms TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  summary_te TEXT NOT NULL,
  closed_at TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pond_id TEXT NOT NULL REFERENCES ponds(id),
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  concern_id INTEGER REFERENCES concerns(id),
  payload TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tech_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pond_id TEXT NOT NULL REFERENCES ponds(id),
  concern_id INTEGER REFERENCES concerns(id),
  at TEXT NOT NULL,
  text TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('action', 'medicine')),
  done INTEGER NOT NULL DEFAULT 0,
  done_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_feed_pond ON feed_logs(pond_id, date);
CREATE INDEX IF NOT EXISTS idx_readings_pond ON readings(pond_id, param, taken_at);
CREATE INDEX IF NOT EXISTS idx_concerns_pond ON concerns(pond_id, status);
CREATE INDEX IF NOT EXISTS idx_diary_pond ON diary(pond_id, at);
`;

export type Db = DatabaseSync;

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  return db;
}

export function getMeta(db: Db, key: string): string | null {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setMeta(db: Db, key: string, value: string): void {
  db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

export function inTransaction<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
