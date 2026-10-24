export function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}
export function companyInput(body) {
  if (!body || typeof body.name !== 'string' || typeof body.gmail !== 'string')
    fail(400, 'Company name and Gmail address are required.')
  const name = body.name.trim().replace(/\s+/g, ' ')
  const gmail = body.gmail.trim().toLowerCase()
  const username = gmail.split('@')[0]
  if (name.length < 2 || name.length > 100) fail(400, 'Company name must contain 2–100 characters.')
  if (
    !/^[a-z0-9]+(?:\.?[a-z0-9]+)*@gmail\.com$/.test(gmail) ||
    username.replaceAll('.', '').length < 6 ||
    username.length > 30
  )
    fail(400, 'Enter a valid @gmail.com address with a 6–30 character username.')
  return { name, gmail, gmail_key: gmail.replaceAll('.', '') }
}
export function yearInput(body) {
  if (!Number.isInteger(body?.start) || body.start < 1900 || body.start > 9998)
    fail(400, 'Start year must be an integer between 1900 and 9998.')
  return body.start
}
