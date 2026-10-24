import { useState } from 'react'
import { Badge, Modal, Table } from './UI'
import { sampleFormResponses } from '../data/formResponses'
import { today, uid } from '../utils/rules'

const normalizePhone = (value) => value.replace(/\D/g, '')

export default function EnquiryImport({ data, update, notify, onImported }) {
  const [open, setOpen] = useState(false)
  const duplicate = (response) =>
    data.enquiries.some((e) => normalizePhone(e.phone) === normalizePhone(response.phone))
  const pending = sampleFormResponses.filter((r) => !duplicate(r))

  function importResponses() {
    const records = pending.map((r) => ({
      ...r,
      id: uid(),
      studentId: uid(),
      date: today,
      status: 'New',
      source: 'Google Forms (sample import)',
    }))
    update('enquiries', (list) => [...records, ...list])
    update('students', (list) => [
      ...list,
      ...records.map((r) => ({ ...r, id: r.studentId, batch: 'Morning A' })),
    ])
    onImported()
    setOpen(false)
    notify(
      `${records.length} sample form responses imported. No Google connection or messages sent.`,
    )
  }

  return (
    <>
      <section className="panel padding import-card">
        <div>
          <h2>Enquiries from Google Forms</h2>
          <p>
            Students fill your Google Form. In the connected system, their responses will appear
            here for review.
          </p>
          <small>Phase 1: sample responses only. Google Forms is not connected.</small>
        </div>
        <button onClick={() => setOpen(true)}>Preview sample form responses</button>
      </section>
      {open && (
        <Modal title="Google Forms import demo" onClose={() => setOpen(false)}>
          <div className="modal-content">
            <Badge>Local Prototype Import</Badge>
            <div className="notice" style={{ marginTop: 16 }}>
              These are fictional sample responses, not data fetched from Google. No enquiry form
              needs to be filled by the admin for this demo.
            </div>
            <ol className="import-steps">
              <li>Student submits the enquiry Google Form.</li>
              <li>Responses are collected in its linked Google Sheet.</li>
              <li>A future backend connection imports them for admin review.</li>
              <li>Admin reviews the enquiry and welcome-message preview.</li>
            </ol>
            <Table
              rows={sampleFormResponses}
              columns={[
                { label: 'Student', key: 'name' },
                { label: 'Phone', key: 'phone' },
                { label: 'Class / stream', render: (r) => `${r.class} / ${r.stream}` },
                {
                  label: 'Import review',
                  render: (r) => (
                    <Badge>{duplicate(r) ? 'Already imported' : 'Ready to import'}</Badge>
                  ),
                },
              ]}
            />
            <p className="notice" style={{ marginTop: 16 }}>
              Duplicate phone numbers are skipped. Imported records use source “Google Forms (sample
              import)” and status “New”. Open View on the enquiry to review its welcome message.
              Records reset on refresh.
            </p>
            <div className="actions spaced">
              <button onClick={() => setOpen(false)}>Cancel</button>
              <button className="primary" disabled={!pending.length} onClick={importResponses}>
                Import {pending.length} sample responses
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
