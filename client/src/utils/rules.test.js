import test from 'node:test'
import assert from 'node:assert/strict'
import {
  balance,
  feeStatus,
  offsetDate,
  today,
  validateFees,
  validateMarks,
  validateTrial,
} from './rules.js'
const admission = () => ({
  fee: 60000,
  discount: 5000,
  payments: [],
  installments: [{ amount: 55000, date: offsetDate(1) }],
})
test('fee validation and installment reconciliation', () => {
  assert.equal(validateFees(admission()), '')
  assert.match(validateFees({ ...admission(), discount: 65000 }), /Discount/)
  assert.match(validateFees({ ...admission(), payments: [{ amount: 60000 }] }), /Payments/)
  assert.match(
    validateFees({
      ...admission(),
      installments: Array.from({ length: 5 }, () => ({ amount: 11000, date: today })),
    }),
    /four/,
  )
  assert.match(
    validateFees({ ...admission(), installments: [{ amount: 10, date: today }] }),
    /equal/,
  )
  assert.match(validateFees({ ...admission(), fee: -1 }), /non-negative/)
})
test('seven-day trial boundaries', () => {
  for (const day of [0, 6])
    assert.equal(validateTrial({ trialStart: today, date: offsetDate(day) }), '')
  for (const day of [-1, 7])
    assert.match(validateTrial({ trialStart: today, date: offsetDate(day) }), /seven-day/)
})
test('marks boundaries', () => {
  for (const mark of [0, 100]) assert.equal(validateMarks(mark, 100), '')
  for (const mark of ['', -1, 101, 'invalid']) assert.match(validateMarks(mark, 100), /between/)
})
test('balance and overdue settlement', () => {
  const a = {
    ...admission(),
    installments: [{ amount: 55000, date: offsetDate(-1) }],
    payments: [{ amount: 15000 }],
  }
  assert.equal(balance(a), 40000)
  assert.equal(feeStatus(a), 'Overdue')
  assert.equal(feeStatus({ ...a, payments: [{ amount: 55000 }] }), 'Paid')
})
