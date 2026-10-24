import { useState } from 'react'
import EnquiryImport from '../components/EnquiryImport'
import { Badge, Field, Form, Modal, PageHead, Person, Records } from '../components/UI'
import { money, today, uid } from '../utils/rules'
export default function Enquiries({ data, update, notify, preview, remove }) {
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('All statuses')
  const change = (key, value) => setEditing((e) => ({ ...e, [key]: value }))
  function save() {
    if (Number(editing.discount) > Number(editing.fee))
      return setError('Discount cannot exceed the quoted fee.')
    const record = { ...editing, id: editing.id || uid(), studentId: editing.studentId || uid() }
    update('enquiries', (list) =>
      editing.id ? list.map((e) => (e.id === editing.id ? record : e)) : [...list, record],
    )
    update('students', (list) =>
      list.some((s) => s.id === record.studentId)
        ? list.map((s) => (s.id === record.studentId ? { ...s, ...record, id: s.id } : s))
        : [...list, { ...record, id: record.studentId, batch: 'Morning A' }],
    )
    setEditing(null)
    notify('Enquiry saved successfully.')
  }
  return (
    <>
      <PageHead
        title="Enquiries"
        description="Every student journey starts with a conversation."
        action="Add enquiry"
        onAction={() => {
          setError('')
          setEditing({
            name: '',
            phone: '',
            guardian: '',
            guardianPhone: '',
            class: '11th',
            stream: 'PCM',
            exam: 'CET',
            course: '',
            fee: 60000,
            discount: 0,
            preference: 'Installments',
            source: 'Walk-in',
            date: today,
            status: 'New',
          })
        }}
      />
      <EnquiryImport
        data={data}
        update={update}
        notify={notify}
        onImported={() => setStatus('All statuses')}
      />
      <Records
        rows={data.enquiries.filter((e) => status === 'All statuses' || e.status === status)}
        filters={
          <select
            aria-label="Filter enquiry status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {[
              'All statuses',
              'New',
              'Contacted',
              'Demo Scheduled',
              'Converted',
              'Not Interested',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        }
        columns={[
          { label: 'Student', render: (e) => <Person student={e} /> },
          { label: 'Contact', key: 'phone' },
          { label: 'Course interest', key: 'course' },
          { label: 'Enquiry date', key: 'date' },
          { label: 'Status', render: (e) => <Badge>{e.status}</Badge> },
          {
            label: 'Actions',
            render: (e) => (
              <div className="actions">
                <button
                  onClick={() =>
                    preview(
                      'Student details & welcome preview',
                      <>
                        <Person student={e} />
                        <p>
                          Guardian: {e.guardian} · {e.guardianPhone}
                        </p>
                        <p>
                          Preparation: {e.exam} · Source: {e.source}
                        </p>
                        <p>
                          Quoted fee: {money(e.fee)} · Discount: {money(e.discount)}
                        </p>
                        <blockquote>
                          Welcome {e.name}! Thank you for your interest in Coaching Class. We look
                          forward to helping you prepare for {e.exam}.
                        </blockquote>
                        <Badge>Demo Preview Only</Badge>
                      </>,
                    )
                  }
                >
                  View
                </button>
                <button
                  onClick={() => {
                    setError('')
                    setEditing(e)
                  }}
                >
                  Edit
                </button>
                <button className="danger-text" onClick={() => remove('enquiries', e.id)}>
                  Delete
                </button>
              </div>
            ),
          },
        ]}
      />
      {editing && (
        <Modal title={editing.id ? 'Edit enquiry' : 'New enquiry'} onClose={() => setEditing(null)}>
          <Form onSubmit={save} error={error}>
            {[
              ['name', 'Student name'],
              ['phone', 'Student phone'],
              ['guardian', 'Parent / guardian name'],
              ['guardianPhone', 'Guardian phone'],
              ['course', 'Course interest'],
              ['source', 'Enquiry source'],
            ].map(([k, label]) => (
              <Field key={k} label={label} value={editing[k]} onChange={(v) => change(k, v)} />
            ))}
            {Object.entries({
              class: ['11th', '12th'],
              stream: ['PCMB', 'PCM', 'PCB'],
              exam: ['CET', 'JEE', 'Both'],
              preference: ['Full payment', 'Installments'],
              status: ['New', 'Contacted', 'Demo Scheduled', 'Converted', 'Not Interested'],
            }).map(([k, options]) => (
              <Field
                key={k}
                label={k}
                options={options}
                value={editing[k]}
                onChange={(v) => change(k, v)}
              />
            ))}
            <Field
              label="Quoted fee (INR)"
              type="number"
              min="0"
              value={editing.fee}
              onChange={(v) => change('fee', v)}
            />
            <Field
              label="Discount (INR)"
              type="number"
              min="0"
              value={editing.discount}
              onChange={(v) => change('discount', v)}
            />
            <Field
              label="Enquiry date"
              type="date"
              value={editing.date}
              onChange={(v) => change('date', v)}
            />
          </Form>
        </Modal>
      )}
    </>
  )
}
