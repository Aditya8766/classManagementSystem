import { randomUUID } from 'node:crypto'
import { fail } from '../utils/validation.js'

export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
export function validDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  )
}
export function studentDetails(row) {
  const answers = JSON.parse(row.answers)
  const value = (pattern) =>
    answers.row[answers.headers.findIndex((header) => pattern.test(header))] || ''
  const parentName = value(/parent.*name|guardian.*name|father.*name|mother.*name/i)
  const parentContact = value(/parent.*(whatsapp|phone|mobile)|guardian.*(whatsapp|phone|mobile)|father.*(phone|mobile)|mother.*(phone|mobile)/i)
  return {
    id: row.id,
    name: value(/student.*name|name.*student|full.*name|^name$/i) || 'Unnamed student',
    contact: value(/student.*(whatsapp|mobile|phone)|^whatsapp|^mobile|^phone|contact.*number/i) || value(/whatsapp|mobile|phone/i) || value(/e.?mail/i),
    parentName,
    parentContact,
    admittedAt: row.admittedAt,
    course: row.course || value(/course|class|standard/i),
    session: row.session || value(/session|batch|morning|evening/i),
  }
}
export function attendanceService(db, workspace) {
  function roster(companyId, yearId) {
    workspace.year(companyId, yearId)
    return db
      .prepare(
        "SELECT * FROM enquiries WHERE yearId = ? AND stage = 'admission' ORDER BY addedAt, id",
      )
      .all(yearId)
      .map(studentDetails)
  }
  function summary(yearId, studentId, from, to) {
    return db
      .prepare(
        `SELECT count(*) AS total, coalesce(sum(status = 'present'), 0) AS present,
      coalesce(sum(status = 'absent'), 0) AS absent FROM attendance_entries
      WHERE yearId = ? AND studentId = ? AND date BETWEEN ? AND ?`,
      )
      .get(yearId, studentId, from, to)
  }
  function queue(yearId, student, kind, period, from, to) {
    const totals = summary(yearId, student.id, from, to)
    const text =
      kind === 'welcome'
        ? `Welcome ${student.name}! Your attendance record is ready.`
        : `${student.name}: ${from} to ${to}. Total recorded days: ${totals.total}, present: ${totals.present}, absent: ${totals.absent}.`
    db.prepare(
      `INSERT INTO attendance_messages (id, yearId, studentId, kind, period, payload)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(yearId, studentId, kind, period) DO NOTHING`,
    ).run(
      randomUUID(),
      yearId,
      student.id,
      kind,
      period,
      JSON.stringify({ recipient: student.contact, name: student.name, text, totals, from, to }),
    )
  }
  return {
    roster,
    summary,
    get(companyId, yearId, date) {
      if (!validDate(date)) fail(400, 'Choose a valid attendance date.')
      return {
        students: roster(companyId, yearId),
        entries: db
          .prepare('SELECT studentId, status FROM attendance_entries WHERE yearId = ? AND date = ?')
          .all(yearId, date),
        revision:
          db
            .prepare('SELECT revision FROM attendance_days WHERE yearId = ? AND date = ?')
            .get(yearId, date)?.revision || 0,
        messagingConfigured: Boolean(process.env.ATTENDANCE_MESSAGE_URL),
        messages: db
          .prepare(
            'SELECT id, studentId, kind, period, status, error FROM attendance_messages WHERE yearId = ? ORDER BY rowid DESC LIMIT 200',
          )
          .all(yearId),
      }
    },
    confirm(companyId, yearId, body) {
      const students = roster(companyId, yearId)
      if (!validDate(body?.date) || body.date > today())
        fail(400, 'Choose a valid date up to today.')
      const eligible = students.filter(
        (student) => !student.admittedAt || student.admittedAt <= body.date,
      )
      if (!eligible.length) fail(400, 'No admitted students are eligible on this date.')
      if (
        !Array.isArray(body.entries) ||
        body.entries.length !== eligible.length ||
        new Set(body.entries.map((entry) => entry?.studentId)).size !== eligible.length ||
        !body.entries.every(
          (entry) =>
            eligible.some((s) => s.id === entry?.studentId) &&
            ['present', 'absent'].includes(entry.status),
        )
      )
        fail(400, 'Mark every eligible student present or absent before confirming.')
      if (typeof body.sendMessages !== 'boolean' || !Number.isInteger(body.revision))
        fail(400, 'Invalid confirmation options.')
      return db.transaction(() => {
        const revision =
          db
            .prepare('SELECT revision FROM attendance_days WHERE yearId = ? AND date = ?')
            .get(yearId, body.date)?.revision || 0
        if (body.revision !== revision)
          fail(409, 'Attendance changed. Reload this date before confirming.')
        db.prepare(
          `INSERT INTO attendance_days (yearId, date, revision) VALUES (?, ?, 1)
          ON CONFLICT(yearId, date) DO UPDATE SET revision = revision + 1`,
        ).run(yearId, body.date)
        const insert =
          db.prepare(`INSERT INTO attendance_entries (yearId, date, studentId, status) VALUES (?, ?, ?, ?)
          ON CONFLICT(yearId, date, studentId) DO UPDATE SET status = excluded.status`)
        for (const entry of body.entries)
          insert.run(yearId, body.date, entry.studentId, entry.status)
        if (body.sendMessages) {
          const start = new Date(body.date + 'T00:00:00Z')
          start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7))
          for (const student of eligible) {
            queue(yearId, student, 'welcome', 'once', body.date, body.date)
            queue(
              yearId,
              student,
              'weekly',
              `${body.date}:${revision + 1}`,
              start.toISOString().slice(0, 10),
              body.date,
            )
          }
        }
        return { saved: true, revision: revision + 1 }
      })()
    },
    report(companyId, yearId, from = '1900-01-01', to = today(), studentId) {
      if (!validDate(from) || !validDate(to) || from > to)
        fail(400, 'Choose a valid report period.')
      const students = roster(companyId, yearId).filter((s) => !studentId || s.id === studentId)
      if (studentId && !students.length) fail(404, 'Admitted student not found.')
      return students.map((student) => ({
        ...student,
        ...summary(yearId, student.id, from, to),
        history: db
          .prepare(
            'SELECT date, status FROM attendance_entries WHERE yearId = ? AND studentId = ? AND date BETWEEN ? AND ? ORDER BY date DESC',
          )
          .all(yearId, student.id, from, to),
      }))
    },
    sendReport(companyId, yearId, body) {
      if (!body || typeof body.studentId !== 'string') fail(400, 'Select a student.')
      const reports = this.report(companyId, yearId, body.from, body.to, body.studentId)
      const from = body.from || '1900-01-01',
        to = body.to || today()
      db.transaction(() => {
        for (const student of reports) queue(yearId, student, 'report', `${from}:${to}`, from, to)
      })()
      return { queued: reports.length }
    },
    monthly() {
      const periods = db
        .prepare(
          `SELECT DISTINCT e.yearId, substr(e.date, 1, 7) AS month, y.companyId
        FROM attendance_entries e JOIN academic_years y ON y.id = e.yearId WHERE substr(e.date, 1, 7) < ?`,
        )
        .all(today().slice(0, 7))
      db.transaction(() => {
        for (const period of periods) {
          const from = period.month + '-01',
            end = new Date(from + 'T00:00:00Z')
          end.setUTCMonth(end.getUTCMonth() + 1)
          end.setUTCDate(0)
          const to = end.toISOString().slice(0, 10)
          for (const student of roster(period.companyId, period.yearId)) {
            if (summary(period.yearId, student.id, from, to).total)
              queue(period.yearId, student, 'monthly', period.month, from, to)
          }
        }
      })()
    },
    async deliver(fetcher = fetch) {
      if (!process.env.ATTENDANCE_MESSAGE_URL) return
      for (const message of db
        .prepare(
          "SELECT * FROM attendance_messages WHERE status IN ('pending', 'failed') ORDER BY attempts, rowid LIMIT 50",
        )
        .all()) {
        try {
          const payload = JSON.parse(message.payload)
          const current = db
            .prepare("SELECT * FROM enquiries WHERE id = ? AND stage = 'admission'")
            .get(message.studentId)
          if (!current) {
            db.prepare("UPDATE attendance_messages SET status = 'cancelled' WHERE id = ?").run(
              message.id,
            )
            continue
          }
          payload.recipient = studentDetails(current).contact
          if (!payload.recipient)
            throw new Error('Student contact is missing. Edit their admission details first.')
          const result = await fetcher(process.env.ATTENDANCE_MESSAGE_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': message.id,
              ...(process.env.ATTENDANCE_MESSAGE_TOKEN
                ? { Authorization: `Bearer ${process.env.ATTENDANCE_MESSAGE_TOKEN}` }
                : {}),
            },
            body: JSON.stringify({
              ...payload,
              id: message.id,
              kind: message.kind,
              studentId: message.studentId,
              yearId: message.yearId,
            }),
            signal: AbortSignal.timeout(15000),
          })
          if (!result.ok) throw new Error(`Message provider returned ${result.status}.`)
          db.prepare(
            "UPDATE attendance_messages SET status = 'sent', error = '', attempts = attempts + 1 WHERE id = ?",
          ).run(message.id)
        } catch (error) {
          db.prepare(
            "UPDATE attendance_messages SET status = 'failed', error = ?, attempts = attempts + 1 WHERE id = ?",
          ).run(error.message, message.id)
        }
      }
    },
  }
}
