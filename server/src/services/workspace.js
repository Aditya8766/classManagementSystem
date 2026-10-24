import { randomUUID } from 'node:crypto'
import { companyInput, yearInput, fail } from '../utils/validation.js'

export function workspaceService(db) {
  function company(id) {
    const row = db.prepare('SELECT id, name, gmail FROM companies WHERE id = ?').get(id)
    if (!row) fail(404, 'Company not found.')
    return row
  }
  function year(companyId, id) {
    company(companyId)
    const row = db
      .prepare('SELECT id, companyId, start FROM academic_years WHERE companyId = ? AND id = ?')
      .get(companyId, id)
    if (!row) fail(404, 'Academic year not found for this company.')
    return row
  }
  return {
    rejectDeletion() {
      fail(400, 'Explicit confirmation is required to delete all local data.')
    },
    deleteAllLocalData() {
      // All application tables in the current schema, children first.
      db.transaction(() => {
        db.prepare('DELETE FROM enquiries').run()
        db.prepare('DELETE FROM academic_years').run()
        db.prepare('DELETE FROM companies').run()
      })()
      return { deleted: true }
    },
    companies: () =>
      db.prepare('SELECT id, name, gmail FROM companies ORDER BY name COLLATE NOCASE').all(),
    company,
    saveCompany(body, id) {
      const input = companyInput(body)
      if (id) company(id)
      else id = randomUUID()
      db.prepare(
        `INSERT INTO companies (id, name, gmail, gmail_key) VALUES (@id, @name, @gmail, @gmail_key)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name, gmail=excluded.gmail, gmail_key=excluded.gmail_key`,
      ).run({ id, ...input })
      return company(id)
    },
    deleteCompany(id) {
      company(id)
      db.prepare('DELETE FROM companies WHERE id = ?').run(id)
      return { id }
    },
    years(companyId) {
      company(companyId)
      return db
        .prepare(
          'SELECT id, companyId, start FROM academic_years WHERE companyId = ? ORDER BY start DESC',
        )
        .all(companyId)
    },
    year,
    saveYear(companyId, body, id) {
      company(companyId)
      const start = yearInput(body)
      if (id) year(companyId, id)
      else id = randomUUID()
      db.prepare(
        `INSERT INTO academic_years (id, companyId, start) VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET start=excluded.start`,
      ).run(id, companyId, start)
      return year(companyId, id)
    },
    deleteYear(companyId, id) {
      year(companyId, id)
      db.prepare('DELETE FROM academic_years WHERE companyId = ? AND id = ?').run(companyId, id)
      return { id }
    },
  }
}
