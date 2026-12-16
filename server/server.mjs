// API cho thiệp cưới: không dùng thư viện ngoài, database là một file JSON.
// Chạy: ADMIN_PASSWORD=... node server/server.mjs   (xem .env.example)
import { createServer } from 'node:http'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const PASSWORD = process.env.ADMIN_PASSWORD
const ORIGIN = process.env.CORS_ORIGIN || '*'
const FILE = process.env.DB_FILE || fileURLToPath(new URL('./db.json', import.meta.url))
if (!PASSWORD) throw new Error('Thiếu biến môi trường ADMIN_PASSWORD')

// Lời chúc mẫu để dải lời chúc không trống lúc mới mở thiệp. Chỉ nạp khi tạo database lần đầu;
// xoá trong trang admin là mất hẳn, không tự mọc lại.
const SEED_WISHES = [
  ['Minh Anh', 'Chúc hai bạn trăm năm hạnh phúc, mãi yêu thương nhau như ngày đầu! 💕'],
  ['Hoàng Nam', 'Chúc mừng Khánh và Tuyền! Sớm có tin vui nha 🎉'],
  ['Thu Trang', 'Cô dâu hôm nay xinh nhất! Chúc hai em luôn nắm tay nhau thật chặt 💐'],
  ['Đức Huy', 'Chúc Khánh yên bề gia thất, vợ chồng hòa thuận, làm ăn phát đạt!'],
  ['Ngọc Hân', 'Mãi hạnh phúc nha hai bạn, đám cưới nhất định phải thật vui đó ❤️'],
  ['Bảo Long', 'Happy wedding! Chúc hai bạn một hành trình mới thật nhiều tiếng cười 🥂'],
  ['Cô Lan', 'Cô chúc hai con sống với nhau đến đầu bạc răng long, con cháu đầy đàn.'],
  ['Quỳnh Như', 'Chúc cô dâu chú rể trọn đời bên nhau, yêu nhau mãi nhé! 🌸'],
].map(([name, message]) => ({ id: randomUUID(), name, message, at: new Date().toISOString() }))

const db = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { site: null, rsvps: [], wishes: SEED_WISHES }
// ponytail: ghi lại cả file (đồng bộ) mỗi lần thay đổi — thừa sức cho một đám cưới; đổi sang SQLite nếu dữ liệu lớn.
const save = () => {
  writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 2))
  renameSync(FILE + '.tmp', FILE) // rename là nguyên tử: không bao giờ để lại file ghi dở
}

const fail = (status, error) => Object.assign(new Error(error), { status })
const sha = (s) => createHash('sha256').update(s).digest()
const text = (v, max) => String(v ?? '').trim().slice(0, max)

// Chuẩn hoá dữ liệu khách gửi lên: chỉ giữ đúng các trường cho phép, cắt độ dài.
const parse = {
  wishes: (b) => ({ name: text(b.name, 80), message: text(b.message, 500) }),
  rsvps: (b) => ({
    name: text(b.name, 80),
    attending: b.attending === true,
    guests: Math.min(Math.max(Number.parseInt(b.guests) || 1, 1), 10),
    side: b.side === 'bride' ? 'bride' : 'groom',
    message: text(b.message, 500),
  }),
}
const valid = { wishes: (e) => e.name && e.message, rsvps: (e) => e.name }

