import { Link } from 'react-router-dom'
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  LogOut,
  MessageSquare,
  Users,
  Wallet,
} from 'lucide-react'
import { Badge, PageHead, Person, Table } from '../components/UI'
import { balance, feeStatus, money, today } from '../utils/rules'

export default function Dashboard({ data }) {
  const active = data.admissions.filter(
    (a) =>
      a.confirmed &&
      !data.exits.some((x) => x.studentId === a.studentId && x.status === 'Confirmed Exit'),
  )
  const attendance = data.attendance.filter(
    (a) => a.date === today && active.some((s) => s.studentId === a.studentId),
  )
  const present = attendance.filter((a) => a.status === 'Present').length
  const absent = attendance.filter((a) => a.status === 'Absent').length
  const student = (id) => data.students.find((s) => s.id === id)
  const demos = data.demos
    .filter((d) => d.date >= today && d.status === 'Scheduled')
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
  const dues = data.admissions.filter((a) => balance(a) > 0)
  const stats = [
    {
      label: 'Enrolled students',
      value: active.length,
      icon: Users,
      note: 'Confirmed, active admissions',
    },
    {
      label: 'New enquiries',
      value: data.enquiries.filter((e) => e.status === 'New').length,
      icon: MessageSquare,
      note: 'Ready for a first conversation',
    },
    {
      label: 'Today’s demo sessions',
      value: demos.filter((d) => d.date === today).length,
      icon: CalendarDays,
      note: 'Scheduled for today',
    },
    {
      label: 'Pending fees',
      value: money(data.admissions.reduce((sum, a) => sum + balance(a), 0)),
      icon: Wallet,
      note: 'Total outstanding balance',
    },
  ]
  const links = [
    { path: '/enquiries', label: 'Enquiries', icon: MessageSquare },
    { path: '/demos', label: 'Demo Sessions', icon: CalendarDays },
    { path: '/admissions', label: 'Admissions & Fees', icon: Wallet },
    { path: '/courses', label: 'Course Management', icon: BookOpen },
    { path: '/exits', label: 'Exit Management', icon: LogOut },
  ]
  return (
    <>
      <PageHead
        title="A good day to make progress."
        description="Welcome back, Sir. Here’s what’s happening at your institute today."
      />
      <div className="dashboard-date">
        {new Intl.DateTimeFormat('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Asia/Kolkata',
        }).format(new Date())}
        <Badge>Fictional demo data</Badge>
      </div>
      <div className="stats">
        {stats.map((s) => (
          <section className="stat" key={s.label}>
            <div className="stat-top">
              <small>{s.label}</small>
              <span className="stat-icon">
                <s.icon size={19} />
              </span>
            </div>
            <h2>{s.value}</h2>
            <p>{s.note}</p>
          </section>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="section-heading padding">
            <div>
              <h2>Recent enquiries</h2>
              <p>Your next group of bright minds.</p>
            </div>
            <Link to="/enquiries">
              View all <ChevronRight size={15} />
            </Link>
          </div>
          <Table
            rows={[...data.enquiries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)}
            columns={[
              { label: 'Student', render: (e) => <Person student={e} /> },
              { label: 'Interest', key: 'course' },
              { label: 'Status', render: (e) => <Badge>{e.status}</Badge> },
            ]}
          />
        </section>
        <section className="panel padding">
          <div className="section-heading">
            <h2>Today’s attendance</h2>
            <span className="subtle">Sample data</span>
          </div>
          <div className="attendance-overview">
            <div
              className="attendance-ring"
              style={{ '--percent': `${active.length ? (present / active.length) * 100 : 0}%` }}
            >
              <div>
                <strong>{active.length ? Math.round((present / active.length) * 100) : 0}%</strong>
                <small>present</small>
              </div>
            </div>
            <div className="attendance-legend">
              <p>
                <i className="dot green-dot" />
                Present<strong>{present}</strong>
              </p>
              <p>
                <i className="dot red-dot" />
                Absent<strong>{absent}</strong>
              </p>
              <p>
                <i className="dot" />
                Unreviewed<strong>{active.length - present - absent}</strong>
              </p>
            </div>
          </div>
          <p className="notice">Course Management is an empty component for now.</p>
        </section>
        <section className="panel">
          <div className="section-heading padding">
            <div>
              <h2>Upcoming demo sessions</h2>
              <p>Sample schedule overview.</p>
            </div>
            <Badge>Preview only</Badge>
          </div>
          {demos.slice(0, 4).map((d) => (
            <div className="session-row" key={d.id}>
              <span className="calendar-tile">
                {d.date.slice(8)}
                <small>
                  {new Intl.DateTimeFormat('en', { month: 'short' }).format(
                    new Date(`${d.date}T12:00:00`),
                  )}
                </small>
              </span>
              <div>
                <strong>{student(d.studentId)?.name}</strong>
                <small>
                  {d.subject} · {d.batch}
                </small>
              </div>
              <span>
                {d.time}
                <small>
                  <Badge>{d.date === today ? 'Today' : 'Upcoming'}</Badge>
                </small>
              </span>
            </div>
          ))}
          {!demos.length && <p className="empty">No upcoming demo sessions.</p>}
        </section>
        <section className="panel">
          <div className="section-heading padding">
            <div>
              <h2>Fee follow-ups</h2>
              <p>Sample outstanding balances.</p>
            </div>
            <Badge>Preview only</Badge>
          </div>
          {dues.slice(0, 4).map((a) => (
            <div className="due-row" key={a.id}>
              <Person student={student(a.studentId)} />
              <div>
                <strong>{money(balance(a))}</strong>
                <small>
                  <Badge>{feeStatus(a)}</Badge>
                </small>
              </div>
            </div>
          ))}
          {!dues.length && <p className="empty">No pending fees.</p>}
        </section>
      </div>
      <h2 className="quick-title">Make your next move</h2>
      <div className="quick-actions">
        {links.map((n) => (
          <Link key={n.path} to={n.path}>
            <n.icon size={20} />
            <strong>{n.label}</strong>
            <ChevronRight size={16} />
          </Link>
        ))}
      </div>
    </>
  )
}
