import { fail } from '../utils/validation.js'
import { randomUUID } from 'node:crypto'

export function admissionDetails(body) {
  const result = {}
  for (const key of ['totalFees', 'discount', 'paid', 'installments']) {
    const value = Number(body?.[key])
    if (
      body?.[key] === '' ||
      body?.[key] == null ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 100000000
    )
      fail(400, 'Enter valid fees, discount, installments and paid amount.')
    result[key] = value
  }
  if (
    !Number.isInteger(result.installments) ||
    result.installments < 1 ||
    result.installments > 120
  )
    fail(400, 'Installments must be between 1 and 120.')
  if (result.discount > result.totalFees || result.paid > result.totalFees - result.discount)
    fail(400, 'Discount or paid amount exceeds the fees due.')
  if (typeof body.course !== 'string' || !body.course.trim() || body.course.length > 150 || typeof body.session !== 'string' || !body.session.trim() || body.session.length > 100)
    fail(400, 'Select a course and enter a batch.')
  if (body.paymentMethod) {
    if (!['Cash', 'Cheque', 'UPI', 'NEFT'].includes(body.paymentMethod) || typeof body.paymentDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.paymentDate))
      fail(400, 'Choose a valid payment method and date.')
    if (body.paymentMethod === 'Cheque' && !body.chequeNumber?.trim() && !body.reference?.trim()) fail(400, 'Enter the cheque number.')
    if (body.paymentMethod === 'UPI' && !body.upiCode?.trim()) fail(400, 'Enter the UPI transaction code.')
    if (body.paymentMethod === 'NEFT' && !body.neftReference?.trim()) fail(400, 'Enter the NEFT reference.')
  }
  return { ...result, course: body.course, session: body.session }
}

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
    add(companyId, yearId, body) {
      workspace.year(companyId, yearId)
      const fees = admissionDetails(body)
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const contact = typeof body.contact === 'string' ? body.contact.trim() : ''
      if (name.length < 2 || name.length > 150 || !/^[+\d ()-]{7,25}$/.test(contact))
        fail(400, 'Enter a student name and valid phone number.')
      const id = randomUUID()
      const admittedAt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
        new Date(),
      )
      db.prepare(
        `INSERT INTO enquiries (id, yearId, answers, addedAt, stage, admittedAt, totalFees, discount, installments, paid, course, session)
        VALUES (?, ?, ?, ?, 'admission', ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        yearId,
        JSON.stringify({ headers: ['Student name', 'Mobile number'], row: [name, contact] }),
        new Date().toISOString(),
        admittedAt,
        fees.totalFees,
        fees.discount,
        fees.installments,
        fees.paid,
        fees.course,
        fees.session,
      )
      return { id, stage: 'admission' }
    },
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
      const fees = body.admission ? admissionDetails(body.admission) : null
      db.transaction(() => {
        if (fees)
          db.prepare(
            'UPDATE enquiries SET totalFees = ?, discount = ?, installments = ?, paid = ?, course = ?, session = ? WHERE id = ?',
          ).run(
            fees.totalFees,
            fees.discount,
            fees.installments,
            fees.paid,
            fees.course,
            fees.session,
            id,
          )
        db.prepare(
          'UPDATE enquiries SET answers = ?, notes = ?, demoAt = ? WHERE id = ? AND yearId = ?',
        ).run(
          JSON.stringify({ headers: original.headers, row: body.row }),
          body.notes.trim(),
          body.demoAt,
          id,
          yearId,
        )
      })()
      return { id }
    },
    move(companyId, yearId, id, stage, details) {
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
      const fees = stage === 'admission' ? admissionDetails(details) : null
      return db.transaction(() => {
        const result = db
          .prepare('UPDATE enquiries SET stage = ? WHERE id = ? AND yearId = ? AND stage = ?')
          .run(stage, id, yearId, row.stage)
        if (!result.changes) fail(409, 'Student status changed. Refresh and try again.')
        if (fees)
          db.prepare(
            'UPDATE enquiries SET totalFees = ?, discount = ?, installments = ?, paid = ?, course = ?, session = ? WHERE id = ?',
          ).run(
            fees.totalFees,
            fees.discount,
            fees.installments,
            fees.paid,
            fees.course,
            fees.session,
            id,
          )
        if (stage === 'admission')
          db.prepare("UPDATE enquiries SET admittedAt = ? WHERE id = ? AND admittedAt = ''").run(
            new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()),
            id,
          )
        return { id, stage }
      })()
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
