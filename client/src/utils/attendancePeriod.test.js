import test from 'node:test'
import assert from 'node:assert/strict'
import { attendancePeriod } from './attendancePeriod.js'

test('weekly reports include Monday through Sunday across year boundaries', () => {
  assert.deepEqual(attendancePeriod('weekly', '2027-01-03'), {
    from: '2026-12-28',
    to: '2027-01-03',
  })
  assert.deepEqual(attendancePeriod('weekly', '2027-01-04'), {
    from: '2027-01-04',
    to: '2027-01-10',
  })
})
test('monthly reports include the entire calendar month including leap days', () => {
  assert.deepEqual(attendancePeriod('monthly', '2028-02'), { from: '2028-02-01', to: '2028-02-29' })
  assert.deepEqual(attendancePeriod('monthly', '2026-12'), { from: '2026-12-01', to: '2026-12-31' })
})
