import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Modal, PageHead } from '../components/UI'
import { request } from '../utils/api'
import { matchStudent } from '../utils/attendanceRecognition'
import './Attendance.css'

const localToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ name: file.name, data: reader.result })
    reader.onerror = () => reject(new Error('Unable to read the selected file.'))
    reader.readAsDataURL(file)
  })
}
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
  const [progress, setProgress] = useState('')
  const [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0),
    [dirty, setDirty] = useState(false)
  const [files, setFiles] = useState([]),
    [recognized, setRecognized] = useState([]),
    [preview, setPreview] = useState(null)
  const [confirm, setConfirm] = useState(false),
    [sendMessages, setSendMessages] = useState(false)
  const [month, setMonth] = useState(localToday().slice(0, 7)),
    [reports, setReports] = useState([]),
    [student, setStudent] = useState(null)
  const [history, setHistory] = useState(null),
    [reportLoading, setReportLoading] = useState(false)
  useEffect(() => {
    let active = true
    request(`${base}?date=${date}`)
      .then((result) => {
        if (!active) return
        setData(result)
        setMarks(Object.fromEntries(result.entries.map((entry) => [entry.studentId, entry.status])))
        setDirty(false)
        setRecognized([])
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
    if (!preview) return
    return () => URL.revokeObjectURL(preview.url)
  }, [preview])
  useEffect(() => {
    let active = true
    if (!/^\d{4}-\d{2}$/.test(month)) return
    const end = new Date(`${month}-01T00:00:00Z`)
    end.setUTCMonth(end.getUTCMonth() + 1)
    end.setUTCDate(0)
    request(`${base}/report?from=${month}-01&to=${end.toISOString().slice(0, 10)}`)
      .then((rows) => {
        if (active) setReports(rows)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [base, month, version])
  const students = (data?.students || []).filter((s) => !s.admittedAt || s.admittedAt <= date)
  const unmarked = students.filter((s) => !marks[s.id]).length
  const present = students.filter((s) => marks[s.id] === 'present').length
  async function recognize() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      let result
      if (data?.ocrConfigured) {
        setProgress('Reading names and red marks…')
        result = await request(base + '/recognize', 'POST', {
          files: await Promise.all(files.map(readFile)),
        })
      } else {
        const { recognizeInBrowser } = await import('../utils/browserAttendance')
        result = await recognizeInBrowser(files, setProgress)
      }
      setRecognized(
        result.rows.map((row) => {
          return { ...row, studentId: row.nameNeedsReview ? '' : matchStudent(row.name, students) }
        }),
      )
      setNotice(
        result.rows.length
          ? 'Review the recognized names and marks below, then apply them to the register.'
          : 'No names were found. Try a clearer file or enter attendance manually.',
      )
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
      setProgress('')
    }
  }
  function applyRecognized() {
    const ids = recognized.filter((r) => r.studentId).map((r) => r.studentId)
    if (new Set(ids).size !== ids.length)
      return setError(
        'Multiple recognized names are assigned to the same student. Correct the assignments first.',
      )
    setMarks((current) => {
      const next = { ...current }
      for (const row of recognized)
        if (row.studentId) next[row.studentId] = row.status === 'review' ? '' : row.status
      return next
    })
    setDirty(true)
    setError('')
    setNotice(
      'Recognized marks applied. Review every student before confirming. Unmatched names were not added.',
    )
    setRecognized([])
  }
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
        description="Upload a register, review the marks, and confirm attendance for admitted students. Red cross = absent; other readable names = present."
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
                setFiles([])
                setPreview(null)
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
        <label className="field attendance-upload">
          Upload images or PDFs (up to 5 files, 10 MB total)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            multiple
            disabled={busy || loading}
            onChange={(e) => {
              const selected = Array.from(e.target.files || [])
              if (
                selected.length > 5 ||
                selected.reduce((sum, f) => sum + f.size, 0) > 10 * 1024 * 1024
              ) {
                setError('Choose up to five files totalling 10 MB or less.')
                e.target.value = ''
                setFiles([])
                return
              }
              setFiles(selected)
              setRecognized([])
              setError('')
              setPreview(
                selected[0]
                  ? { url: URL.createObjectURL(selected[0]), type: selected[0].type }
                  : null,
              )
            }}
          />
        </label>
        <div className="card-actions">
          {files.map((file, i) => (
            <button
              key={i}
              disabled={busy}
              onClick={() => setPreview({ url: URL.createObjectURL(file), type: file.type })}
            >
              {file.name}
            </button>
          ))}
          <button
            className="primary"
            disabled={busy || loading || !files.length}
            onClick={recognize}
          >
            {busy ? 'Working…' : 'Extract names and attendance'}
          </button>
        </div>
        {data && !data.ocrConfigured && (
          <p className="form-note">
            Ready to read in your browser — no API key required. First use downloads the English
            text reader. Red crosses, strike-throughs and red marks mean Absent; unmarked names mean
            Present. Review results before saving.
          </p>
        )}
        {preview && (
          <details className="attendance-preview" open>
            <summary>View uploaded register</summary>
            {preview.type === 'application/pdf' ? (
              <iframe title="Uploaded attendance PDF" src={preview.url} />
            ) : (
              <img alt="Uploaded attendance register" src={preview.url} />
            )}
          </details>
        )}
      </section>
      {progress && (
        <p className="notice" role="status" aria-live="polite">
          {progress}
        </p>
      )}
      {!!recognized.length && (
        <section className="panel">
          <h2>Review recognized rows</h2>
          <p>
            <strong>
              {recognized.filter((r) => r.status === 'present').length} Present ·{' '}
              {recognized.filter((r) => r.status === 'absent').length} Absent ·{' '}
              {recognized.filter((r) => r.status === 'review').length} Need review
            </strong>
          </p>
          <p>
            Assign unmatched names to admitted students, or leave them ignored. Resolve uncertain
            marks manually.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Recognized name</th>
                  <th>Student</th>
                  <th>Detection</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {recognized.map((row, i) => (
                  <tr key={i}>
                    <td>
                      {row.name}
                      {row.nameNeedsReview && (
                        <small className="error" style={{ display: 'block' }}>
                          Name unclear — match the student manually
                        </small>
                      )}
                      {row.source && <small style={{ display: 'block' }}>{row.source}</small>}
                    </td>
                    <td>
                      <select
                        aria-label={`Match ${row.name}`}
                        value={row.studentId}
                        onChange={(e) =>
                          setRecognized((rows) =>
                            rows.map((r, j) => (j === i ? { ...r, studentId: e.target.value } : r)),
                          )
                        }
                      >
                        <option value="">Unmatched / ignore</option>
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} — {s.contact || s.id.slice(0, 8)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {row.redMark === undefined
                        ? 'Document recognition'
                        : row.redMark
                          ? 'Red mark detected'
                          : 'No red mark'}
                      {row.confidence !== undefined && (
                        <small style={{ display: 'block' }}>
                          Text confidence: {row.confidence}%
                        </small>
                      )}
                    </td>
                    <td>
                      <select
                        aria-label={`Recognized status for ${row.name}`}
                        value={row.status}
                        onChange={(e) =>
                          setRecognized((rows) =>
                            rows.map((r, j) => (j === i ? { ...r, status: e.target.value } : r)),
                          )
                        }
                      >
                        <option value="review">Needs review</option>
                        <option value="present">Present</option>
                        <option value="absent">Absent (red mark)</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="primary" onClick={applyRecognized}>
            Apply reviewed rows
          </button>
        </section>
      )}
      <section className="panel">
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
        ) : !students.length ? (
          <p className="empty">
            No admitted students eligible on this date. Confirm students in Admissions first.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Contact</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <button
                        className="attendance-name"
                        disabled={busy}
                        onClick={() => openStudent(s)}
                      >
                        {s.name}
                      </button>
                    </td>
                    <td>{s.contact || 'No contact saved'}</td>
                    <td>
                      <select
                        className={`attendance-mark ${marks[s.id] || ''}`}
                        aria-label={`Attendance for ${s.name}`}
                        disabled={busy}
                        value={marks[s.id] || ''}
                        onChange={(e) => {
                          setMarks((current) => ({ ...current, [s.id]: e.target.value }))
                          setDirty(true)
                        }}
                      >
                        <option value="">Needs review</option>
                        <option value="present">Present</option>
                        <option value="absent">Absent</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="form-footer">
          <span>{dirty ? 'Unconfirmed changes' : 'Only confirmed days count in reports.'}</span>
          <button
            className="primary"
            disabled={busy || loading || !students.length || unmarked > 0 || recognized.length > 0}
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
          <h2>Monthly sheet</h2>
          <label className="field">
            Month
            <input
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) setMonth(e.target.value)
              }}
            />
          </label>
          <button onClick={() => window.print()}>Print</button>
          <button
            disabled={!reports.length}
            onClick={() =>
              exportCsv(
                [
                  ['Student', 'Month', 'Total days', 'Present', 'Absent'],
                  ...reports.map((r) => [r.name, month, r.total, r.present, r.absent]),
                ],
                `attendance-${month}.csv`,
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
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Total days</th>
                <th>Present</th>
                <th>Absent</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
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
                  <td>{r.total}</td>
                  <td>{r.present}</td>
                  <td>{r.absent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
