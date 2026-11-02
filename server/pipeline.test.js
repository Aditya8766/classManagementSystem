import test from 'node:test'
import assert from 'node:assert/strict'
import { openDatabase } from './src/config/database.js'
import { workspaceService } from './src/services/workspace.js'
import { pipelineService } from './src/services/pipeline.js'
import { addEnquiry } from './src/services/enquiries.js'
import { attendanceService, today } from './src/services/attendance.js'

test('student pipeline preserves edits, isolates workspaces and enforces exclusive transitions', () => {
  const db = openDatabase(':memory:')
  try {
    const workspace = workspaceService(db),
      pipeline = pipelineService(db, workspace)
    const company = workspace.saveCompany({ name: 'Pipeline school', gmail: 'pipeline@gmail.com' })
    const year = workspace.saveYear(company.id, { start: 2026 }),
      other = workspace.saveYear(company.id, { start: 2027 })
    const manualFees = {
      totalFees: 10000,
      discount: 1000,
      installments: 3,
      paid: 1000,
      course: '12',
      session: 'Evening',
    }
    assert.throws(
      () => pipeline.add(company.id, other.id, { ...manualFees, name: '', contact: '9876543210' }),
      /student name/,
    )
    const manual = pipeline.add(company.id, other.id, {
      ...manualFees,
      name: 'Manual student',
      contact: '9876543210',
    })
    assert.equal(attendanceService(db, workspace).roster(company.id, other.id)[0].id, manual.id)
    assert.equal(attendanceService(db, workspace).roster(company.id, year.id).length, 0)
    const record = {
      id: 'a'.repeat(64),
      answers: JSON.stringify({ headers: ['Name', 'Phone'], row: ['Student', '0012345678'] }),
    }
    addEnquiry(db, record, year.id)
    assert.equal(pipeline.list(company.id, year.id, 'enquiry').length, 1)
    assert.throws(() => pipeline.move(company.id, other.id, record.id, 'demo'), /not found/)
    assert.throws(() => pipeline.move(company.id, year.id, record.id, 'admission'), /not allowed/)
    pipeline.edit(company.id, year.id, record.id, {
      row: ['Updated', '0012345678'],
      demoAt: '2026-10-25T10:30',
      notes: 'Bring workbook',
    })
    pipeline.move(company.id, year.id, record.id, 'demo')
    assert.equal(pipeline.list(company.id, year.id, 'enquiry').length, 0)
    const demo = pipeline.list(company.id, year.id, 'demo')[0]
    assert.deepEqual(demo.answers.row, ['Updated', '0012345678'])
    assert.equal(demo.notes, 'Bring workbook')
    assert.throws(() => pipeline.move(company.id, year.id, record.id, 'demo'), /not allowed/)
    const fees = {
      totalFees: 12000,
      discount: 2000,
      installments: 2,
      paid: 3000,
      course: '11',
      session: 'Morning',
    }
    assert.throws(() => pipeline.move(company.id, year.id, record.id, 'admission'), /valid fees/)
    assert.throws(
      () => pipeline.move(company.id, year.id, record.id, 'admission', { ...fees, paid: 11000 }),
      /exceeds/,
    )
    assert.throws(
      () =>
        pipeline.move(company.id, year.id, record.id, 'admission', { ...fees, installments: 1.5 }),
      /Installments/,
    )
    assert.equal(pipeline.list(company.id, year.id, 'demo').length, 1)
    pipeline.move(company.id, year.id, record.id, 'admission', fees)
    const admitted = pipeline.list(company.id, year.id, 'admission')[0]
    assert.equal(admitted.totalFees - admitted.discount - admitted.paid, 7000)
    assert.equal(admitted.course, '11')
    assert.equal(admitted.session, 'Morning')
    const attendance = attendanceService(db, workspace)
    const student = attendance.roster(company.id, year.id)[0]
    assert.equal(student.id, record.id)
    assert.equal(student.course, '11')
    assert.equal(student.session, 'Morning')
    attendance.confirm(company.id, year.id, {
      date: today(),
      revision: 0,
      sendMessages: false,
      entries: [{ studentId: record.id, status: 'present' }],
    })
    assert.equal(attendance.report(company.id, year.id)[0].present, 1)
    pipeline.edit(company.id, year.id, record.id, {
      row: admitted.answers.row,
      demoAt: admitted.demoAt,
      notes: admitted.notes,
      admission: { ...fees, paid: 5000, session: 'Evening' },
    })
    assert.equal(attendance.roster(company.id, year.id)[0].session, 'Evening')
    assert.equal(pipeline.list(company.id, year.id, 'admission')[0].paid, 5000)
    assert.equal(pipeline.list(company.id, year.id, 'demo').length, 0)
    assert.equal(pipeline.list(company.id, year.id, 'admission').length, 1)
    pipeline.remove(company.id, year.id, record.id)
    assert.equal(pipeline.list(company.id, year.id, 'admission').length, 0)
    assert.equal(pipeline.list(company.id, year.id, 'promotional').length, 1)
    const second = { ...record, id: 'b'.repeat(64) }
    addEnquiry(db, second, year.id)
    pipeline.move(company.id, year.id, second.id, 'demo')
    pipeline.move(company.id, year.id, second.id, 'promotional')
    assert.equal(pipeline.list(company.id, year.id, 'demo').length, 0)
    assert.equal(pipeline.list(company.id, year.id, 'promotional').length, 2)
    pipeline.remove(company.id, year.id, second.id)
    assert.equal(pipeline.list(company.id, year.id, 'promotional').length, 1)
    assert.equal(
      db.prepare('SELECT answers FROM enquiries WHERE id = ?').get(second.id).answers,
      '{}',
    )
    assert.equal(addEnquiry(db, second, year.id).alreadyAdded, true)
    assert.throws(
      () => pipeline.edit(company.id, year.id, record.id, { row: ['Wrong length'] }),
      /valid answers/,
    )
    workspace.deleteYear(company.id, year.id)
    workspace.deleteYear(company.id, other.id)
    assert.equal(db.prepare('SELECT count(*) AS count FROM enquiries').get().count, 0)
  } finally {
    db.close()
  }
})
