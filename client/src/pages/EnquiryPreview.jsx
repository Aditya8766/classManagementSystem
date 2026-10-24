import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { PageHead } from '../components/UI'
import { request } from '../utils/api'
import './EnquiryPreview.css'
import StudentPipeline from './StudentPipeline'

export default function EnquiryPreview() {
  const { companyId, yearId } = useParams()
  const [adding, setAdding] = useState(null),
    [actionError, setActionError] = useState('')
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [version, setVersion] = useState(0)
  useEffect(() => {
    let active = true
    request('/enquiries')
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
  }, [version])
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
        description="Preview Google Form responses and add new enquiries to this academic year."
      />
      <p className="notice">
        The configured Sheet is shared across workspaces. Added responses stay visible and cannot be
        added again in another workspace.
      </p>
      <StudentPipeline key={data?.addedIds.join(',') || 'saved'} stage="enquiry" />
      <h2 className="import-heading">Import Google Form responses</h2>
      <section className="panel">
        <div className="toolbar">
          <span>{data ? `${data.rows.length} responses` : 'Google Form responses'}</span>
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
          <div className="table-wrap">
            <table>
              <caption className="form-note">
                All submitted answers. Already added responses remain visible.
              </caption>
              <thead>
                <tr>
                  {data.headers.map((h, i) => (
                    <th key={i} scope="col">
                      {h || `Answer ${i + 1}`}
                    </th>
                  ))}
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => {
                  const id = data.rowIds[i],
                    added = data.addedIds.includes(id)
                  return (
                    <tr key={id} className={added ? 'enquiry-added' : undefined}>
                      {row.map((value, j) => (
                        <td key={j}>{value || '—'}</td>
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
          </div>
        )}
      </section>
    </>
  )
}
