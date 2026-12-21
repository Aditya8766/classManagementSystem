import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { PageHead } from '../components/UI'
import { request } from '../utils/api'

function studentName(record) {
  const index = record.answers.headers.findIndex((header) => /student\s*name|full\s*name|^name$/i.test(header))
  return record.answers.row[index >= 0 ? index : 0] || 'Unnamed student'
}

export default function Results() {
  const { companyId, yearId } = useParams()
  const base = `/companies/${companyId}/years/${yearId}`
  const [exams, setExams] = useState([]), [selected, setSelected] = useState(null)
  const [students, setStudents] = useState([]), [form, setForm] = useState({ name: '', examDate: '', maxMarks: 100 })
  const [error, setError] = useState(''), [notice, setNotice] = useState('')
  const load = () => Promise.all([request(base + '/exams'), request(base + '/records?stage=admission')]).then(([e, s]) => { setExams(e); setStudents(s.map((record) => ({ ...record, answers: { ...record.answers, row: [studentName(record), ...record.answers.row.slice(1)] } }))) }).catch((e) => setError(e.message))
  useEffect(() => { load() }, [base])
  async function create(e) { e.preventDefault(); try { await request(base + '/exams', 'POST', form); setForm({ name: '', examDate: '', maxMarks: 100 }); setNotice('Exam created.'); load() } catch (e) { setError(e.message) } }
  async function saveResults(e) { e.preventDefault(); try { await request(`${base}/exams/${selected.id}/results`, 'POST', { results: students.map((s) => ({ studentId: s.id, marks: s.resultMarks === '' ? null : Number(s.resultMarks), absent: s.resultAbsent })) }); setNotice('Test results saved.'); load() } catch (e) { setError(e.message) } }
  return <><PageHead title="Test Results" description="Create tests, enter marks manually, and generate a global report-ready record." />{error && <p className="notice error">{error}</p>}{notice && <p className="notice">{notice}</p>}<section className="panel padding"><h2>Create test</h2><form className="form-grid" onSubmit={create}><label className="field">Test name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label className="field">Date<input required type="date" value={form.examDate} onChange={(e) => setForm({ ...form, examDate: e.target.value })} /></label><label className="field">Maximum marks<input required type="number" min="1" value={form.maxMarks} onChange={(e) => setForm({ ...form, maxMarks: e.target.value })} /></label><button className="primary">Create test</button></form></section><section className="panel padding"><h2>Tests</h2>{!exams.length ? <p className="empty">No tests created yet.</p> : exams.map((exam) => <div className="toolbar" key={exam.id}><strong>{exam.name}</strong><span>{exam.examDate} · Max {exam.maxMarks}</span><button onClick={() => { setSelected(exam); setStudents(students.map((s) => { const r = exam.results.find((x) => x.studentId === s.id); return { ...s, resultMarks: r?.marks ?? '', resultAbsent: Boolean(r?.absent) } })) }}>Enter results</button></div>)}</section>{selected && <section className="panel padding"><h2>{selected.name}</h2><form onSubmit={saveResults}><div className="table-wrap"><table className="results-table"><thead><tr><th>Student</th><th>Marks</th><th>Absent</th></tr></thead><tbody>{students.map((s) => <tr key={s.id}><td data-label="Student">{s.answers.row[0] || 'Student'}</td><td data-label="Marks"><input type="number" min="0" max={selected.maxMarks} disabled={s.resultAbsent} value={s.resultMarks ?? ''} onChange={(e) => setStudents(students.map((x) => x.id === s.id ? { ...x, resultMarks: e.target.value } : x))} /></td><td data-label="Absent"><input type="checkbox" checked={Boolean(s.resultAbsent)} onChange={(e) => setStudents(students.map((x) => x.id === s.id ? { ...x, resultAbsent: e.target.checked, resultMarks: '' } : x))} /></td></tr>)}</tbody></table></div><div className="form-footer"><button type="button" onClick={() => setSelected(null)}>Close</button><button className="primary">Save results</button></div></form></section>}</>
}
