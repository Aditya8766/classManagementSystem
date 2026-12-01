export const COURSE_OPTIONS = [
  'Std - 11 (MH - HSC Board)',
  'Std - 12 (MH - HSC Board)',
  'Std - 12 + CET',
  'STD - 12 + JEE / NEET',
  'Std - 11 + Std - 12 + CET',
  'Std - 11 + Std - 12 + CET + JEE / NEET / IISER / CUET',
  'Only CET',
  'Only JEE / NEET',
  'Only Test Series',
]

export const courseLabel = (value) => ({
  '11': 'Std - 11 (MH - HSC Board)',
  '12': 'Std - 12 (MH - HSC Board)',
}[String(value || '')] || value || '')
