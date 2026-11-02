import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Modal, PageHead } from '../components/UI'
import { request } from '../utils/api'
import { Link } from 'react-router-dom'
import AdmissionFields from '../components/AdmissionFields'
import './Attendance.css'
import { attendancePeriod } from '../utils/attendancePeriod'

const localToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
function exportCsv(rows, filename) {
  const cell = (value) =>
    '"' +
    String(value)
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"'
  const blob = new Blob(['\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export default function Attendance() {
  const { companyId, yearId } = useParams()
  const base = `/companies/${companyId}/years/${yearId}/attendance`
  const [date, setDate] = useState(localToday),
    [data, setData] = useState(null),
    [marks, setMarks] = useState({})
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0),
    [dirty, setDirty] = useState(false)
  const [confirm, setConfirm] = useState(false),
    [sendMessages, setSendMessages] = useState(false)
  const [period, setPeriod] = useState('monthly'),
    [week, setWeek] = useState(localToday)
  const [month, setMonth] = useState(localToday().slice(0, 7)),
    [reports, setReports] = useState([]),
    [student, setStudent] = useState(null)
  const [history, setHistory] = useState(null),
    [reportLoading, setReportLoading] = useState(false)
  const range = attendancePeriod(period, period === 'monthly' ? month : week)
  const reportKey = `${range.from}:${range.to}:${version}`
  const [loadedReportKey, setLoadedReportKey] = useState('')
  const [newStudent, setNewStudent] = useState(null)
  async function addStudent(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await request(base.replace('/attendance', '/records'), 'POST', newStudent)
      setNewStudent(null)
      setLoading(true)
      setVersion((v) => v + 1)
      setNotice(
        'Student admitted. Attendance is available from today. Select today to mark this student.',
      )
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    let active = true
    request(`${base}?date=${date}`)
      .then((result) => {
        if (!active) return
        setData(result)
        setMarks(Object.fromEntries(result.entries.map((entry) => [entry.studentId, entry.status])))
        setDirty(false)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [base, date, version])
  useEffect(() => {
    let active = true
    if (!/^\d{4}-\d{2}$/.test(month)) return
    const { from, to } = attendancePeriod(period, period === 'monthly' ? month : week)
    request(`${base}/report?from=${from}&to=${to}`)
      .then((rows) => {
        if (active) {
          setReports(rows)
          setLoadedReportKey(reportKey)
        }
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [base, month, week, period, version, reportKey])
  const [course, setCourse] = useState(''),
    [session, setSession] = useState(''),
    [search, setSearch] = useState('')
  const matches = (s) =>
    (!course || s.course === course) &&
    (!session || s.session === session) &&
    (s.name + ' ' + s.contact).toLowerCase().includes(search.toLowerCase())
  const students = (data?.students || []).filter((s) => !s.admittedAt || s.admittedAt <= date)
  const unmarked = students.filter((s) => !marks[s.id]).length
  const present = students.filter((s) => marks[s.id] === 'present').length
  async function save() {
    setBusy(true)
    setError('')
    try {
      await request(base + '/confirm', 'POST', {
        date,
        revision: data.revision,
        sendMessages,
        entries: students.map((s) => ({ studentId: s.id, status: marks[s.id] })),
      })
      setConfirm(false)
      setLoading(true)
      setVersion((v) => v + 1)
      setNotice(
        sendMessages
          ? 'Attendance confirmed. Welcome and weekly messages queued; check delivery status below.'
          : 'Attendance confirmed.',
      )
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function openStudent(row) {
    setStudent(row)
    setHistory(null)
    setReportLoading(true)
    setError('')
    try {
      setHistory((await request(`${base}/report?studentId=${row.id}`))[0])
    } catch (e) {
      setError(e.message)
    } finally {
      setReportLoading(false)
    }
  }
  async function sendReport() {
    setBusy(true)
    setError('')
    try {
      await request(base + '/messages', 'POST', { studentId: history.id })
      setNotice('Student attendance summary queued. Refresh to check delivery status below.')
      setStudent(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="attendance-page">
      <PageHead
        title="Attendance"
        description="Admitted students appear automatically. Choose a date and mark each student present or absent."
      />
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <section className="panel attendance-controls">
        <div className="toolbar">
          <label className="field">
            Course / Standard
            <select value={course} onChange={(e) => setCourse(e.target.value)}>
              <option value="">All courses</option>
              <option value="11">11</option>
              <option value="12">12</option>
            </select>
          </label>
          <label className="field">
            Session
            <select value={session} onChange={(e) => setSession(e.target.value)}>
              <option value="">All sessions</option>
              <option>Morning</option>
              <option>Evening</option>
            </select>
          </label>
          <label className="field">
            Find student
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or contact"
            />
          </label>
          <Link className="button primary" to={base.replace('/attendance', '/demos')}>
            Confirm demo admission
          </Link>
          <button
            className="primary"
            disabled={busy || dirty}
            onClick={() => {
              setError('')
              setNewStudent({
                name: '',
                contact: '',
                totalFees: '',
                discount: '0',
                installments: '1',
                paid: '0',
                course,
                session,
              })
            }}
          >
            Add student
          </button>
          <label className="field">
            Attendance date
            <input
              type="date"
              max={localToday()}
              value={date}
              disabled={busy || loading}
              onChange={(e) => {
                if (
                  !e.target.value ||
                  (dirty && !window.confirm('Discard your unconfirmed attendance changes?'))
                )
                  return
                setLoading(true)
                setData(null)
                setError('')
                setNotice('')
                setDate(e.target.value)
              }}
            />
          </label>
          <button
            disabled={busy || loading}
            onClick={() => {
              if (dirty && !window.confirm('Discard your unconfirmed attendance changes?')) return
              setLoading(true)
              setVersion((v) => v + 1)
            }}
          >
            Refresh
          </button>
          <span>
            {data?.revision
              ? 'Confirmed register · editing creates a new revision'
              : 'Unconfirmed register'}
          </span>
        </div>
      </section>
      <section className="panel daily-register">
        <p className="form-note">
          Filters change the displayed list. Confirm attendance saves all students across all
          courses and sessions.
        </p>
        <div className="toolbar">
          <h2>Daily register</h2>
          <span>
            {present} present · {students.length - present - unmarked} absent · {unmarked} unmarked
          </span>
          <button
            disabled={busy || loading || !students.length}
            onClick={() => {
              setMarks(Object.fromEntries(students.map((s) => [s.id, 'present'])))
              setDirty(true)
            }}
          >
            Mark all present
          </button>
        </div>
        {loading ? (
          <p role="status">Loading attendance…</p>
        ) : !students.filter(matches).length ? (
          <p className="empty">
            No students match. Change filters or confirm an admission from Demo sessions. Use Edit
            in Admissions to assign existing students a course and session.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="mobile-student-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Contact</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {students.filter(matches).map((s) => (
                  <tr key={s.id}>
                    <td>
                      <button
                        className="attendance-name"
                        disabled={busy}
                        onClick={() => openStudent(s)}
                      >
                        {s.name}
                        <small style={{ display: 'block' }}>
                          Course {s.course || 'Unassigned'} · {s.session || 'Unassigned'}
                        </small>
                      </button>
                    </td>
                    <td>{s.contact || 'No contact saved'}</td>
                    <td>
                      <fieldset className="attendance-radios" disabled={busy}>
                        <legend className="sr-only">Attendance for {s.name}</legend>
                        {['present', 'absent'].map((status) => (
                          <label key={status} className={marks[s.id] === status ? status : ''}>
                            <input
                              type="radio"
                              name={'attendance-' + s.id}
                              checked={marks[s.id] === status}
                              onChange={() => {
                                setMarks((current) => ({ ...current, [s.id]: status }))
                                setDirty(true)
                              }}
                            />
                            {status === 'present' ? 'Present' : 'Absent'}
                          </label>
                        ))}
                      </fieldset>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="form-footer">
          <span>
            {unmarked
              ? `${unmarked} students still need a mark across all filters.`
              : dirty
                ? 'Unconfirmed changes'
                : 'Only confirmed days count in reports.'}
          </span>
          <button
            className="primary"
            disabled={busy || loading || !students.length || unmarked > 0}
            onClick={() => {
              setSendMessages(false)
              setConfirm(true)
            }}
          >
            Confirm attendance
          </button>
        </div>
      </section>
      <section className="panel attendance-report">
        <div className="toolbar">
          <h2>Attendance reports</h2>
          <label className="field">
            Period
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
          <label className="field">
            {period === 'monthly' ? 'Month' : 'Date within week (Monday–Sunday)'}
            <input
              type={period === 'monthly' ? 'month' : 'date'}
              value={period === 'monthly' ? month : week}
              onChange={(e) => {
                if (e.target.value) {
                  if (period === 'monthly') setMonth(e.target.value)
                  else setWeek(e.target.value)
                }
              }}
            />
          </label>
          <button onClick={() => window.print()}>Print</button>
          <button
            disabled={loadedReportKey !== reportKey || !reports.filter(matches).length}
            onClick={() =>
              exportCsv(
                [
                  ['Student', 'From', 'To', 'Total days', 'Present days', 'Absent days'],
                  ...reports
                    .filter(matches)
                    .map((r) => [r.name, range.from, range.to, r.total, r.present, r.absent]),
                ],
                `attendance-${period}-${range.from}.csv`,
              )
            }
          >
            Export CSV
          </button>
        </div>
        <p className="form-note">
          Totals include confirmed days only, from each student's admission date. Monthly summaries
          queue automatically after the month ends while the server is running.
        </p>
        <p>
          {range.from} to {range.to}
        </p>
        {loadedReportKey !== reportKey ? (
          <p role="status">Loading report…</p>
        ) : !reports.filter(matches).length ? (
          <p>No students match this report.</p>
        ) : (
          <div className="table-wrap">
            <table className="mobile-report-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Total days</th>
                  <th>Present</th>
                  <th>Absent</th>
                </tr>
              </thead>
              <tbody>
                {reports.filter(matches).map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button
                        className="attendance-name"
                        disabled={busy}
                        onClick={() => openStudent(r)}
                      >
                        {r.name}
                      </button>
                    </td>
                    <td data-label="Total days">{r.total}</td>
                    <td data-label="Present days">{r.present}</td>
                    <td data-label="Absent days">{r.absent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="panel attendance-delivery">
        <h2>Message delivery</h2>
        {!data?.messagingConfigured && (
          <p className="form-note">
            Message delivery needs a configured provider. Queued messages stay saved until delivery
            is configured.
          </p>
        )}
        <p className="form-note">
          Welcome messages are sent once per admitted student when messaging is selected.
          Confirmation queues this week's recorded-day totals. Refresh to see delivery updates.
        </p>
        {!data?.messages.length ? (
          <p>No messages queued yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Message</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.messages.map((message) => (
                  <tr key={message.id}>
                    <td>
                      {data.students.find((s) => s.id === message.studentId)?.name ||
                        'Former admission'}
                    </td>
                    <td>
                      {message.kind} · {message.period}
                    </td>
                    <td>
                      {message.status}
                      {message.error && <small className="error"> {message.error}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {newStudent && (
        <Modal title="Add admitted student" onClose={() => !busy && setNewStudent(null)}>
          <form onSubmit={addStudent}>
            <div className="form-grid">
              <label className="field">
                Student name
                <input
                  required
                  minLength={2}
                  maxLength={150}
                  value={newStudent.name}
                  onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                />
              </label>
              <label className="field">
                Phone number
                <input
                  required
                  type="tel"
                  maxLength={25}
                  value={newStudent.contact}
                  onChange={(e) => setNewStudent({ ...newStudent, contact: e.target.value })}
                />
              </label>
              <p className="form-note">
                This confirms admission from today and adds the student to Admissions and
                Attendance.
              </p>
            </div>
            <AdmissionFields value={newStudent} onChange={setNewStudent} />
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="form-footer">
              <button type="button" disabled={busy} onClick={() => setNewStudent(null)}>
                Cancel
              </button>
              <button className="primary" disabled={busy}>
                {busy ? 'Saving…' : 'Add and confirm admission'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {confirm && (
        <Modal title="Confirm attendance?" onClose={() => !busy && setConfirm(false)}>
          <div className="modal-content">
            <p>
              {date}: {present} present, {students.length - present} absent.
            </p>
            <label>
              <input
                type="checkbox"
                checked={sendMessages}
                disabled={busy}
                onChange={(e) => setSendMessages(e.target.checked)}
              />{' '}
              Send each student their weekly totals and a welcome message if not sent before
            </label>
            {!data.messagingConfigured && sendMessages && (
              <p>Messages will remain queued until a provider is configured.</p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
          <div className="form-footer">
            <button disabled={busy} onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button className="primary" disabled={busy} onClick={save}>
              {busy ? 'Saving…' : 'Confirm and save'}
            </button>
          </div>
        </Modal>
      )}
      {student && (
        <Modal
          title={`${student.name} — attendance since admission`}
          onClose={() => !busy && setStudent(null)}
        >
          <div className="modal-content attendance-student-report">
            {reportLoading ? (
              <p role="status">Loading history…</p>
            ) : (
              history && (
                <>
                  <p>
                    Admission date: {history.admittedAt || 'Not recorded'} · Total days:{' '}
                    {history.total} · Present: {history.present} · Absent: {history.absent}
                  </p>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Attendance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.history.map((entry) => (
                          <tr key={entry.date}>
                            <td>{entry.date}</td>
                            <td>{entry.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!history.history.length && <p>No confirmed attendance yet.</p>}
                </>
              )
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
          <div className="form-footer">
            <button onClick={() => window.print()}>Print</button>
            <button
              disabled={!history}
              onClick={() =>
                exportCsv(
                  [
                    ['Student', 'Admission date', 'Total days', 'Present', 'Absent'],
                    [
                      history.name,
                      history.admittedAt,
                      history.total,
                      history.present,
                      history.absent,
                    ],
                    [],
                    ['Date', 'Attendance'],
                    ...history.history.map((e) => [e.date, e.status]),
                  ],
                  'student-attendance.csv',
                )
              }
            >
              Export CSV
            </button>
            <button className="primary" disabled={busy || !history?.total} onClick={sendReport}>
              {busy ? 'Queuing…' : 'Send summary message'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
