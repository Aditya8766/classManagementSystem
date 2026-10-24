export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)
  const duplicate = error.code?.startsWith('SQLITE_CONSTRAINT_UNIQUE')
  const status = duplicate ? 409 : error.status || 500
  const message = duplicate
    ? 'This company name, Gmail address, or academic year already exists.'
    : status < 500
      ? error.message
      : 'An unexpected server error occurred.'
  if (status >= 500) console.error(error)
  res.status(status).json({ success: false, error: { message } })
}
