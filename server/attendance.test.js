import test from 'node:test'
import assert from 'node:assert/strict'
import { openDatabase } from './src/config/database.js'
import { workspaceService } from './src/services/workspace.js'
import { pipelineService } from './src/services/pipeline.js'
import { attendanceService, today } from './src/services/attendance.js'
import { recognizeAttendance } from './src/services/attendance-ocr.js'
import { createApp } from './src/app.js'

function fixture() {
  const db = openDatabase(':memory:'),
    workspace = workspaceService(db)
  const company = workspace.saveCompany({
    name: 'Attendance school',
    gmail: 'attendance@gmail.com',
  })
  const year = workspace.saveYear(company.id, { start: 2026 })
  const other = workspace.saveYear(company.id, { start: 2027 })
  const insert = db.prepare(
    'INSERT INTO enquiries (id, yearId, answers, addedAt, stage, admittedAt) VALUES (?, ?, ?, ?, ?, ?)',
  )
  for (const [id, stage, admittedAt] of [
    ['a', 'admission', '2020-01-01'],
    ['b', 'admission', '2020-01-03'],
    ['c', 'demo', ''],
  ]) {
    insert.run(
      id,
      year.id,
      JSON.stringify({
        headers: ['Student name', 'Mobile number'],
        row: [`Student ${id}`, '9876543210'],
      }),
      '2020-01-01',
      stage,
      admittedAt,
    )
  }
  return { db, workspace, company, year, other, service: attendanceService(db, workspace) }
}

test('attendance validates complete reviews, admission eligibility, revisions, totals and workspace isolation', () => {
  const { db, service, company, year, other } = fixture()
  try {
    assert.equal(service.get(company.id, year.id, today()).students.length, 2)
    assert.equal(service.get(company.id, other.id, today()).students.length, 0)
    assert.throws(() => service.get(company.id, year.id, '2026-02-30'), /valid attendance date/)
    const body = {
      date: '2020-01-02',
      revision: 0,
      sendMessages: false,
      entries: [{ studentId: 'a', status: 'present' }],
    }
    service.confirm(company.id, year.id, body)
    assert.throws(() => service.confirm(company.id, year.id, body), /changed/)
    assert.throws(() => service.confirm(company.id, other.id, body), /No admitted students/)
    assert.throws(
      () => service.confirm(company.id, year.id, { ...body, date: '2020-01-03' }),
      /every eligible student/,
    )
    assert.throws(
      () =>
        service.confirm(company.id, year.id, {
          ...body,
          date: '2020-01-03',
          entries: [
            { studentId: 'a', status: 'present' },
            { studentId: 'a', status: 'absent' },
          ],
        }),
      /every eligible student/,
    )
    service.confirm(company.id, year.id, {
      ...body,
      date: '2020-01-03',
      entries: [
        { studentId: 'a', status: 'absent' },
        { studentId: 'b', status: 'present' },
      ],
    })
    const rows = service.report(company.id, year.id)
    assert.deepEqual([rows[0].total, rows[0].present, rows[0].absent], [2, 1, 1])
    assert.equal(rows[1].total, 1)
    assert.equal(rows[0].history.length, 2)
    assert.equal(service.report(company.id, year.id, '2020-01-01', '2020-01-02')[1].total, 0)
    assert.equal(db.prepare('SELECT count(*) AS n FROM attendance_messages').get().n, 0)
    service.confirm(company.id, year.id, {
      ...body,
      revision: 1,
      entries: [{ studentId: 'a', status: 'absent' }],
    })
    assert.equal(service.report(company.id, year.id)[0].total, 2)
    assert.equal(service.report(company.id, year.id)[0].absent, 2)
    const pipeline = pipelineService(db, workspaceService(db))
    pipeline.remove(company.id, year.id, 'a')
    assert.equal(service.get(company.id, year.id, today()).students.length, 1)
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM attendance_entries WHERE studentId = 'a'").get().n,
      2,
    )
    pipeline.remove(company.id, year.id, 'a')
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM attendance_entries WHERE studentId = 'a'").get().n,
      0,
    )
  } finally {
    db.close()
  }
})

