import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from './src/config/database.js'
import { createApp } from './src/app.js'

test('CRUD, validation, isolation, cascade and restart persistence', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'class-mgmt-'))
  const filename = join(folder, 'test.sqlite')
  let db = openDatabase(filename)
  const server = createApp(db).listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const base = `http://127.0.0.1:${server.address().port}/api`
  async function api(path, method = 'GET', body, expected = 200) {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    const result = await res.json()
    assert.equal(res.status, expected, JSON.stringify(result))
    assert.equal(result.success, expected < 400)
    return result.data
  }
  try {
    await api('/health')
    await api('/companies', 'POST', {}, 400)
    await api('/companies', 'POST', { name: 'Bad', gmail: 'invalid' }, 400)
    const company = await api(
      '/companies',
      'POST',
      { name: '  First   Class ', gmail: ' First.Class@gmail.com ' },
      201,
    )
    assert.equal(company.name, 'First Class')
    await api('/companies', 'POST', { name: 'first class', gmail: 'another@gmail.com' }, 409)
    await api('/companies', 'POST', { name: 'Other', gmail: 'firstclass@gmail.com' }, 409)
    const other = await api(
      '/companies',
      'POST',
      { name: 'Second', gmail: 'second@gmail.com' },
      201,
    )
    const path = `/companies/${company.id}/years`
    const year = await api(path, 'POST', { start: 2026 }, 201)
    await api(path, 'POST', { start: 2026 }, 409)
    await api(path, 'POST', { start: '2026' }, 400)
    await api(path, 'POST', { start: 9999 }, 400)
    await api(`/companies/${other.id}/years`, 'POST', { start: 2026 }, 201)
    await api(`/companies/${other.id}/years/${year.id}`, 'PUT', { start: 2027 }, 404)
    assert.equal((await api(path)).length, 1)
    await api(`${path}/${year.id}`, 'PUT', { start: 2027 })
    await api(`/companies/${company.id}`, 'PUT', { name: 'Renamed', gmail: 'renamed@gmail.com' })
    await new Promise((resolve) => server.close(resolve))
    db.close()
    db = openDatabase(filename)
    assert.equal(
      db.prepare('SELECT name FROM companies WHERE id=?').get(company.id).name,
      'Renamed',
    )
    assert.equal(db.prepare('SELECT start FROM academic_years WHERE id=?').get(year.id).start, 2027)
    const restarted = createApp(db).listen(0, '127.0.0.1')
    await new Promise((resolve) => restarted.once('listening', resolve))
    const root = `http://127.0.0.1:${restarted.address().port}/api`
    try {
      let res = await fetch(`${root}${path}/${year.id}`, { method: 'DELETE' })
      assert.equal(res.status, 200)
      assert.equal(
        db.prepare('SELECT COUNT(*) AS n FROM academic_years WHERE companyId=?').get(company.id).n,
        0,
      )
      res = await fetch(`${root}/companies/${other.id}`, { method: 'DELETE' })
      assert.equal(res.status, 200)
      assert.equal(
        db.prepare('SELECT COUNT(*) AS n FROM academic_years WHERE companyId=?').get(other.id).n,
        0,
      )
      assert.equal(db.pragma('foreign_keys', { simple: true }), 1)
    } finally {
      await new Promise((resolve) => restarted.close(resolve))
    }
  } finally {
    if (server.listening) await new Promise((resolve) => server.close(resolve))
    db.close()
    rmSync(folder, { recursive: true, force: true })
  }
})
