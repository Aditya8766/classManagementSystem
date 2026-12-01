import { COURSE_OPTIONS, courseLabel } from '../data/courses'
const fallbackCourses = COURSE_OPTIONS

export default function AdmissionFields({ value, onChange, courseOptions = fallbackCourses }) {
  const change = (key, next) => onChange({ ...value, [key]: next })
  const courses = [...new Set([...(courseOptions || []), courseLabel(value.course)].filter(Boolean))]
  const selectedCourse = courseLabel(value.course)
  const discounted = Boolean(value.discounted)
  const installments = Number(value.installments) || 1
  const schedule = Array.from({ length: installments }, (_, index) => value.installmentPlan?.[index] || { date: '', amount: '' })
  const updateSchedule = (index, key, next) => change('installmentPlan', schedule.map((item, i) => (i === index ? { ...item, [key]: next } : item)))
  return <div className="form-grid admission-fields">
    <fieldset className="course-picker"><legend>Course <b>*</b></legend><div className="checkbox-grid">{courses.map((course) => <label key={course} className="check-option"><input type="checkbox" checked={selectedCourse === course} onChange={() => change('course', selectedCourse === course ? '' : course)} /><span>{course}</span></label>)}</div></fieldset>
    <label className="field">Batch <b>*</b><input required value={value.session || ''} placeholder="e.g. Morning A" onChange={(e) => change('session', e.target.value)} /></label>
    <label className="field">Total fees *<input required type="number" min="0" step="0.01" value={value.totalFees ?? ''} onChange={(e) => change('totalFees', e.target.value)} /></label>
    <label className="check-option discount-toggle"><input type="checkbox" checked={discounted} onChange={(e) => change('discounted', e.target.checked)} /><span>Discounted admission</span></label>
    {discounted && <label className="field">Discount *<input required type="number" min="0" step="0.01" value={value.discount ?? ''} onChange={(e) => change('discount', e.target.value)} /></label>}
    <label className="field">Number of installments *<select required value={value.installments ?? 1} onChange={(e) => change('installments', e.target.value)}><option value="1">1</option><option value="2">2</option></select></label>
    {installments === 1 ? <label className="field">Fee paid *<input required type="number" min="0" step="0.01" value={value.paid ?? ''} onChange={(e) => change('paid', e.target.value)} /></label> : discounted ? <div className="installment-plan"><strong>Installment schedule</strong>{schedule.map((item, index) => <div className="installment" key={index}><span>Installment {index + 1}</span><input required aria-label={`Installment ${index + 1} date`} type="date" value={item.date} onChange={(e) => updateSchedule(index, 'date', e.target.value)} /><input required aria-label={`Installment ${index + 1} amount`} type="number" min="0" step="0.01" value={item.amount} onChange={(e) => updateSchedule(index, 'amount', e.target.value)} /></div>)}</div> : <p className="form-note">Installment dates and amounts are only required for discounted admissions.</p>}
    <div className="payment-box"><strong>Fee payment details</strong><p className="form-note">Admission is confirmed only after payment details are complete.</p><div className="form-grid compact-fields"><label className="field">Payment method *<select required value={value.paymentMethod || ''} onChange={(e) => change('paymentMethod', e.target.value)}><option value="">Select method</option><option>Cash</option><option>Cheque</option><option>UPI</option><option>NEFT</option></select></label><label className="field">Payment date *<input required type="date" value={value.paymentDate || ''} onChange={(e) => change('paymentDate', e.target.value)} /></label>{value.paymentMethod === 'Cheque' && <><label className="field">Cheque number *<input required value={value.chequeNumber || ''} onChange={(e) => change('chequeNumber', e.target.value)} /></label><label className="field">Account name *<input required value={value.chequeName || ''} onChange={(e) => change('chequeName', e.target.value)} /></label><label className="field">Bank branch *<input required value={value.chequeBranch || ''} onChange={(e) => change('chequeBranch', e.target.value)} /></label></>}{value.paymentMethod === 'UPI' && <label className="field">UPI code / transaction ID *<input required value={value.upiCode || ''} onChange={(e) => change('upiCode', e.target.value)} /></label>}{value.paymentMethod === 'NEFT' && <label className="field">NEFT reference *<input required value={value.neftReference || ''} onChange={(e) => change('neftReference', e.target.value)} /></label>}</div></div>
    <p className="notice">Net fees: ₹{(Number(value.totalFees) - (discounted ? Number(value.discount) : 0)).toLocaleString('en-IN')} · Paid: ₹{Number(value.paid || 0).toLocaleString('en-IN')}</p>
  </div>
}

export function LegacyAdmissionFields({ value, onChange }) {
  const change = (key, next) => onChange({ ...value, [key]: next })
  return (
    <div className="form-grid">
      <label className="field">
        Course / Standard
        <select required value={value.course} onChange={(e) => change('course', e.target.value)}>
          <option value="">Select course</option>
          <option value="11">11</option>
          <option value="12">12</option>
        </select>
      </label>
      <label className="field">
        Session
        <select required value={value.session} onChange={(e) => change('session', e.target.value)}>
          <option value="">Select session</option>
          <option>Morning</option>
          <option>Evening</option>
        </select>
      </label>
      {[
        ['totalFees', 'Total fees'],
        ['discount', 'Discount'],
        ['installments', 'Number of installments'],
        ['paid', 'Paid amount'],
      ].map(([key, label]) => (
        <label className="field" key={key}>
          {label}
          <input
            required
            type="number"
            inputMode={key === 'installments' ? 'numeric' : 'decimal'}
            min={key === 'installments' ? 1 : 0}
            max={key === 'installments' ? 120 : 100000000}
            step={key === 'installments' ? 1 : '0.01'}
            value={value[key]}
            onChange={(e) => change(key, e.target.value)}
          />
        </label>
      ))}
      <p className="notice">
        Net fees: ₹{(Number(value.totalFees) - Number(value.discount)).toLocaleString('en-IN')} ·
        Balance: ₹
        {(Number(value.totalFees) - Number(value.discount) - Number(value.paid)).toLocaleString(
          'en-IN',
        )}
      </p>
    </div>
  )
}
