import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchEnquiries, enquiryRecords, addEnquiry } from './src/services/enquiries.js'
import { workspaceService } from './src/services/workspace.js'
import { createApp } from './src/app.js'
import { openDatabase } from './src/config/database.js'

test('Sheet preview preserves formatted answers and validates upstream data', async () => {
  const url = 'https://script.google.com/macros/s/test/exec?token=secret'
  const payload = {
    headers: ['Timestamp', 'Student name', 'Phone', 'Other answer'],
    rows: [['21/10/2026', 'Student', '0012345678', '<script>']],
  }
  assert.deepEqual(
    await fetchEnquiries({ url, fetcher: async () => ({ ok: true, json: async () => payload }) }),
    payload,
  )
  const empty = { headers: ['Name'], rows: [] }
  assert.deepEqual(
    await fetchEnquiries({ url, fetcher: async () => ({ ok: true, json: async () => empty }) }),
    empty,
  )
  for (const value of [{ error: 'Unauthorized' }, { headers: ['Name'], rows: [['one', 'two']] }]) {
    await assert.rejects(
      fetchEnquiries({ url, fetcher: async () => ({ ok: true, json: async () => value }) }),
    )
  }
  await assert.rejects(fetchEnquiries({ url: 'https://example.com/exec' }))
  await assert.rejects(
    fetchEnquiries({
      url,
      fetcher: async () => {
        throw new Error('timeout')
      },
    }),
  )
  await assert.rejects(fetchEnquiries({ url, fetcher: async () => ({ ok: false }) }))
})

test('deletion requires confirmation and rolls back all tables on failure', async () => {
  const db = openDatabase(':memory:')
  db.prepare('INSERT INTO companies VALUES (?, ?, ?, ?)').run(
    'c',
    'Test',
    'testing@gmail.com',
    'testing@gmail.com',
  )
  db.prepare('INSERT INTO academic_years VALUES (?, ?, ?)').run('y', 'c', 2026)
  const server = createApp(db).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const url = `http://127.0.0.1:${server.address().port}/api/local-data`
  const remove = (body) =>
    fetch(url, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  try {
    assert.equal((await remove({})).status, 400)
    assert.equal(db.prepare('SELECT count(*) AS n FROM companies').get().n, 1)
    db.exec(
      "CREATE TRIGGER prevent_delete BEFORE DELETE ON companies BEGIN SELECT RAISE(ABORT, 'test rollback'); END",
    )
    assert.equal((await remove({ confirmation: 'DELETE ALL LOCAL DATA' })).status, 500)
    assert.equal(db.prepare('SELECT count(*) AS n FROM academic_years').get().n, 1)
    db.exec('DROP TRIGGER prevent_delete')
    assert.equal((await remove({ confirmation: 'DELETE ALL LOCAL DATA' })).status, 200)
    for (const table of ['companies', 'academic_years', 'enquiries'])
      assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n, 0)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    db.close()
  }
})

test('added enquiries persist, prevent duplicates, survive token rotation and clear with local data', () => {
  const db = openDatabase(':memory:')
  try {
    const service = workspaceService(db)
    const company = service.saveCompany({ name: 'Test company', gmail: 'testing@gmail.com' })
    const year = service.saveYear(company.id, { start: 2026 })
    const otherYear = service.saveYear(company.id, { start: 2027 })
    const url = 'https://script.google.com/macros/s/test/exec?token=old'
    const data = {
      headers: ['Timestamp', 'Name'],
      rows: [
        ['today', 'First'],
        ['tomorrow', 'Second'],
      ],
    }
    const records = enquiryRecords(data, url)
    assert.equal(addEnquiry(db, records[0], year.id).alreadyAdded, false)
    assert.equal(addEnquiry(db, records[0], otherYear.id).alreadyAdded, true)
    assert.equal(db.prepare('SELECT count(*) AS n FROM enquiries').get().n, 1)
    assert.equal(db.prepare('SELECT yearId FROM enquiries').get().yearId, year.id)
    assert.equal(enquiryRecords(data, url.replace('old', 'new'))[0].id, records[0].id)
    assert.equal(
      enquiryRecords({ ...data, rows: [...data.rows].reverse() }, url)[1].id,
      records[0].id,
    )
    const identical = enquiryRecords({ ...data, rows: [data.rows[0], data.rows[0]] }, url)
    assert.notEqual(identical[0].id, identical[1].id)
    assert.equal(db.prepare('SELECT id FROM enquiries WHERE id = ?').get(records[1].id), undefined)
    assert.deepEqual(JSON.parse(db.prepare('SELECT answers FROM enquiries').get().answers), {
      headers: data.headers,
      row: data.rows[0],
    })
    assert.throws(() => addEnquiry(db, undefined, year.id), /no longer available/)
    service.deleteAllLocalData()
    assert.equal(db.prepare('SELECT count(*) AS n FROM enquiries').get().n, 0)
  } finally {
    db.close()
  }
})
