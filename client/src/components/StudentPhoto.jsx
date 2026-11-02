import { useState } from 'react'

export function AnswerValue({ header, value }) {
  const [failed, setFailed] = useState(false)
  if (!value) return '—'
  if (!/photo|photograph|picture|image/i.test(header)) return value
  let url
  try {
    const source = new URL(value.trim())
    if (source.protocol !== 'https:') return 'Photo unavailable'
    const drive = ['drive.google.com', 'docs.google.com'].includes(source.hostname)
    const id =
      drive && (source.searchParams.get('id') || source.pathname.match(/\/d\/([\w-]+)/)?.[1])
    url = id
      ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w400`
      : source.href
  } catch {
    return 'Photo unavailable'
  }
  return failed ? (
    <span className="photo-fallback">Photo unavailable. Check photo sharing permissions.</span>
  ) : (
    <img
      className="student-photo"
      src={url}
      alt="Student enquiry photo"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}
