import { fail } from '../utils/validation.js'

export function pipelineService(db, workspace) {
  function record(companyId, yearId, id) {
    workspace.year(companyId, yearId)
    const row = db
      .prepare("SELECT * FROM enquiries WHERE id = ? AND yearId = ? AND stage != 'deleted'")
      .get(id, yearId)
    if (!row) fail(404, 'Student record not found in this academic year.')
    return row
  }
  return {
    list(companyId, yearId, stage) {
      workspace.year(companyId, yearId)
      if (!['enquiry', 'demo', 'admission', 'promotional'].includes(stage))
        fail(400, 'Invalid section.')
      return db
        .prepare('SELECT * FROM enquiries WHERE yearId = ? AND stage = ? ORDER BY addedAt DESC, id')
        .all(yearId, stage)
        .map((row) => ({ ...row, answers: JSON.parse(row.answers) }))
    },
    edit(companyId, yearId, id, body) {
      const row = record(companyId, yearId, id)
      const original = JSON.parse(row.answers)
      if (
        !Array.isArray(body?.row) ||
        body.row.length !== original.headers.length ||
        !body.row.every((value) => typeof value === 'string' && value.length <= 10000)
      )
        fail(400, 'Provide valid answers for every field.')
      if (
        typeof body.notes !== 'string' ||
        body.notes.length > 5000 ||
        typeof body.demoAt !== 'string' ||
        (body.demoAt !== '' &&
          (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.demoAt) ||
            !Number.isFinite(Date.parse(body.demoAt))))
      )
        fail(400, 'Provide valid demo details and notes.')
      db.prepare(
        'UPDATE enquiries SET answers = ?, notes = ?, demoAt = ? WHERE id = ? AND yearId = ?',
      ).run(
        JSON.stringify({ headers: original.headers, row: body.row }),
        body.notes.trim(),
        body.demoAt,
        id,
        yearId,
      )
      return { id }
    },
    move(companyId, yearId, id, stage) {
      const row = record(companyId, yearId, id)
      const allowed = {
        enquiry: ['demo', 'promotional'],
        demo: ['admission', 'promotional'],
        admission: ['promotional'],
        promotional: ['deleted'],
      }
      if (!allowed[row.stage]?.includes(stage))
        fail(
          409,
          'This student has already moved or this transition is not allowed. Refresh the section.',
        )
      if (stage === 'deleted') return this.remove(companyId, yearId, id)
      const result = db
        .prepare('UPDATE enquiries SET stage = ? WHERE id = ? AND yearId = ? AND stage = ?')
        .run(stage, id, yearId, row.stage)
      if (!result.changes) fail(409, 'Student status changed. Refresh and try again.')
      if (stage === 'admission')
        db.prepare("UPDATE enquiries SET admittedAt = ? WHERE id = ? AND admittedAt = ''").run(
          new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()),
          id,
        )
      return { id, stage }
    },
    remove(companyId, yearId, id) {
      const row = record(companyId, yearId, id)
      if (row.stage !== 'promotional') return this.move(companyId, yearId, id, 'promotional')
      db.transaction(() => {
        db.prepare('DELETE FROM attendance_entries WHERE studentId = ?').run(id)
        db.prepare('DELETE FROM attendance_messages WHERE studentId = ?').run(id)
        // Retain only an import tombstone so the Google response is not reimported.
        db.prepare(
          "UPDATE enquiries SET stage = 'deleted', answers = '{}', notes = '', demoAt = '', admittedAt = '' WHERE id = ?",
        ).run(id)
      })()
      return { id, stage: 'deleted' }
    },
  }
}
