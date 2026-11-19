import { useState } from 'react'

export function AnswerValue({ header, value }) {
  const [sourceIndex, setSourceIndex] = useState(0)
  if (!value) return '—'
  if (!/photo|photograph|picture|image/i.test(header)) return value
  if (value.trim().startsWith('data:image/'))
    return <img className="student-photo" src={value.trim()} alt="Student enquiry photo" loading="lazy" />
  let urls
  try {
    const normalizedValue = value.trim().replaceAll('\\', '')
    const source = new URL(normalizedValue)
    if (source.protocol !== 'https:') return 'Photo unavailable'
    const drive = ['drive.google.com', 'docs.google.com'].includes(source.hostname)
    const id =
      drive && (source.searchParams.get('id') || source.pathname.match(/\/d\/([\w-]+)/)?.[1])
    urls = id
      ? [
          `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w600`,
          `https://drive.google.com/uc?export=view&id=${encodeURIComponent(id)}`,
          `https://drive.google.com/uc?id=${encodeURIComponent(id)}&export=download`,
        ]
      : [source.href]
  } catch {
    return 'Photo unavailable'
  }
  return sourceIndex >= urls.length ? (
    <span className="photo-fallback">Photo unavailable. Check photo sharing permissions.</span>
  ) : (
    <img
      className="student-photo"
      src={urls[sourceIndex]}
      alt="Student enquiry photo"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setSourceIndex((current) => current + 1)}
    />
  )
}
