import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { Modal, PageHead } from './components/UI'
import './App.css'
import './flow.css'
import './mobile.css'

import { request } from './utils/api'
import EnquiryPreview from './pages/EnquiryPreview'
import LocalSettings from './pages/LocalSettings'
import StudentPipeline from './pages/StudentPipeline'
import Attendance from './pages/Attendance'
import Results from './pages/Results'
import Fees from './pages/Fees'
import Cancellations from './pages/Cancellations'
import {
  LayoutDashboard,
  MessageSquare,
  CalendarDays,
  GraduationCap,
  Megaphone,
  ClipboardCheck,
  FileChartColumn,
  Wallet,
  UserRoundMinus,
} from 'lucide-react'

const modules = [
  ['dashboard', 'Dashboard', <LayoutDashboard />],
  ['enquiry', 'Enquiry', <MessageSquare />],
  ['demos', 'Demo Sessions', <CalendarDays />],
  ['admissions', 'Admissions', <GraduationCap />],
  ['attendance', 'Attendance', <ClipboardCheck />],
    ['results', 'Test Results', <FileChartColumn />],
    ['fees', 'Fees Status', <Wallet />],
    ['cancellation', 'Admission Cancellation', <UserRoundMinus />],
  ['promotional', 'Promotional List', <Megaphone />],
]
function Empty({ children }) {
  return <div className="panel empty">{children}</div>
}
function DashboardSummary({ base, company, year }) {
  const [summary, setSummary] = useState(null), [error, setError] = useState('')
  useEffect(() => { request(base + '/dashboard-summary').then(setSummary).catch((e) => setError(e.message)) }, [base])
  return <>
    <PageHead title="Dashboard" description="Live academic-year overview across enquiry, demos, admissions, attendance, tests and fees." />
    {error && <p className="notice error">{error}</p>}
    <div className="stats">
      {[['Enquiries', summary?.enquiries ?? '—'], ['Demo sessions', summary?.demos ?? '—'], ['Admitted students', summary?.students ?? '—'], ['Tests', summary?.exams ?? '—'], ['Fees pending', summary ? `₹${summary.fees.pending}` : '—']].map(([label, value]) => <section className="stat" key={label}><small>{label}</small><h2>{value}</h2><p>{label === 'Fees pending' ? 'Total outstanding balance' : 'Current academic year'}</p></section>)}
    </div>
    <div className="panel context-card"><small>SELECTED COMPANY</small><h2>{company.name}</h2><p>{company.gmail}</p><small>ACADEMIC YEAR</small><h2>{year.start}-{year.start + 1}</h2><p className="notice">All flowchart modules are connected. WhatsApp remains queued/pending until a provider is configured.</p></div>
  </>
}
function Editor({ company, companies, save, close }) {
  const [name, setName] = useState(company?.name || ''),
    [gmail, setGmail] = useState(company?.gmail || ''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const n = name.trim().replace(/\s+/g, ' '),
      g = gmail.trim().toLowerCase(),
      username = g.split('@')[0]
    if (n.length < 2 || n.length > 100)
      return setError('Company name must contain 2–100 characters.')
    if (
      !/^[a-z0-9]+(?:\.?[a-z0-9]+)*@gmail\.com$/.test(g) ||
      username.replaceAll('.', '').length < 6 ||
      username.length > 30
    )
      return setError('Enter a valid @gmail.com address with a 6–30 character username.')
    const others = companies.filter((c) => c.id !== company?.id)
    if (others.some((c) => c.name.toLowerCase() === n.toLowerCase()))
      return setError('This company name already exists.')
    if (others.some((c) => c.gmail.replaceAll('.', '') === g.replaceAll('.', '')))
      return setError('This Gmail address is already assigned to a company.')
    setBusy(true)
    const failure = await save({ id: company?.id, name: n, gmail: g })
    if (failure) {
      setError(failure)
      setBusy(false)
    }
  }
  return (
    <Modal title={company ? 'Edit company' : 'Add company'} onClose={close}>
      <form onSubmit={submit} noValidate>
        <div className="form-grid">
          <label className="field">
            Company name
            <input
              autoFocus
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            Dedicated Gmail address
            <input
              required
              type="email"
              maxLength={254}
              placeholder="company@gmail.com"
              value={gmail}
              onChange={(e) => setGmail(e.target.value)}
            />
          </label>
          <p className="form-note">
            Saved as contact information. No Gmail connection is required.
          </p>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="form-footer">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving...' : 'Save company'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
function Companies({ data, commit }) {
  const [editor, setEditor] = useState(null),
    [deleting, setDeleting] = useState(null),
    [busy, setBusy] = useState(false)
  return (
    <>
      <PageHead
        title="Company management"
        description="Add a company, then select it to manage academic years."
        action="Add company"
        onAction={() => setEditor({})}
      />
      <div className="company-grid">
        {data.companies.map((c) => (
          <section className="panel company-card" key={c.id}>
            <span className="company-mark">{c.name.slice(0, 1).toUpperCase()}</span>
            <h2>{c.name}</h2>
            <p>{c.gmail}</p>
            <small>{data.years.filter((y) => y.companyId === c.id).length} academic years</small>
            <div className="card-actions">
              <Link className="button primary" to={`/companies/${c.id}/years`}>
                Select company
              </Link>
              <button onClick={() => setEditor(c)}>Edit</button>
              <button className="danger-text" onClick={() => setDeleting(c)}>
                Delete
              </button>
            </div>
          </section>
        ))}
      </div>
      {!data.companies.length && (
        <Empty>No companies yet. Add your first company to get started.</Empty>
      )}
      {editor && (
        <Editor
          company={editor.id ? editor : null}
          companies={data.companies}
          close={() => setEditor(null)}
          save={async (c) => {
            const failure = await commit(
              '/companies' + (c.id ? '/' + c.id : ''),
              c.id ? 'PUT' : 'POST',
              { name: c.name, gmail: c.gmail },
            )
            if (!failure) setEditor(null)
            return failure
          }}
        />
      )}
      {deleting && (
        <Modal title="Delete company?" onClose={() => !busy && setDeleting(null)}>
          <div className="modal-content">
            <p>
              Delete <strong>{deleting.name}</strong> and all its academic years? This cannot be
              undone.
            </p>
          </div>
          <div className="form-footer">
            <button disabled={busy} onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                const failure = await commit('/companies/' + deleting.id, 'DELETE')
                setBusy(false)
                if (!failure) setDeleting(null)
              }}
            >
              {busy ? 'Deleting...' : 'Delete company'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
function Years({ company, data, commit }) {
  const [editor, setEditor] = useState(null),
    [start, setStart] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(null)
  const years = data.years
    .filter((y) => y.companyId === company.id)
    .sort((a, b) => b.start - a.start)
  const base = '/companies/' + company.id + '/years'
  function open(year = {}) {
    setEditor(year)
    setStart(year.start ? String(year.start) : '')
    setError('')
  }
  async function save(e) {
    e.preventDefault()
    if (busy) return
    if (!/^\d{4}$/.test(start) || +start < 1900 || +start > 9998)
      return setError('Enter a four-digit start year between 1900 and 9998.')
    setBusy(true)
    const failure = await commit(
      base + (editor.id ? '/' + editor.id : ''),
      editor.id ? 'PUT' : 'POST',
      { start: +start },
    )
    setBusy(false)
    if (failure) setError(failure)
    else setEditor(null)
  }
  return (
    <>
      <Link className="back-link" to="/companies">
        ← Switch company
      </Link>
      <PageHead
        title="Academic years"
        description={company.name + ' · ' + company.gmail}
        action="Create academic year"
        onAction={() => open()}
      />
      <div className="company-grid">
        {years.map((y) => (
          <section className="panel company-card" key={y.id}>
            <small>ACADEMIC YEAR</small>
            <h2>
              {y.start}–{y.start + 1}
            </h2>
            <p>{company.name}</p>
            <div className="card-actions">
              <Link className="button primary" to={base + '/' + y.id + '/dashboard'}>
                Open academic year
              </Link>
              <button onClick={() => open(y)}>Edit</button>
              <button className="danger-text" onClick={() => setDeleting(y)}>
                Delete
              </button>
            </div>
          </section>
        ))}
      </div>
      {!years.length && (
        <Empty>No academic years for this company. Create one to open its dashboard.</Empty>
      )}
      {editor && (
        <Modal
          title={editor.id ? 'Edit academic year' : 'Create academic year'}
          onClose={() => !busy && setEditor(null)}
        >
          <form onSubmit={save} noValidate>
            <div className="form-grid">
              <label className="field">
                Start year
                <input
                  autoFocus
                  required
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="2026"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <p className="form-note">
                Academic year:{' '}
                {/^\d{4}$/.test(start) ? start + '–' + (+start + 1) : 'start year–following year'}
              </p>
            </div>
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
                {busy ? 'Saving...' : 'Save academic year'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {deleting && (
        <Modal title="Delete academic year?" onClose={() => !busy && setDeleting(null)}>
          <div className="modal-content">
            <p>
              Delete {deleting.start}–{deleting.start + 1} for {company.name}? This cannot be
              undone.
            </p>
          </div>
          <div className="form-footer">
            <button disabled={busy} onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                const failure = await commit(base + '/' + deleting.id, 'DELETE')
                setBusy(false)
                if (!failure) setDeleting(null)
              }}
            >
              {busy ? 'Deleting...' : 'Delete academic year'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
function CompanyRoute({ data, commit, dashboard = false, section = 'dashboard' }) {
  const [navOpen, setNavOpen] = useState(false)
  const { companyId, yearId } = useParams()
  const company = data.companies.find((c) => c.id === companyId)
  if (!company) return <Navigate to="/companies" replace />
  if (!dashboard) return <Years key={companyId} company={company} data={data} commit={commit} />
  const year = data.years.find((y) => y.id === yearId && y.companyId === companyId)
  if (!year) return <Navigate to={`/companies/${companyId}/years`} replace />
  const base = '/companies/' + companyId + '/years/' + yearId
  const stage = { demos: 'demo', admissions: 'admission', promotional: 'promotional' }[section]
  return (
    <div className="workspace-layout">
      <div className="workspace-context">
        <div>
          <strong>{company.name}</strong>
          <span>
            Academic year {year.start}-{year.start + 1}
          </span>
        </div>
        <div className="card-actions">
          <Link className="button" to={'/companies/' + companyId + '/years'}>
            Change year
          </Link>
          <Link className="button" to="/companies">
            Switch company
          </Link>
        </div>
      </div>
      <button
        className="mobile-nav-toggle"
        aria-expanded={navOpen}
        aria-controls="workspace-navigation"
        onClick={() => setNavOpen(!navOpen)}
      >
        ☰ {navOpen ? 'Close menu' : 'Menu'} · {modules.find(([path]) => path === section)?.[1]}
      </button>
      <nav
        id="workspace-navigation"
        className={'workspace-tiles ' + (navOpen ? 'nav-open' : '')}
        aria-label="Workspace sections"
      >
        {modules.map(([path, label, icon]) => (
          <Link
            key={path}
            to={base + '/' + path}
            className={'workspace-tile ' + (section === path ? 'active' : '')}
            aria-current={section === path ? 'page' : undefined}
            onClick={() => setNavOpen(false)}
          >
            <span className="tile-icon" aria-hidden="true">
              {icon}
            </span>
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      <section className="workspace-content">
        {section === 'enquiry' ? (
          <EnquiryPreview key={base} />
        ) : section === 'attendance' ? (
          <Attendance key={base} />
        ) : section === 'results' ? (
          <Results key={base} />
        ) : section === 'fees' ? (
          <Fees key={base} />
        ) : section === 'cancellation' ? (
          <Cancellations key={base} />
        ) : stage ? (
          <StudentPipeline key={base + stage} stage={stage} />
        ) : section === 'dashboard' ? (
          <DashboardSummary base={base} company={company} year={year} />
        ) : (
          <>
            <PageHead
              title={modules.find(([path]) => path === section)?.[1] || 'Section'}
              description="This section is planned for a future update."
            />
            <Empty>
              Use the sections above to manage enquiries, demo sessions, admissions and promotional
              contacts.
            </Empty>
          </>
        )}
      </section>
    </div>
  )
}
function Shell() {
  const [data, setData] = useState({ companies: [], years: [] }),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [ready, setReady] = useState(false),
    [success, setSuccess] = useState('')
  async function refresh() {
    const companies = await request('/companies')
    const groups = await Promise.all(companies.map((c) => request('/companies/' + c.id + '/years')))
    setData({ companies, years: groups.flat() })
    setReady(true)
  }
  async function load() {
    setLoading(true)
    setError('')
    try {
      await refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    let active = true
    async function initial() {
      try {
        const companies = await request('/companies')
        const groups = await Promise.all(
          companies.map((c) => request('/companies/' + c.id + '/years')),
        )
        if (active) {
          setData({ companies, years: groups.flat() })
          setReady(true)
        }
      } catch (e) {
        if (active) setError(e.message)
      } finally {
        if (active) setLoading(false)
      }
    }
    initial()
    return () => {
      active = false
    }
  }, [])
  async function commit(path, method, body) {
    setError('')
    setSuccess('')
    try {
      const result = await request(path, method, body)
      const isYear = path.includes('/years')
      setData((current) => {
        if (isYear)
          return {
            ...current,
            years:
              method === 'DELETE'
                ? current.years.filter((y) => y.id !== result.id)
                : method === 'POST'
                  ? [...current.years, result]
                  : current.years.map((y) => (y.id === result.id ? result : y)),
          }
        return {
          companies:
            method === 'DELETE'
              ? current.companies.filter((c) => c.id !== result.id)
              : method === 'POST'
                ? [...current.companies, result]
                : current.companies.map((c) => (c.id === result.id ? result : c)),
          years:
            method === 'DELETE'
              ? current.years.filter((y) => y.companyId !== result.id)
              : current.years,
        }
      })
      setSuccess(method === 'DELETE' ? 'Deleted successfully.' : 'Saved successfully.')
      return ''
    } catch (e) {
      setError(e.message)
      return e.message
    }
  }
  return (
    <div className="flow-app">
      <header className="flow-header">
        <Link className="brand" to="/companies">
          Coaching<small>CLASS MANAGEMENT</small>
        </Link>
        <Link className="button" to="/settings">
          Settings
        </Link>
      </header>
      <main className="flow-main">
        {error && (
          <p className="notice" role="alert">
            {error} <button onClick={load}>Retry</button>
          </p>
        )}
        {success && (
          <p className="notice" role="status">
            {success}
          </p>
        )}
        {loading ? (
          <p role="status">Loading workspace...</p>
        ) : ready ? (
          <Routes>
            <Route path="/" element={<Navigate to="/companies" replace />} />
            <Route path="/companies" element={<Companies data={data} commit={commit} />} />
            <Route
              path="/companies/:companyId/years"
              element={<CompanyRoute data={data} commit={commit} />}
            />
            <Route
              path="/companies/:companyId/years/:yearId/dashboard"
              element={<CompanyRoute data={data} commit={commit} dashboard />}
            />
            {modules
              .filter(([path]) => path !== 'dashboard')
              .map(([path]) => (
                <Route
                  key={path}
                  path={'/companies/:companyId/years/:yearId/' + path}
                  element={<CompanyRoute data={data} commit={commit} dashboard section={path} />}
                />
              ))}
            <Route
              path="/settings"
              element={
                <LocalSettings
                  onDeleted={() => {
                    setData({ companies: [], years: [] })
                    setError('')
                    setSuccess('All local application records have been deleted.')
                  }}
                />
              }
            />
            <Route
              path="*"
              element={
                <>
                  <PageHead title="Page not found" description="Choose a company to continue." />
                  <Link className="button" to="/companies">
                    Go to companies
                  </Link>
                </>
              }
            />
          </Routes>
        ) : (
          <Empty>Start the local backend, then retry loading your workspace.</Empty>
        )}
        <footer>
          Coaching Class<span>Company → Academic year → Dashboard</span>
        </footer>
      </main>
    </div>
  )
}
export default function FlowApp() {
  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  )
}
