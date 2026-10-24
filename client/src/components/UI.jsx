import { useEffect, useRef, useState } from 'react'
import { X, Search, ChevronLeft, ChevronRight } from 'lucide-react'
export function Badge({ children }) {
  return (
    <span
      className={`badge ${['Paid', 'Present', 'Converted', 'Attended', 'Confirmed', 'Approved', 'Pass'].includes(children) ? 'green' : ['Overdue', 'Absent', 'Missed', 'Not Interested', 'Fail'].includes(children) ? 'red' : 'blue'}`}
    >
      {children}
    </span>
  )
}
export function Field({
  label,
  options,
  value,
  onChange,
  type = 'text',
  required = true,
  ...props
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      {options ? (
        <select
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          {...props}
        >
          {options.map((o) => (
            <option
              key={typeof o === 'string' ? o : o.value}
              value={typeof o === 'string' ? o : o.value}
            >
              {typeof o === 'string' ? o : o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          {...props}
        />
      )}
    </label>
  )
}
export function Modal({ title, children, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={ref} onCancel={onClose}>
      <div className="modal-head">
        <h2>{title}</h2>
        <button className="icon-button" aria-label="Close dialog" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Form({ children, onSubmit, error, submit = 'Save changes' }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <div className="form-grid">{children}</div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="form-footer">
        <span>Changes are saved for this demo session.</span>
        <button className="primary">{submit}</button>
      </div>
    </form>
  )
}
export function Table({ columns, rows, empty = 'No records match your selection.' }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((r) => (
              <tr key={r.id || r.studentId}>
                {columns.map((c) => (
                  <td key={c.label}>{c.render ? c.render(r) : r[c.key]}</td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length}>
                <div className="empty">{empty}</div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
export function Records({
  rows,
  columns,
  filters,
  searchText = (r) => JSON.stringify(r),
  placeholder = 'Search students, phone or course…',
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const matched = rows.filter((r) => searchText(r).toLowerCase().includes(search.toLowerCase()))
  const pages = Math.max(1, Math.ceil(matched.length / 6))
  const current = Math.min(page, pages)
  return (
    <section className="panel">
      <div className="toolbar">
        <div className="search">
          <Search size={17} />
          <input
            aria-label="Search records"
            placeholder={placeholder}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
        {filters}
      </div>
      <Table columns={columns} rows={matched.slice((current - 1) * 6, current * 6)} />
      <div className="pagination">
        <span>
          {matched.length} records · Page {current} of {pages}
        </span>
        <div>
          <button
            aria-label="Previous page"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            aria-label="Next page"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}
export function PageHead({ title, description, action, onAction }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && (
        <button className="primary" onClick={onAction}>
          + {action}
        </button>
      )}
    </div>
  )
}
export function Person({ student }) {
  return (
    <div className="person">
      <span className="avatar">
        {student?.name
          .split(' ')
          .map((x) => x[0])
          .slice(0, 2)
          .join('')}
      </span>
      <div>
        <strong>{student?.name || 'Unknown student'}</strong>
        <small>
          {student?.class} · {student?.stream}
        </small>
      </div>
    </div>
  )
}