// ponytail: đếm theo IP trong RAM, mất khi restart; nếu bị spam thật thì đặt rate limit ở nginx/Caddy.
const hits = new Map()
const ip = (req) =>
  (process.env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress
const hourKey = (req, bucket) => `${bucket}:${ip(req)}:${Math.floor(Date.now() / 3_600_000)}`
const bump = (key) => {
  if (hits.size > 10_000) hits.clear()
  hits.set(key, (hits.get(key) ?? 0) + 1)
  return hits.get(key)
}

function requireAdmin(req) {
  const key = hourKey(req, 'auth')
  if ((hits.get(key) ?? 0) >= 10) throw fail(429, 'Sai mật khẩu quá nhiều lần, thử lại sau 1 giờ')
  if (!timingSafeEqual(sha(req.headers.authorization ?? ''), sha(`Bearer ${PASSWORD}`))) {
    bump(key)
    throw fail(401, 'Sai mật khẩu')
  }
}

async function readBody(req) {
  let raw = ''
  let size = 0
  // Đọc hết rồi mới từ chối: thoát vòng lặp giữa chừng sẽ ngắt socket, khách không nhận được lỗi 413.
  for await (const chunk of req) {
    size += chunk.length
    if (size <= 200_000) raw += chunk
  }
  if (size > 200_000) throw fail(413, 'Dữ liệu quá lớn')
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    throw fail(400, 'JSON không hợp lệ')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail(400, 'Dữ liệu không hợp lệ')
  return body
}

async function handle(req) {
  const [, api, col, id] = new URL(req.url, 'http://x').pathname.split('/')
  if (api !== 'api') throw fail(404, 'Không tìm thấy')
  const { method } = req

  if (col === 'site' && !id) {
    if (method === 'GET') return db.site
    if (method === 'PUT') {
      requireAdmin(req)
      db.site = await readBody(req)
      save()
      return db.site
    }
  }

  if (col === 'views' && !id) {
    if (method === 'GET') {
      requireAdmin(req)
      return { views: db.views ?? 0, opens: db.opens ?? [] }
    }
    if (method === 'POST') {
      // Trần cao vì khách dùng 4G thường chung IP nhà mạng; chỉ để chặn script bơm số.
      if (bump(hourKey(req, 'view')) > 300) throw fail(429, 'Quá nhiều lượt xem từ một địa chỉ')
      const to = text((await readBody(req)).to, 60) // tên trên link mời riêng (?to=...), link chung thì rỗng
      db.views = (db.views ?? 0) + 1 // database cũ chưa có trường này
      if (to) {
        db.opens ??= []
        // Ai cũng gửi được tên bất kỳ → chặn trần để file không phình; admin chỉ hiện tên có trong danh sách khách.
        let open = db.opens.find((o) => o.name.toLowerCase() === to.toLowerCase())
        if (!open && db.opens.length < 2000) db.opens.push((open = { name: to, count: 0 }))
        if (open) Object.assign(open, { count: open.count + 1, last: new Date().toISOString() })
      }
      save()
      return { ok: true } // không trả con số: lượt xem chỉ admin biết
    }
  }

  // Danh sách khách mời + đã mời hay chưa, để cô dâu chú rể dùng chung trên nhiều máy.
  if (col === 'guests' && !id && (method === 'GET' || method === 'PUT')) {
    requireAdmin(req)
    db.guests ??= { rev: 0, list: [] }
    if (method === 'PUT') {
      const body = await readBody(req)
      // Mỗi lần lưu là thay cả danh sách → máy đang cầm bản cũ không được ghi đè lên thay đổi của máy khác.
      if (body.rev !== db.guests.rev) throw fail(409, 'Danh sách khách vừa được sửa ở máy khác. Tải lại trang để lấy bản mới rồi sửa lại.')
      if (!Array.isArray(body.guests) || body.guests.length > 2000) throw fail(400, 'Danh sách khách không hợp lệ')
      const seen = new Set()
      const list = body.guests
        .map((g) => ({ name: text(g?.name, 60), invited: g?.invited === true }))
        .filter((g) => g.name && !seen.has(g.name.toLowerCase()) && seen.add(g.name.toLowerCase()))
      db.guests = { rev: db.guests.rev + 1, list }
      save()
    }
    return { rev: db.guests.rev, guests: db.guests.list }
  }

  if (col === 'wishes' || col === 'rsvps') {
    if (method === 'GET' && !id) {
      if (col === 'rsvps') requireAdmin(req) // danh sách khách mời là riêng tư, lời chúc thì công khai
      return db[col]
    }
    if (method === 'POST' && !id) {
      if (bump(hourKey(req, 'post')) > 20) throw fail(429, 'Bạn gửi hơi nhanh, vui lòng thử lại sau')
      const entry = parse[col](await readBody(req))
      if (!valid[col](entry)) throw fail(400, 'Vui lòng điền đủ thông tin')
      if (db[col].length >= 5000) throw fail(507, 'Danh sách đã đầy')
      const row = { id: randomUUID(), ...entry, at: new Date().toISOString() }
      db[col].unshift(row) // mới nhất lên đầu
      save()
      return row
    }
    if (method === 'DELETE' && id) {
      requireAdmin(req)
      db[col] = db[col].filter((row) => row.id !== id)
      save()
      return { ok: true }
    }
  }

  throw fail(404, 'Không tìm thấy')
}

export const server = createServer(async (req, res) => {
  const headers = {
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400',
    'Content-Type': 'application/json; charset=utf-8',
  }
  let status = 200
  let data = null
  if (req.method === 'OPTIONS') status = 204
  else {
    try {
      data = await handle(req)
    } catch (err) {
      status = err.status ?? 500
      data = { error: err.status ? err.message : 'Lỗi máy chủ' }
      if (!err.status) console.error(err)
    }
  }
  res.writeHead(status, headers).end(status === 204 ? undefined : JSON.stringify(data))
})

server.listen(process.env.PORT ?? 8787, () => console.log(`API chạy ở cổng ${server.address().port}`))
