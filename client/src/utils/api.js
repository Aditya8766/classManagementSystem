const API = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? '/api' : 'http://127.0.0.1:3001/api')
).replace(/\/$/, '')

export async function request(path, method = 'GET', body) {
  let response
  try {
    response = await fetch(API + path, {
      method,
      ...(body !== undefined
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
    })
  } catch {
    throw new Error('Cannot reach the local backend. Start the backend and try again.')
  }
  let result
  try {
    result = await response.json()
  } catch {
    throw new Error('The backend returned an invalid response. Check the API URL and retry.')
  }
  if (!response.ok || !result.success)
    throw new Error(result.error?.message || 'The request failed.')
  return result.data
}
