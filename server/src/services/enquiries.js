import { createHash } from 'node:crypto'
import { fail } from '../utils/validation.js'

export function enquiryRecords(data, url = process.env.ENQUIRY_APPS_SCRIPT_URL) {
  // Exclude the token so rotating credentials does not reset added status.
  const source = new URL(url).origin + new URL(url).pathname
  const occurrences = new Map()
  return data.rows.map((row) => {
    const key = JSON.stringify(row)
    const occurrence = occurrences.get(key) || 0
    occurrences.set(key, occurrence + 1)
    const id = createHash('sha256')
      .update(JSON.stringify([source, row, occurrence]))
      .digest('hex')
    return { id, answers: JSON.stringify({ headers: data.headers, row }) }
  })
}

export function addEnquiry(db, record, yearId) {
  if (!record) fail(404, 'This response is no longer available. Refresh enquiries and try again.')
  const result = db
    .prepare(
      'INSERT INTO enquiries (id, yearId, answers, addedAt) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
    )
    .run(record.id, yearId, record.answers, new Date().toISOString())
  return { id: record.id, alreadyAdded: result.changes === 0 }
}

export async function fetchEnquiries({
  url = process.env.ENQUIRY_APPS_SCRIPT_URL,
  fetcher = fetch,
} = {}) {
  if (!url)
    throw new Error('Enquiry source is not configured. Set ENQUIRY_APPS_SCRIPT_URL in server/.env.')
  const endpoint = new URL(url)
  if (
    endpoint.protocol !== 'https:' ||
    endpoint.hostname !== 'script.google.com' ||
    !/^\/macros\/s\/[^/]+\/exec$/.test(endpoint.pathname)
  )
    throw new Error('Configure a valid Apps Script /exec URL in server/.env.')
  const response = await fetcher(endpoint, {
    signal: AbortSignal.timeout(15000),
    redirect: 'follow',
  })
  if (!response.ok) throw new Error('Source request failed.')
  const data = await response.json()
  if (data?.success === false) throw new Error(data.message || 'Google Apps Script rejected the request.')
  if (!Array.isArray(data.headers) && Array.isArray(data.data)) {
    const headers = [...new Set(data.data.flatMap((item) => Object.keys(item || {})))]
    return {
      headers,
      rows: data.data.map((item) => headers.map((header) => String(item?.[header] ?? ''))),
    }
  }
  if (
    !Array.isArray(data.headers) ||
    !data.headers.length ||
    !data.headers.every((h) => typeof h === 'string') ||
    !Array.isArray(data.rows) ||
    !data.rows.every(
      (row) =>
        Array.isArray(row) &&
        row.length === data.headers.length &&
        row.every((cell) => typeof cell === 'string'),
    )
  )
    throw new Error('Invalid Sheet response.')
  return data
}
