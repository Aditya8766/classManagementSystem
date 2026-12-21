import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Modal, PageHead } from '../components/UI'
import { request } from '../utils/api'
import { AnswerValue } from '../components/StudentPhoto'
import AdmissionFields from '../components/AdmissionFields'
import { COURSE_OPTIONS } from '../data/courses'
import { courseLabel } from '../data/courses'
import { today } from '../utils/rules'

const emptyAdmission = {
  totalFees: '',
  discount: '0',
  installments: '1',
  paid: '0',
  course: '',
  session: '',
  discounted: false,
  installmentPlan: [{ date: '', amount: '' }],
  paymentMethod: '',
  paymentDate: today,
  chequeNumber: '',
  chequeName: '',
  chequeBranch: '',
  upiCode: '',
  neftReference: '',
}

const titles = {
  enquiry: 'Saved enquiries',
  demo: 'Demo sessions',
  admission: 'Admissions',
  promotional: 'Promotional list',
}
export default function StudentPipeline({ stage }) {
  const { companyId, yearId } = useParams(),
    navigate = useNavigate()
  const base = `/companies/${companyId}/years/${yearId}`
  const [records, setRecords] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [version, setVersion] = useState(0)
  const [search, setSearch] = useState(''),
    [editor, setEditor] = useState(null),
    [action, setAction] = useState(null),
    [busy, setBusy] = useState(false)
  const [admission, setAdmission] = useState(emptyAdmission)
  useEffect(() => {
    let active = true
    request(`${base}/records?stage=${stage}`)
      .then((rows) => {
        if (active) {
          setRecords(rows.map((row) => ({ ...row, course: courseLabel(row.course) })))
          setError('')
        }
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
  }, [base, stage, version])
  async function save(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await request(`${base}/records/${editor.id}`, 'PUT', {
        row: editor.answers.row,
        demoAt: editor.demoAt,
        notes: editor.notes,
        ...(stage === 'admission' ? { admission: editor } : {}),
      })
      setEditor(null)
      setVersion((v) => v + 1)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function move() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await request(
        `${base}/records/${action.record.id}${action.stage === 'deleted' ? '' : '/move'}`,
        action.stage === 'deleted' ? 'DELETE' : 'POST',
        action.stage === 'deleted'
          ? undefined
          : { stage: action.stage, ...(action.stage === 'admission' ? admission : {}) },
      )
      const destination = result.stage
      setRecords((rows) => rows.filter((row) => row.id !== action.record.id))
      setAction(null)
      if (destination !== 'deleted')
        navigate(
          `${base}/${destination === 'demo' ? 'demos' : destination === 'admission' ? 'admissions' : 'promotional'}`,
        )
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const visible = records.filter((r) =>
    [...r.answers.row, r.notes, r.demoAt].join(' ').toLowerCase().includes(search.toLowerCase()),
  )
  const courseOptions = [...new Set([...COURSE_OPTIONS, ...records.flatMap((record) => record.answers.headers.reduce((found, header, index) => /course/i.test(header) && record.answers.row[index] ? [...found, record.answers.row[index]] : found, []))])]
  return (
    <>
      <PageHead
        title={titles[stage]}
        description={
          stage === 'demo'
            ? 'Schedule demos, confirm students for admission, or move declined students to the promotional list.'
            : stage === 'enquiry'
              ? 'Edit student details and move enquiries to a demo session.'
              : stage === 'admission'
                ? 'Students who confirmed after their demo session.'
                : 'Students who declined admission and may be contacted for future promotions.'
        }
      />
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <section className="panel">
        <div className="toolbar">
          <input
            aria-label="Search student records"
            placeholder="Search students or notes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span>{visible.length} records</span>
          <button
            disabled={busy || loading}
            onClick={() => {
              setLoading(true)
              setVersion((v) => v + 1)
            }}
          >
            Refresh
          </button>
        </div>
        {loading ? (
          <p className="empty" role="status">
            Loading students...
          </p>
        ) : !visible.length ? (
          <p className="empty">
            No students in this section{search ? ' match your search' : ' yet'}.
          </p>
        ) : stage === 'demo' || stage === 'admission' ? (
          <div className="table-wrap">
            <table className="pipeline-table">
              <thead>
                <tr>
                  <th>Student response</th>
                  <th>{stage === 'demo' ? 'Demo schedule' : 'Course'}</th>
                  <th>{stage === 'demo' ? 'Notes' : 'Batch'}</th>
                  <th>Fees</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((record) => (
                  <tr key={record.id}>
                    <td data-label="Student response">
                      <strong>
                        {record.answers.row[
                          record.answers.headers.findIndex((h) => /name/i.test(h))
                        ] || 'Unnamed student'}
                      </strong>
                      <small>{record.answers.row.join(' · ')}</small>
                    </td>
                    <td data-label={stage === 'demo' ? 'Demo schedule' : 'Course'}>
                      {stage === 'demo'
                        ? record.demoAt
                          ? record.demoAt.replace('T', ' at ')
                          : 'Not scheduled'
                        : record.course || 'Not selected'}
                    </td>
                    <td data-label={stage === 'demo' ? 'Notes' : 'Batch'}>
                      {stage === 'demo' ? record.notes || '—' : record.session || 'Not selected'}
                    </td>
                    <td data-label="Fees">
                      {stage === 'admission'
                        ? `₹${record.totalFees || 0} · Paid ₹${record.paid || 0}`
                        : '—'}
                    </td>
                    <td data-label="Actions">
                      <div className="actions">
                        <button onClick={() => setEditor(structuredClone(record))}>Edit</button>
                        {stage === 'demo' && (
                          <>
                            <button onClick={() => setAction({ record, stage: 'admission' })}>
                              Confirmed → Admission
                            </button>
                            <button onClick={() => setAction({ record, stage: 'preview' })}>
                              Preview
                            </button>
                          </>
                        )}
                        <button
                          className="danger-text"
                          onClick={() => setAction({ record, stage: 'deleted' })}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="student-grid">
            {visible.map((record) => (
              <article className="student-card" key={record.id}>
                <dl>
                  {record.answers.headers.map((header, i) => (
                    <div key={i}>
                      <dt>{header || `Answer ${i + 1}`}</dt>
                      <dd>
                        <AnswerValue header={header} value={record.answers.row[i]} />
                      </dd>
                    </div>
                  ))}
                  {record.demoAt && (
                    <div>
                      <dt>Demo schedule (local time)</dt>
                      <dd>{record.demoAt.replace('T', ' at ')}</dd>
                    </div>
                  )}
                  {record.notes && (
                    <div>
                      <dt>Notes</dt>
                      <dd>{record.notes}</dd>
                    </div>
                  )}
                </dl>
                {stage === 'admission' && (
                  <p className="notice">
                    Course {record.course || 'Unassigned'} · {record.session || 'Unassigned'}
                    <br />
                    Total ₹{record.totalFees} · Discount ₹{record.discount} · {record.installments}{' '}
                    installments
                    <br />
                    Paid ₹{record.paid} · Balance ₹
                    {Math.round((record.totalFees - record.discount - record.paid) * 100) / 100}
                  </p>
                )}
                <div className="card-actions">
                  <button
                    onClick={() => {
                      setError('')
                      setEditor(structuredClone(record))
                    }}
                  >
                    Edit
                  </button>
                  {stage === 'enquiry' && (
                    <button
                      className="primary"
                      onClick={() => setAction({ record, stage: 'demo' })}
                    >
                      Move to demo
                    </button>
                  )}
                  {stage === 'demo' && (
                    <>
                      <button
                        className="primary"
                        onClick={() => {
                          const courseIndex = record.answers.headers.findIndex((header) => /course/i.test(header))
                          setAdmission({ ...emptyAdmission, course: courseIndex >= 0 ? record.answers.row[courseIndex] : '' })
                          setAction({ record, stage: 'admission' })
                        }}
                      >
                        Confirmed → Admission
                      </button>
                    </>
                  )}
                  <button
                    className="danger-text"
                    onClick={() => setAction({ record, stage: 'deleted' })}
                  >
                    {stage === 'promotional' ? 'Delete permanently' : 'Delete'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {editor && (
        <Modal title="Edit student details" onClose={() => !busy && setEditor(null)}>
          <form onSubmit={save}>
            <div className="form-grid">
              {editor.answers.headers.map((header, i) => (
                <label className="field" key={i}>
                  {header || `Answer ${i + 1}`}
                  <input
                    maxLength={10000}
                    value={editor.answers.row[i]}
                    onChange={(e) =>
                      setEditor((current) => ({
                        ...current,
                        answers: {
                          ...current.answers,
                          row: current.answers.row.map((value, j) =>
                            j === i ? e.target.value : value,
                          ),
                        },
                      }))
                    }
                  />
                </label>
              ))}
              <label className="field">
                Demo schedule (local time)
                <input
                  type="datetime-local"
                  value={editor.demoAt}
                  onChange={(e) => setEditor({ ...editor, demoAt: e.target.value })}
                />
              </label>
              <label className="field">
                Notes
                <textarea
                  maxLength={5000}
                  value={editor.notes}
                  onChange={(e) => setEditor({ ...editor, notes: e.target.value })}
                />
              </label>
            </div>
            {stage === 'admission' && <AdmissionFields value={editor} onChange={setEditor} courseOptions={courseOptions} />}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="form-footer">
              <button type="button" disabled={busy} onClick={() => setEditor(null)}>
                Cancel
              </button>
              <button className="primary" disabled={busy}>
                {busy ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {action && (
        <Modal
          title={
            action.stage === 'deleted'
              ? stage === 'promotional'
                ? 'Delete permanently?'
                : 'Delete student record?'
              : action.stage === 'preview'
                ? 'Demo preview'
                : `Move to ${titles[action.stage]}?`
          }
          onClose={() => !busy && setAction(null)}
        >
          <div className="modal-content">
            {action.stage === 'admission' && (
              <AdmissionFields value={admission} onChange={setAdmission} courseOptions={courseOptions} />
            )}
            {action.stage === 'preview' && <><h3>Demo preview</h3><p>{action.record.answers.row.join(' · ')}</p><p>{action.record.demoAt || 'No schedule set'}</p><p>{action.record.notes || 'No notes added'}</p></>}
            <p>
              {action.stage === 'deleted'
                ? stage === 'promotional'
                  ? 'This permanently removes the saved student details and attendance. This cannot be undone. The original Google response remains marked as imported.'
                  : 'This removes the student from this section and moves them to the Promotional List with their saved details.'
                : action.stage === 'preview' ? '' : `The student will leave ${titles[stage].toLowerCase()} and appear in ${titles[action.stage].toLowerCase()} with all saved details.`}
            </p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
          <div className="form-footer">
            <button disabled={busy} onClick={() => setAction(null)}>
              Cancel
            </button>
            {action.stage !== 'preview' && <button className="primary" disabled={busy} onClick={move}>
              {busy ? 'Saving...' : 'Confirm'}
            </button>}
          </div>
        </Modal>
      )}
    </>
  )
}
