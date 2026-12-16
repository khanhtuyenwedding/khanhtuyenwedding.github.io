import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const DB_FILE = join(mkdtempSync(join(tmpdir(), 'wedding-')), 'db.json')
Object.assign(process.env, { ADMIN_PASSWORD: 'test-pw', PORT: '0', DB_FILE, CORS_ORIGIN: '', TRUST_PROXY: '' })
const { server } = await import('./server.mjs')
if (!server.listening) await once(server, 'listening')
after(() => server.close())

const call = async (method, path, body, password) => {
  const res = await fetch(`http://localhost:${server.address().port}/api${path}`, {
    method,
    body: body && JSON.stringify(body),
    headers: password ? { Authorization: `Bearer ${password}` } : {},
  })
  return [res.status, await res.json().catch(() => null)]
}

test('khách gửi RSVP và lời chúc, dữ liệu được làm sạch và lưu xuống file', async () => {
  const [status, row] = await call('POST', '/rsvps', { name: '  An  ', attending: true, guests: 99, hack: 1 })
  assert.equal(status, 200)
  assert.deepEqual({ name: row.name, guests: row.guests, hack: row.hack }, { name: 'An', guests: 10, hack: undefined })

  const seeded = (await call('GET', '/wishes'))[1].length // database mới có sẵn lời chúc mẫu
  assert.ok(seeded > 0)
  assert.equal((await call('POST', '/wishes', { name: 'An' }))[0], 400) // thiếu lời chúc
  assert.equal((await call('POST', '/wishes', { name: 'An', message: 'Hạnh phúc!' }))[0], 200)
  assert.equal((await call('GET', '/wishes'))[1].length, seeded + 1) // lời chúc công khai, không cần mật khẩu

  const saved = JSON.parse(readFileSync(DB_FILE, 'utf8'))
  assert.equal(saved.rsvps.length, 1)
  assert.equal(saved.wishes[0].message, 'Hạnh phúc!')
})

test('chỉ admin mới xem RSVP, sửa nội dung và xoá', async () => {
  assert.equal((await call('GET', '/rsvps'))[0], 401)
  assert.equal((await call('GET', '/rsvps', null, 'sai'))[0], 401)
  assert.equal((await call('PUT', '/site', { venue: 'X' }))[0], 401)
  assert.equal((await call('GET', '/site'))[1], null)

  const [, rsvps] = await call('GET', '/rsvps', null, 'test-pw')
  assert.equal(rsvps.length, 1)
  assert.equal((await call('PUT', '/site', { venue: 'X' }, 'test-pw'))[0], 200)
  assert.deepEqual((await call('GET', '/site'))[1], { venue: 'X' })

  assert.equal((await call('DELETE', `/rsvps/${rsvps[0].id}`))[0], 401)
  assert.equal((await call('DELETE', `/rsvps/${rsvps[0].id}`, null, 'test-pw'))[0], 200)
  assert.equal((await call('GET', '/rsvps', null, 'test-pw'))[1].length, 0)
})

test('ai cũng tăng được lượt xem nhưng chỉ admin đọc được con số', async () => {
  assert.deepEqual(await call('POST', '/views', {}), [200, { ok: true }]) // link chung
  assert.equal((await call('POST', '/views', { to: ' Anh Tuấn ' }))[0], 200) // link mời riêng
  assert.equal((await call('POST', '/views', { to: 'anh tuấn' }))[0], 200) // cùng một khách, khác hoa thường
  assert.equal((await call('GET', '/views'))[0], 401)

  const [status, stats] = await call('GET', '/views', null, 'test-pw')
  assert.equal(status, 200)
  assert.equal(stats.views, 3)
  assert.equal(stats.opens.length, 1)
  assert.deepEqual({ name: stats.opens[0].name, count: stats.opens[0].count }, { name: 'Anh Tuấn', count: 2 })
  assert.ok(Date.parse(stats.opens[0].last))
  assert.equal(JSON.parse(readFileSync(DB_FILE, 'utf8')).views, 3)
})

test('danh sách khách lưu trên server, máy cầm bản cũ không ghi đè được', async () => {
  assert.equal((await call('GET', '/guests'))[0], 401)
  assert.deepEqual(await call('GET', '/guests', null, 'test-pw'), [200, { rev: 0, guests: [] }])

  const guests = [{ name: ' Anh Tuấn ', invited: true, hack: 1 }, { name: 'anh tuấn' }, { name: 'Chị Mai' }, { name: '' }]
  const saved = { rev: 1, guests: [{ name: 'Anh Tuấn', invited: true }, { name: 'Chị Mai', invited: false }] }
  assert.deepEqual(await call('PUT', '/guests', { rev: 0, guests }, 'test-pw'), [200, saved])
  assert.equal((await call('PUT', '/guests', { rev: 0, guests: [] }, 'test-pw'))[0], 409) // bản cũ
  assert.equal((await call('PUT', '/guests', { rev: 1, guests: 'x' }, 'test-pw'))[0], 400)
  assert.deepEqual(await call('GET', '/guests', null, 'test-pw'), [200, saved])
  assert.deepEqual(JSON.parse(readFileSync(DB_FILE, 'utf8')).guests.list, saved.guests)
})

test('dữ liệu rác bị từ chối chứ không làm sập server', async () => {
  assert.equal((await call('POST', '/wishes', [1, 2]))[0], 400)
  assert.equal((await call('POST', '/rsvps', { name: 'x'.repeat(300_000) }))[0], 413)
  assert.equal((await call('GET', '/khong-co'))[0], 404)
})

test('sai mật khẩu 10 lần thì bị khoá, kể cả khi sau đó nhập đúng', async () => {
  for (let i = 0; i < 10; i++) await call('GET', '/rsvps', null, 'sai')
  assert.equal((await call('GET', '/rsvps', null, 'test-pw'))[0], 429)
})
