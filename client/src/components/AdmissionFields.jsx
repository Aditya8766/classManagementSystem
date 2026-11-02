export default function AdmissionFields({ value, onChange }) {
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