test('welcome and monthly messages deduplicate, failures retry with stable idempotency keys, deletes cascade', async () => {
  const { db, service, company, year, workspace } = fixture()
  const previous = process.env.ATTENDANCE_MESSAGE_URL
  process.env.ATTENDANCE_MESSAGE_URL = 'https://messages.example.test/send'
  try {
    const body = {
      date: '2020-01-02',
      revision: 0,
      sendMessages: true,
      entries: [{ studentId: 'a', status: 'present' }],
    }
    service.confirm(company.id, year.id, body)
    service.confirm(company.id, year.id, { ...body, revision: 1 })
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM attendance_messages WHERE kind = 'welcome'").get().n,
      1,
    )
    service.monthly()
    service.monthly()
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM attendance_messages WHERE kind = 'monthly'").get().n,
      1,
    )
    const keys = []
    await service.deliver(async (url, options) => {
      keys.push(options.headers['Idempotency-Key'])
      return { ok: false, status: 503 }
    })
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM attendance_messages WHERE status = 'failed'").get().n,
      4,
    )
    const retryKeys = []
    await service.deliver(async (url, options) => {
      retryKeys.push(options.headers['Idempotency-Key'])
      assert.equal(JSON.parse(options.body).recipient, '9876543210')
      return { ok: true }
    })
    assert.deepEqual(keys, retryKeys)
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM attendance_messages WHERE status = 'sent'").get().n,
      4,
    )
    workspace.deleteYear(company.id, year.id)
    assert.equal(db.prepare('SELECT count(*) AS n FROM attendance_entries').get().n, 0)
    assert.equal(db.prepare('SELECT count(*) AS n FROM attendance_days').get().n, 0)
    assert.equal(db.prepare('SELECT count(*) AS n FROM attendance_messages').get().n, 0)
  } finally {
    if (previous === undefined) delete process.env.ATTENDANCE_MESSAGE_URL
    else process.env.ATTENDANCE_MESSAGE_URL = previous
    db.close()
  }
})

test('OCR sends image and PDF inputs and rejects invalid or incomplete recognition without saving', async () => {
  const previous = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-key'
  try {
    const body = {
      files: [
        { name: 'register.png', data: 'data:image/png;base64,YWJj' },
        { name: 'register.pdf', data: 'data:application/pdf;base64,YWJj' },
      ],
    }
    const rows = [{ name: 'Student a', status: 'absent' }]
    const result = await recognizeAttendance(body, async (url, options) => {
      const payload = JSON.parse(options.body)
      assert.equal(payload.store, false)
      assert.equal(payload.input[0].content[1].type, 'input_image')
      assert.equal(payload.input[0].content[2].type, 'input_file')
      return {
        ok: true,
        json: async () => ({
          status: 'completed',
          output: [{ content: [{ type: 'output_text', text: JSON.stringify({ rows }) }] }],
        }),
      }
    })
    assert.deepEqual(result.rows, rows)
    await assert.rejects(
      recognizeAttendance({ files: [{ name: 'bad.svg', data: 'data:image/svg+xml;base64,YWJj' }] }),
      /Use PDF/,
    )
    await assert.rejects(
      recognizeAttendance(body, async () => ({
        ok: true,
        json: async () => ({ status: 'incomplete' }),
      })),
      /could not be read/,
    )
    delete process.env.OPENAI_API_KEY
    await assert.rejects(recognizeAttendance(body), /not configured/)
  } finally {
    if (previous === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = previous
  }
})

test('attendance HTTP endpoints preserve request validation and scope', async () => {
  const { db, company, year } = fixture()
  const server = createApp(db).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/companies/${company.id}/years/${year.id}/attendance`
    const result = await (await fetch(base + '?date=2020-01-02')).json()
    assert.equal(result.data.revision, 0)
    const response = await fetch(base + '/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: '2020-01-02',
        revision: 0,
        sendMessages: false,
        entries: [{ studentId: 'a', status: 'absent' }],
      }),
    })
    assert.equal(response.status, 200)
    const report = await (await fetch(base + '/report?studentId=a')).json()
    assert.equal(report.data[0].absent, 1)
    assert.equal((await fetch(base.replace(year.id, 'wrong') + '?date=2020-01-02')).status, 404)
    assert.equal(
      (
        await fetch(base + '/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
      400,
    )
  } finally {
    await new Promise((resolve) => server.close(resolve))
    db.close()
  }
})
