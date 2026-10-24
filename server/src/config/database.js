import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const serverRoot = fileURLToPath(new URL('../../', import.meta.url))
export function openDatabase(
  filename = resolve(serverRoot, process.env.DATABASE_PATH || 'data/coaching.sqlite'),
) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true })
  const db = new Database(filename)
  db.pragma('foreign_keys = ON')
  db.pragma('journal_mode = WAL')
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      gmail TEXT NOT NULL COLLATE NOCASE UNIQUE,
      gmail_key TEXT NOT NULL COLLATE NOCASE UNIQUE
    );
    CREATE TABLE IF NOT EXISTS academic_years (
      id TEXT PRIMARY KEY,
      companyId TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      start INTEGER NOT NULL CHECK(start BETWEEN 1900 AND 9998),
      UNIQUE(companyId, start)
    );
    CREATE TABLE IF NOT EXISTS enquiries (
      id TEXT PRIMARY KEY,
      yearId TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      answers TEXT NOT NULL,
      addedAt TEXT NOT NULL
    );
  `)
  const columns = db
    .prepare('PRAGMA table_info(enquiries)')
    .all()
    .map((column) => column.name)
  if (!columns.includes('stage'))
    db.exec(
      "ALTER TABLE enquiries ADD COLUMN stage TEXT NOT NULL DEFAULT 'enquiry' CHECK(stage IN ('enquiry', 'demo', 'admission', 'promotional', 'deleted'))",
    )
  if (!columns.includes('demoAt'))
    db.exec("ALTER TABLE enquiries ADD COLUMN demoAt TEXT NOT NULL DEFAULT ''")
  if (!columns.includes('notes'))
    db.exec("ALTER TABLE enquiries ADD COLUMN notes TEXT NOT NULL DEFAULT ''")
  return db
}
