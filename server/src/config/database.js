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
  if (!columns.includes('admittedAt')) {
    db.exec("ALTER TABLE enquiries ADD COLUMN admittedAt TEXT NOT NULL DEFAULT ''")
    db.exec("UPDATE enquiries SET admittedAt = substr(addedAt, 1, 10) WHERE stage = 'admission'")
  }
  for (const [name, definition] of Object.entries({
    course: "TEXT NOT NULL DEFAULT ''",
    session: "TEXT NOT NULL DEFAULT ''",
    totalFees: 'REAL NOT NULL DEFAULT 0',
    discount: 'REAL NOT NULL DEFAULT 0',
    installments: 'INTEGER NOT NULL DEFAULT 1',
    paid: 'REAL NOT NULL DEFAULT 0',
  })) {
    if (!columns.includes(name)) db.exec(`ALTER TABLE enquiries ADD COLUMN ${name} ${definition}`)
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS attendance_days (
      yearId TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY(yearId, date)
    );
    CREATE TABLE IF NOT EXISTS attendance_entries (
      yearId TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      studentId TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('present', 'absent')),
      PRIMARY KEY(yearId, date, studentId)
    );
    CREATE TABLE IF NOT EXISTS attendance_messages (
      id TEXT PRIMARY KEY,
      yearId TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      studentId TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      period TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      error TEXT NOT NULL DEFAULT '',
      UNIQUE(yearId, studentId, kind, period)
    );
    CREATE TABLE IF NOT EXISTS exams (
      id TEXT PRIMARY KEY,
      yearId TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      examDate TEXT NOT NULL,
      maxMarks REAL NOT NULL DEFAULT 100,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS exam_results (
      examId TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      studentId TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
      marks REAL,
      absent INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(examId, studentId)
    );
    CREATE TABLE IF NOT EXISTS fee_payments (
      id TEXT PRIMARY KEY,
      yearId TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      studentId TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      paidAt TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'Scanner',
      reference TEXT NOT NULL DEFAULT '',
      receiptImage TEXT NOT NULL DEFAULT '',
      receiptNo TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS admission_cancellations (
      id TEXT PRIMARY KEY,
      yearId TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      studentId TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
      cancelledAt TEXT NOT NULL,
      reason TEXT NOT NULL,
      refundAmount REAL NOT NULL DEFAULT 0,
      refundReference TEXT NOT NULL DEFAULT '',
      refundReceiptImage TEXT NOT NULL DEFAULT ''
    );
  `)
  if (
    !db
      .prepare('PRAGMA table_info(attendance_messages)')
      .all()
      .some((column) => column.name === 'attempts')
  )
    db.exec('ALTER TABLE attendance_messages ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0')
  return db
}
