import { useState } from 'react'
import { Modal, PageHead } from '../components/UI'
import { request } from '../utils/api'

export default function LocalSettings({ onDeleted }) {
  const [confirm, setConfirm] = useState(false),
    [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function remove() {
    if (busy || text !== 'DELETE') return
    setBusy(true)
    setError('')
    try {
      await request('/local-data', 'DELETE', { confirmation: 'DELETE ALL LOCAL DATA' })
      onDeleted()
      setConfirm(false)
      setText('')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageHead title="Settings" description="Manage application data on this computer." />
      <section className="panel context-card">
        <h2>Delete All Local Data</h2>
        <p>
          Permanently delete all application records in the local SQLite database, including all
          companies and academic years. This cannot be undone. Your Google Form and Sheet responses
          will remain in Google.
        </p>
        <button className="danger-text" onClick={() => setConfirm(true)}>
          Delete All Local Data
        </button>
      </section>
      {confirm && (
        <Modal
          title="Delete All Local Data?"
          onClose={() => {
            if (!busy) setConfirm(false)
          }}
        >
          <div className="modal-content">
            <p>
              All local application records will be permanently deleted. Type DELETE to confirm.
            </p>
            <label className="field">
              Confirmation
              <input
                autoFocus
                value={text}
                disabled={busy}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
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
            <button className="primary" disabled={busy || text !== 'DELETE'} onClick={remove}>
              {busy ? 'Deleting...' : 'Delete All Local Data'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
