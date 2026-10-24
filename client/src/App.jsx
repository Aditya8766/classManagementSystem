import { useState } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Wallet,
  X,
} from 'lucide-react'
import { initialData } from './data/mock'
import { Modal, PageHead } from './components/UI'
import Enquiries from './pages/Enquiries'
import Demos from './pages/Demos'
import Admissions from './pages/Admissions'
import Courses from './pages/Courses'
import Exits from './pages/Exits'
import Dashboard from './pages/Dashboard'
import './App.css'
const navigation = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/enquiries', label: 'Enquiries', icon: MessageSquare },
  { path: '/demos', label: 'Demo Sessions', icon: CalendarDays },
  { path: '/admissions', label: 'Admissions & Fees', icon: Wallet },
  { path: '/courses', label: 'Course Management', icon: BookOpen },
  { path: '/exits', label: 'Exit Management', icon: LogOut },
]
function Shell() {
  const [data, setData] = useState(() => structuredClone(initialData))
  const [toast, setToast] = useState('')
  const [modal, setModal] = useState(null)
  const [mobile, setMobile] = useState(false)
  const location = useLocation()
  const notify = (text) => setToast(text)
  const update = (key, fn) => setData((d) => ({ ...d, [key]: fn(d[key]) }))
  const preview = (title, content) => setModal({ title, content })
  const confirm = (title, text, action) =>
    setModal({
      title,
      content: (
        <>
          <p>{text}</p>
          <div className="form-footer">
            <button onClick={() => setModal(null)}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                action()
                setModal(null)
              }}
            >
              Confirm
            </button>
          </div>
        </>
      ),
    })
  const remove = (key, id) =>
    confirm(
      'Delete this record?',
      'This removes the record from this demo session. This action cannot be undone.',
      () => {
        update(key, (list) => list.filter((r) => r.id !== id))
        if (key === 'exams') update('results', (list) => list.filter((r) => r.examId !== id))
        notify('Record deleted.')
      },
    )
  const props = { data, update, notify, preview, confirm, remove }
  const current = navigation.find((n) => n.path === location.pathname)?.label || 'Page not found'
  return (
    <div className="app">
      <aside className={mobile ? 'sidebar open' : 'sidebar'}>
        <Link className="brand" to="/">
          <span>
            <GraduationCap size={25} />
          </span>
          <div>
            Coaching<small>CLASS MANAGEMENT</small>
          </div>
        </Link>
        <p className="nav-caption">WORKSPACE</p>
        <nav>
          {navigation.map((n) => (
            <NavLink end={n.path === '/'} key={n.path} to={n.path} onClick={() => setMobile(false)}>
              <n.icon size={19} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-box">
            <span className="dot green-dot" />
            <strong>Frontend prototype</strong>
            <p>Explore freely. Data resets when you refresh.</p>
          </div>
          <div className="admin">
            <span className="avatar">SC</span>
            <div>
              <strong>Institute Admin</strong>
              <small>Owner workspace</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header>
          <div className="breadcrumb">
            <button
              className="icon-button mobile-toggle"
              aria-label="Toggle navigation"
              onClick={() => setMobile(!mobile)}
            >
              <Menu size={21} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{current}</strong>
          </div>
          <div className="header-right">
            <span className="prototype">PHASE 01 · DEMO</span>
            <button
              className="icon-button notification"
              aria-label="View notifications"
              onClick={() =>
                preview(
                  'Notifications',
                  <>
                    <p>
                      {data.enquiries.filter((e) => e.status === 'New').length} new enquiries need
                      follow-up.
                    </p>
                  </>,
                )
              }
            >
              <Bell size={19} />
              <i />
            </button>
            <span className="avatar header-avatar">SC</span>
          </div>
        </header>
        <main>
          <Routes>
            <Route path="/" element={<Dashboard {...props} />} />
            <Route path="/enquiries" element={<Enquiries {...props} />} />
            <Route path="/demos" element={<Demos {...props} />} />
            <Route path="/admissions" element={<Admissions {...props} />} />
            <Route path="/courses" element={<Courses {...props} />} />
            <Route path="/exits" element={<Exits {...props} />} />
            <Route
              path="*"
              element={
                <>
                  <PageHead
                    title="Page not found"
                    description="This page doesn’t exist in the demo."
                  />
                  <Link className="button" to="/">
                    Back to dashboard
                  </Link>
                </>
              }
            />
          </Routes>
          <footer>
            Coaching Class{' '}
            <span>Phase 1 prototype · Local session only · No real messages or transactions</span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button aria-label="Dismiss notification" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {modal && (
        <Modal title={modal.title} onClose={() => setModal(null)}>
          <div className="modal-content">{modal.content}</div>
        </Modal>
      )}
    </div>
  )
}
export default function App() {
  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  )
}
