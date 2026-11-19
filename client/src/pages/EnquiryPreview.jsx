import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { PageHead } from '../components/UI'
import { request } from '../utils/api'
import './EnquiryPreview.css'
import StudentPipeline from './StudentPipeline'
import { AnswerValue } from '../components/StudentPhoto'

const isPhoto = (header) => /photo|photograph|picture|image/i.test(header)
const isName = (header) => /student\s*name|name.*student|full\s*name/i.test(header)
function shortHeader(header) {
  if (isPhoto(header)) return 'Photo'
  if (/timestamp|submitted/i.test(header)) return 'Submitted'
  if (isName(header)) return 'Student name'
  if (/father/i.test(header)) return 'Father name'
  if (/mother/i.test(header)) return 'Mother name'
  if (/student.*whatsapp|student.*phone/i.test(header)) return 'Student WhatsApp'
  if (/parent.*whatsapp|parent.*phone/i.test(header)) return 'Parent WhatsApp'
  if (/email/i.test(header)) return 'Email'
  if (/postal|address/i.test(header)) return 'Address'
  if (/academic|year/i.test(header)) return 'Academic year'
  if (/course/i.test(header)) return 'Course'
  if (/batch/i.test(header)) return 'Batch'
  if (/college/i.test(header)) return 'College'
  return header.replace(/\s+/g, ' ').trim().slice(0, 28) || 'Answer'
}
function orderedColumns(headers) {
  const indexes = headers.map((header, index) => ({ header, index }))
  return indexes.sort((a, b) => {
    const rank = (header) => (isPhoto(header) ? 0 : isName(header) ? 1 : 2)
    return rank(a.header) - rank(b.header) || a.index - b.index
  })
}

export default function EnquiryPreview() {
  const { companyId, yearId } = useParams()
  const [adding, setAdding] = useState(null),
    [actionError, setActionError] = useState('')
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [version, setVersion] = useState(0),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(''),
    [sort, setSort] = useState(''),
    [direction, setDirection] = useState('asc')
  useEffect(() => {
    let active = true
    const params = new URLSearchParams({
      page,
      pageSize: 20,
      search,
      ...(sort ? { sort, dir: direction } : {}),
    })
    request('/enquiries?' + params)
      .then((result) => {
        if (active) setData(result)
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
  }, [version, page, search, sort, direction])
  async function add(id) {
    if (adding) return
    setAdding(id)
    setActionError('')
    try {
      await request(`/companies/${companyId}/years/${yearId}/enquiries`, 'POST', { id })
      setData((current) =>
        current ? { ...current, addedIds: [...new Set([...current.addedIds, id])] } : current,
      )
    } catch (e) {
      setActionError(e.message)
    } finally {
      setAdding(null)
    }
  }
  return (
    <>
      <PageHead
        title="Enquiry"
        description="Google Form responses in a searchable, sortable table with student names and photos."
      />
      <p className="notice">
        The configured Sheet is shared across workspaces. Added responses stay visible and cannot be
        added again in another workspace.
      </p>
      <StudentPipeline key={data?.addedIds.join(',') || 'saved'} stage="enquiry" />
      <h2 className="import-heading">Import Google Form responses</h2>
      <section className="panel">
        <div className="toolbar">
          <input
            aria-label="Search enquiries"
            placeholder="Search name, email, phone..."
            value={search}
            onChange={(e) => {
              setPage(1)
              setSearch(e.target.value)
            }}
          />
          <span>
            {data ? `${data.total ?? data.rows.length} responses` : 'Google Form responses'}
          </span>
          <button
            disabled={loading || !!adding}
            onClick={() => {
              setLoading(true)
              setError('')
              setActionError('')
              setData(null)
              setVersion((v) => v + 1)
            }}
          >
            Refresh
          </button>
        </div>
        {actionError && (
          <p className="notice error" role="alert">
            {actionError}
          </p>
        )}
        {loading ? (
          <p className="empty" role="status">
            Loading enquiries...
          </p>
        ) : error ? (
          <p className="empty error" role="alert">
            {error}
          </p>
        ) : !data?.rows.length ? (
          <p className="empty">
            No enquiries yet. Submit a test response in your Google Form, then refresh.
          </p>
        ) : (
          <div className="table-wrap enquiry-table-wrap">
            <table className="enquiry-table">
              <thead>
                <tr>
                  {orderedColumns(data.headers).map(({ header, index }) => (
                    <th className={isPhoto(header) ? 'photo-column' : ''} key={header + index} title={header}>
                      <button
                        className="table-sort"
                        onClick={() => {
                          setSort(header)
                          setDirection(sort === header && direction === 'asc' ? 'desc' : 'asc')
                        }}
                      >
                        {shortHeader(header)}{' '}
                        {sort === header ? (direction === 'asc' ? '↑' : '↓') : '↕'}
                      </button>
                    </th>
                  ))}
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => {
                  const id = data.rowIds[i],
                    added = data.addedIds.includes(id)
                  return (
                    <tr className={added ? 'enquiry-added' : ''} key={id}>
                      {orderedColumns(data.headers).map(({ header, index }) => (
                        <td className={isPhoto(header) ? 'photo-column' : ''} key={header + index} title={String(row[index] || '')}>
                          <AnswerValue header={header} value={row[index]} />
                        </td>
                      ))}
                      <td>
                        <button disabled={added || !!adding} onClick={() => add(id)}>
                          {added ? 'Already added' : adding === id ? 'Adding...' : 'Add enquiry'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <div className="table-pagination">
              <button
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </button>
              <span>
                Page {page} of{' '}
                {Math.max(1, Math.ceil((data.total ?? data.rows.length) / (data.pageSize || 20)))}
              </span>
              <button
                disabled={
                  page >= Math.ceil((data.total ?? data.rows.length) / (data.pageSize || 20)) ||
                  loading
                }
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  )
}
