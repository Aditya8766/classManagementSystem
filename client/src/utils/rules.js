export const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date())
export const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
export const uid = () => crypto.randomUUID()
export const offsetDate = (days, start = today) => {
  const d = new Date(`${start}T12:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}
export const paid = (admission) => admission.payments.reduce((sum, p) => sum + Number(p.amount), 0)
export const payable = (admission) => Number(admission.fee) - Number(admission.discount)
export const balance = (admission) => payable(admission) - paid(admission)
export const feeStatus = (a) =>
  balance(a) <= 0
    ? 'Paid'
    : a.installments.some(
          (i) =>
            i.date < today &&
            Number(i.amount) >
              paid(a) -
                a.installments
                  .filter((x) => x.date < i.date)
                  .reduce((s, x) => s + Number(x.amount), 0),
        )
      ? 'Overdue'
      : paid(a) > 0
        ? 'Partially Paid'
        : 'Pending'
export function validateFees(a) {
  if (
    ![a.fee, a.discount, ...a.installments.map((i) => i.amount)].every(
      (v) => Number.isFinite(Number(v)) && Number(v) >= 0,
    )
  )
    return 'Amounts must be valid, non-negative numbers.'
  if (Number(a.discount) > Number(a.fee)) return 'Discount cannot exceed the course fee.'
  if (paid(a) > payable(a)) return 'Payments cannot exceed the final payable amount.'
  if (a.installments.length < 1 || a.installments.length > 4)
    return 'Choose between one and four installments.'
  if (Math.abs(a.installments.reduce((s, i) => s + Number(i.amount), 0) - payable(a)) > 0.01)
    return 'Installment amounts must equal the final payable amount.'
  if (a.installments.some((i) => !i.date)) return 'Every installment needs a due date.'
  return ''
}
export const validateTrial = (d) =>
  d.date < d.trialStart || d.date > offsetDate(6, d.trialStart)
    ? 'Demo must fall within the seven-day trial, including its first day.'
    : ''
export const validateMarks = (marks, max) =>
  marks === '' ||
  !Number.isFinite(Number(marks)) ||
  Number(marks) < 0 ||
  Number(marks) > Number(max)
    ? `Marks must be between 0 and ${max}.`
    : ''
