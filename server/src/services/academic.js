import { randomUUID } from 'node:crypto'
import { fail } from '../utils/validation.js'

const date = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
const money = (value) => {
  const result = Number(value)
  if (!Number.isFinite(result) || result < 0 || result > 100000000) fail(400, 'Enter a valid amount.')
  return Math.round(result * 100) / 100
}
export function academicService(db, workspace) {
  const students = (companyId, yearId) => {
    workspace.year(companyId, yearId)
    return db.prepare("SELECT * FROM enquiries WHERE yearId = ? AND stage = 'admission' ORDER BY addedAt, id").all(yearId)
  }
  const name = (row) => {
    const answers = JSON.parse(row.answers)
    const i = answers.headers.findIndex((h) => /student.*name|full.*name|^name$/i.test(h))
    return answers.row[i] || 'Unnamed student'
  }
  const ensureStudent = (companyId, yearId, studentId) => {
    const row = students(companyId, yearId).find((student) => student.id === studentId)
    if (!row) fail(404, 'Admitted student not found.')
    return row
  }
  return {
    dashboard(companyId, yearId) {
      const roster = students(companyId, yearId)
      const fees = db.prepare('SELECT coalesce(sum(totalFees - discount), 0) AS due, coalesce(sum(paid), 0) AS paid FROM enquiries WHERE yearId = ? AND stage = \'admission\'').get(yearId)
      return {
        students: roster.length,
        enquiries: db.prepare("SELECT count(*) AS count FROM enquiries WHERE yearId = ? AND stage = 'enquiry'").get(yearId).count,
        demos: db.prepare("SELECT count(*) AS count FROM enquiries WHERE yearId = ? AND stage = 'demo'").get(yearId).count,
        exams: db.prepare('SELECT count(*) AS count FROM exams WHERE yearId = ?').get(yearId).count,
        fees: { total: fees.due, received: fees.paid, pending: Math.max(0, fees.due - fees.paid) },
      }
    },
    exams(companyId, yearId) {
      workspace.year(companyId, yearId)
      return db.prepare('SELECT * FROM exams WHERE yearId = ? ORDER BY examDate DESC, createdAt DESC').all(yearId).map((exam) => ({ ...exam, results: db.prepare('SELECT studentId, marks, absent FROM exam_results WHERE examId = ?').all(exam.id) }))
    },
    saveExam(companyId, yearId, body, id) {
      workspace.year(companyId, yearId)
      const examName = typeof body?.name === 'string' ? body.name.trim() : ''
      const examDate = body?.examDate
      const maxMarks = money(body?.maxMarks)
      if (examName.length < 1 || examName.length > 100 || !validDate(examDate) || maxMarks <= 0) fail(400, 'Enter exam name, date and maximum marks.')
      const examId = id || randomUUID()
      db.prepare('INSERT INTO exams (id, yearId, name, examDate, maxMarks, createdAt) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, examDate=excluded.examDate, maxMarks=excluded.maxMarks').run(examId, yearId, examName, examDate, maxMarks, new Date().toISOString())
      return db.prepare('SELECT * FROM exams WHERE id = ?').get(examId)
    },
    saveResults(companyId, yearId, examId, body) {
      workspace.year(companyId, yearId)
      const exam = db.prepare('SELECT * FROM exams WHERE id = ? AND yearId = ?').get(examId, yearId)
      if (!exam || !Array.isArray(body?.results)) fail(400, 'Select a valid exam and results.')
      const roster = students(companyId, yearId)
      db.transaction(() => {
        const put = db.prepare('INSERT INTO exam_results (examId, studentId, marks, absent) VALUES (?, ?, ?, ?) ON CONFLICT(examId, studentId) DO UPDATE SET marks=excluded.marks, absent=excluded.absent')
        for (const item of body.results) {
          if (!roster.some((s) => s.id === item.studentId)) fail(400, 'Result contains an invalid student.')
          const absent = Boolean(item.absent)
          const marks = absent ? null : Number(item.marks)
          if (!absent && (!Number.isFinite(marks) || marks < 0 || marks > exam.maxMarks)) fail(400, 'Marks must be between zero and the maximum marks.')
          put.run(examId, item.studentId, absent ? null : marks, absent ? 1 : 0)
        }
      })()
      return { saved: true }
    },
    fees(companyId, yearId) {
      const roster = students(companyId, yearId)
      return roster.map((row) => ({ id: row.id, name: name(row), totalFees: row.totalFees, discount: row.discount, paid: row.paid, pending: Math.max(0, row.totalFees - row.discount - row.paid), payments: db.prepare('SELECT id, amount, paidAt, mode, reference, receiptNo, receiptImage FROM fee_payments WHERE studentId = ? ORDER BY paidAt DESC').all(row.id) }))
    },
    addPayment(companyId, yearId, studentId, body) {
      const row = ensureStudent(companyId, yearId, studentId)
      const amount = money(body?.amount)
      if (!amount || amount > row.totalFees - row.discount - row.paid) fail(400, 'Payment exceeds the pending balance.')
      if (body?.paidAt && !validDate(body.paidAt)) fail(400, 'Choose a valid payment date.')
      const mode = body?.mode === 'Scanner' ? 'Cash' : body?.mode === 'Bank transfer' ? 'NEFT' : body?.mode
      if (!['Cash', 'Cheque', 'UPI', 'NEFT'].includes(mode)) fail(400, 'Choose Cash, Cheque, UPI or NEFT.')
      if (['Cheque', 'UPI', 'NEFT'].includes(mode) && !String(body.reference || '').trim()) fail(400, `Enter the ${mode === 'UPI' ? 'UPI code' : mode === 'NEFT' ? 'NEFT reference' : 'cheque number'}.`)
      const receiptNo = `${String((awaitableYear(db, yearId))).slice(-2)}-${String(new Date().getFullYear() + 1).slice(-2)} / ${String(db.prepare('SELECT count(*) AS count FROM fee_payments WHERE yearId = ?').get(yearId).count + 1).padStart(4, '0')}`
      const id = randomUUID()
      db.transaction(() => {
        db.prepare('INSERT INTO fee_payments (id, yearId, studentId, amount, paidAt, mode, reference, receiptImage, receiptNo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, yearId, studentId, amount, body.paidAt || date(), mode, String(body.reference || '').trim(), typeof body.receiptImage === 'string' ? body.receiptImage.slice(0, 200000) : '', receiptNo)
        db.prepare('UPDATE enquiries SET paid = paid + ? WHERE id = ?').run(amount, studentId)
      })()
      return { id, receiptNo, amount, studentId }
    },
    cancel(companyId, yearId, studentId, body) {
      const row = ensureStudent(companyId, yearId, studentId)
      const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
      const refundAmount = money(body?.refundAmount || 0)
      if (!reason) fail(400, 'Enter a cancellation reason.')
      if (refundAmount > row.paid) fail(400, 'Refund cannot exceed fees received.')
      const id = randomUUID()
      db.transaction(() => {
        db.prepare('INSERT INTO admission_cancellations (id, yearId, studentId, cancelledAt, reason, refundAmount, refundReference, refundReceiptImage) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, yearId, studentId, date(), reason, refundAmount, String(body.refundReference || '').trim(), typeof body.refundReceiptImage === 'string' ? body.refundReceiptImage.slice(0, 200000) : '')
        db.prepare("UPDATE enquiries SET stage = 'promotional' WHERE id = ?").run(studentId)
      })()
      return { id, studentId, refundAmount }
    },
    cancellations(companyId, yearId) {
      workspace.year(companyId, yearId)
      return db.prepare('SELECT c.*, e.answers FROM admission_cancellations c JOIN enquiries e ON e.id = c.studentId WHERE c.yearId = ? ORDER BY c.cancelledAt DESC').all(yearId).map((row) => ({ ...row, name: name(row) }))
    },
  }
}
function awaitableYear(db, yearId) { return db.prepare('SELECT start FROM academic_years WHERE id = ?').get(yearId)?.start || new Date().getFullYear() }
