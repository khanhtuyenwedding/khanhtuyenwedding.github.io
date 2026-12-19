import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { api, brideHost, defaultContent, loadContent, useForm, type Content, type Rsvp, type Wish } from './lib'

const LABELS: Record<string, string> = {
  coverTitle: 'Dòng chữ trên bìa',
  groom: 'Chú rể',
  bride: 'Cô dâu',
  name: 'Tên',
  father: 'Tên bố',
  mother: 'Tên mẹ',
  address: 'Địa chỉ',
  ceremonyPlace: 'Nơi làm lễ',
  ceremonyAt: 'Ngày giờ làm lễ',
  ceremonyLunar: 'Ngày âm lịch (lễ)',
  partyAt: 'Ngày giờ tiệc cưới',
  partyLunar: 'Ngày âm lịch (tiệc)',
  venue: 'Tên nơi tổ chức tiệc',
  dressCode: 'Dress code (màu)',
  gifts: 'Tài khoản mừng cưới',
  label: 'Tiêu đề',
  bank: 'Ngân hàng',
  account: 'Số tài khoản',
  holder: 'Chủ tài khoản',
  qr: 'Ảnh mã QR (vd: images/qr.png)',
  coverPhoto: 'Ảnh trong phong bì',
  photos: 'Ảnh cưới (chạy slideshow 5 giây/ảnh và hiện trong album)',
  thanksPhoto: 'Ảnh phần Thank you',
  thanks: 'Lời cảm ơn',
  music: 'Nhạc nền (vd: music.mp3, để trống nếu không dùng)',
}

const inputCls = 'mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-base outline-none focus:border-wine'
const btnCls = 'rounded-lg bg-wine px-4 py-2 text-sm font-semibold text-white disabled:opacity-60'

type FieldProps = { k: string; value: unknown; onChange: (value: unknown) => void }

/** Form sinh tự động theo hình dạng dữ liệu: chuỗi → ô nhập, object → nhóm, mảng → danh sách thêm/xoá. */
function Field({ k, value, onChange }: FieldProps) {
  const label = LABELS[k]
  if (Array.isArray(value)) {
    const sample = (defaultContent as unknown as Record<string, unknown[]>)[k]?.[0]
    const empty =
      typeof sample === 'object' && sample
        ? Object.fromEntries(Object.keys(sample).map((key) => [key, '']))
        : k === 'dressCode' ? '#000000' : ''
    return (
      <fieldset className="rounded-xl border border-neutral-300 p-3">
        <legend className="px-1 text-sm font-semibold">{label}</legend>
        <div className={k === 'dressCode' ? 'flex flex-wrap gap-3' : 'space-y-2'}>
          {value.map((item, i) => (
            <div key={i} className="flex items-start gap-2">
              <div className="flex-1">
                <Field k={`${k}.item`} value={item} onChange={(v) => onChange(value.with(i, v))} />
              </div>
              <button type="button" aria-label="Xoá" onClick={() => onChange(value.toSpliced(i, 1))} className="mt-3 text-red-700">
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => onChange([...value, empty])} className="mt-3 text-sm font-semibold text-wine">
          + Thêm
        </button>
      </fieldset>
    )
  }
  if (typeof value === 'object' && value) {
    return (
      <fieldset className="grid gap-3 rounded-xl border border-neutral-300 p-3 sm:grid-cols-2">
        {label && <legend className="px-1 text-sm font-semibold">{label}</legend>}
        {Object.entries(value).map(([key, v]) => (
          <Field key={key} k={key} value={v} onChange={(next) => onChange({ ...value, [key]: next })} />
        ))}
      </fieldset>
    )
  }
  const text = String(value ?? '')
  return (
    <label className="block text-sm">
      {label}
      {k === 'thanks' ? (
        <textarea rows={4} value={text} onChange={(e) => onChange(e.target.value)} className={inputCls} />
      ) : (
        <input
          type={k.endsWith('At') ? 'datetime-local' : k === 'dressCode.item' ? 'color' : 'text'}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          className={k === 'dressCode.item' ? 'mt-1 block h-10 w-16' : inputCls}
        />
      )}
    </label>
  )
}

type Open = { name: string; count: number; last: string }

type GuestList = { rev: number; guests: { name: string; invited: boolean }[] }
const guestNames = (text: string) => [...new Set(text.split('\n').map((line) => line.trim()).filter(Boolean))]

/**
 * Dán danh sách tên → mỗi khách một link ?to=Tên; mở link là thiệp hiện tên và điền sẵn form xác nhận.
 * Danh sách và trạng thái "đã mời" lưu trên server để dùng chung nhiều máy.
 */
function InviteLinks({ rsvps, opens, password }: { rsvps: Rsvp[]; opens: Open[]; password: string }) {
  const [names, setNames] = useState('')
  const [invited, setInvited] = useState<string[]>([]) // tên viết thường
  const [status, setStatus] = useState('Đang tải danh sách…')
  const [loaded, setLoaded] = useState(false)
  const [copied, setCopied] = useState('')
  const rev = useRef(0) // phiên bản danh sách đang cầm; server từ chối nếu máy khác đã lưu bản mới hơn
  const queue = useRef(Promise.resolve()) // lưu lần lượt, lần sau dùng rev của lần trước
  const dirty = useRef(false)

  const persist = (text: string, inv: string[]) => {
    dirty.current = false
    const guests = guestNames(text).map((name) => ({ name, invited: inv.includes(name.toLowerCase()) }))
    setStatus('Đang lưu…')
    queue.current = queue.current.then(() =>
      api<GuestList>('/guests', { method: 'PUT', password, body: JSON.stringify({ guests, rev: rev.current }) }).then(
        (res) => {
          rev.current = res.rev
          setStatus('Đã lưu')
        },
        (err) => setStatus(err.message),
      ),
    )
  }
  useEffect(() => {
    api<GuestList>('/guests', { password }).then(
      (res) => {
        rev.current = res.rev
        // Server chưa có gì → lấy danh sách từng lưu trong trình duyệt này (bản cũ) đưa lên một lần
        const local = res.guests.length ? '' : (localStorage.getItem('guests') ?? '').trim()
        const text = local || res.guests.map((g) => g.name).join('\n')
        const inv = local
          ? (JSON.parse(localStorage.getItem('invited') ?? '[]') as string[])
          : res.guests.filter((g) => g.invited).map((g) => g.name.toLowerCase())
        setNames(text)
        setInvited(inv)
        setLoaded(true)
        setStatus('')
        if (local) persist(text, inv)
      },
      (err) => setStatus(err.message),
    )
  }, [])
  const toggleInvited = (key: string) => {
    const next = invited.includes(key) ? invited.filter((k) => k !== key) : [...invited, key]
    setInvited(next)
    persist(names, next)
  }
  const base = location.origin + location.pathname
  // ponytail: chọn bản thiệp cho cả danh sách đang hiện, không lưu nhà trai/nhà gái theo từng khách; cần thì thêm cột "bên" vào danh sách khách trên server
  const [brideSide, setBrideSide] = useState(brideHost)
  const rows = guestNames(names).map((name) => ({
    name,
    invited: invited.includes(name.toLowerCase()),
    url: `${base}?to=${encodeURIComponent(name)}${brideSide === brideHost ? '' : brideSide ? '&nha=gai' : '&nha=trai'}`,
    // Khớp theo tên (form được điền sẵn từ link); khách tự sửa tên thì sẽ hiện là chưa phản hồi
    reply: rsvps.find((r) => r.name.toLowerCase() === name.toLowerCase()),
    open: opens.find((o) => o.name.toLowerCase() === name.toLowerCase()),
  }))
  const opened = rows.filter((r) => r.open).length
  const copy = (key: string, text: string) => navigator.clipboard.writeText(text).then(() => setCopied(key))
  return (
    <div className="space-y-4 text-sm">
      <label className="block">
        Danh sách khách, mỗi dòng một tên (ví dụ: <i>Anh Tuấn</i>, <i>Gia đình cô Lan</i>)
        <textarea
          rows={6}
          value={names}
          disabled={!loaded}
          onChange={(e) => {
            dirty.current = true
            setStatus('Chưa lưu — bấm ra ngoài ô để lưu')
            setNames(e.target.value)
          }}
          onBlur={() => dirty.current && persist(names, invited)}
          className={inputCls}
          placeholder={'Anh Tuấn\nChị Mai\nGia đình cô Lan'}
        />
      </label>
      <p role="status" className="text-neutral-500">
        {status}
      </p>
      {rows.length > 0 && (
        <>
          <label className="block">
            Tạo link theo bản thiệp{' '}
            <select value={brideSide ? 'gai' : 'trai'} onChange={(e) => setBrideSide(e.target.value === 'gai')} className="ml-1 rounded border px-2 py-1">
              <option value="trai">Nhà trai (đỏ rượu, tên chú rể trước)</option>
              <option value="gai">Nhà gái (hồng, tên cô dâu trước, lễ vu quy)</option>
            </select>
          </label>
          <button className={btnCls} onClick={() => copy('all', rows.map((r) => `${r.name}: ${r.url}`).join('\n'))}>
            {copied === 'all' ? 'Đã sao chép' : `Sao chép cả ${rows.length} link`}
          </button>
          <span className="ml-3">
            <b>{rows.filter((r) => r.invited).length}</b>/{rows.length} đã mời · <b>{opened}</b>/{rows.length} đã mở thiệp
          </span>
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <b className="w-40">{r.name}</b>
                <button
                  aria-pressed={r.invited}
                  onClick={() => toggleInvited(r.name.toLowerCase())}
                  className={`w-36 rounded-full border px-2 py-1 font-semibold ${r.invited ? 'border-green-700 bg-green-700 text-white' : 'border-neutral-300 text-neutral-600'}`}
                >
                  {r.invited ? '✓ Đã mời' : 'Đánh dấu đã mời'}
                </button>
                <span className={`w-28 ${r.reply ? 'text-green-700' : 'text-neutral-400'}`}>
                  {r.reply ? (r.reply.attending ? `Tham dự (${r.reply.guests})` : 'Không tham dự') : 'Chưa phản hồi'}
                </span>
                <span className={`w-52 ${r.open ? 'text-green-700' : 'text-neutral-400'}`}>
                  {r.open ? `Đã xem ${r.open.count} lần · ${when(r.open.last)}` : 'Chưa xem'}
                </span>
                <a href={r.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-neutral-500 underline">
                  {r.url}
                </a>
                <button className="font-semibold text-wine" onClick={() => copy(r.name, r.url)}>
                  {copied === r.name ? 'Đã sao chép' : 'Sao chép link'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

/** Tải danh sách khách đã phản hồi thành file Excel. Thư viện chỉ được tải về khi bấm nút. */
async function downloadRsvps(rsvps: Rsvp[]) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  const header = ['Tên', 'Tham dự', 'Số người', 'Khách của', 'Lời nhắn', 'Lúc gửi'].map((value) => ({ value, fontWeight: 'bold' as const }))
  const rows = rsvps.map((r) =>
    [r.name, r.attending ? 'Có' : 'Không', r.attending ? r.guests : 0, r.side === 'bride' ? 'Nhà gái' : 'Nhà trai', r.message, when(r.at)].map((value) => ({ value })),
  )
  const columns = [28, 10, 10, 12, 50, 18].map((width) => ({ width }))
  await writeExcelFile([header, ...rows], { columns, stickyRowsCount: 1 }).toFile('danh-sach-khach.xlsx')
}

export default function Admin() {
  const [password, setPassword] = useState('')
  const [rsvps, setRsvps] = useState<Rsvp[]>([])
  const [wishes, setWishes] = useState<Wish[]>([])
  const [content, setContent] = useState<Content>()
  const [stats, setStats] = useState<{ views: number; opens: Open[] }>({ views: 0, opens: [] })
  const [tab, setTab] = useState<'rsvps' | 'wishes' | 'links' | 'content'>('rsvps')
  const [notice, setNotice] = useState('')

  async function login(pw: string) {
    try {
      const [r, w, c, v] = await Promise.all([
        api<Rsvp[]>('/rsvps', { password: pw }),
        api<Wish[]>('/wishes'),
        loadContent(),
        api<typeof stats>('/views', { password: pw }),
      ])
      setStats(v)
      setRsvps(r)
      setWishes(w)
      setContent(c)
      setPassword(pw)
      sessionStorage.setItem('admin', pw) // chỉ giữ trong tab này, đóng tab là mất
    } catch (err) {
      sessionStorage.removeItem('admin')
      throw err
    }
  }
  useEffect(() => {
    const saved = sessionStorage.getItem('admin')
    if (saved) login(saved).catch(() => {})
  }, [])
  const loginForm = useForm((f) => login(f.password))

  if (!password)
    return (
      <form onSubmit={loginForm.onSubmit} className="mx-auto mt-32 max-w-xs space-y-3 px-4 font-sans text-neutral-800">
        <h1 className="text-xl font-bold">Quản trị thiệp cưới</h1>
        <input name="password" type="password" required autoFocus placeholder="Mật khẩu" className={inputCls} />
        {loginForm.error && <p className="text-sm text-red-700">{loginForm.error}</p>}
        <button className={btnCls} disabled={loginForm.status === 'sending'}>
          Đăng nhập
        </button>
      </form>
    )

  const act = (job: Promise<unknown>, done: string) => job.then(() => setNotice(done), (err) => setNotice(err.message))
  const remove = (col: 'rsvps' | 'wishes', id: string) => {
    if (!confirm('Xoá mục này? Không khôi phục lại được.')) return
    act(
      api(`/${col}/${id}`, { method: 'DELETE', password }).then(() =>
        col === 'rsvps' ? setRsvps((rows) => rows.filter((r) => r.id !== id)) : setWishes((rows) => rows.filter((w) => w.id !== id)),
      ),
      'Đã xoá',
    )
  }
  const coming = rsvps.filter((r) => r.attending)
  const tabs = { rsvps: `Khách mời (${rsvps.length})`, wishes: `Lời chúc (${wishes.length})`, links: 'Link mời', content: 'Nội dung thiệp' }

  return (
    <div className="min-h-dvh bg-white font-sans text-neutral-800">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-white px-4 py-3">
        <h1 className="mr-auto text-lg font-bold">Quản trị thiệp cưới</h1>
        {notice && <span className="text-sm text-wine">{notice}</span>}
        <span className="text-sm" title="Mỗi lần một người mở thiệp trong một tab tính 1 lượt; tải lại trang không tính thêm">
          <b>{stats.views.toLocaleString('vi-VN')}</b> lượt xem
        </span>
        <a href="./" className="text-sm underline">
          Xem thiệp
        </a>
        <button
          className="text-sm underline"
          onClick={() => {
            sessionStorage.removeItem('admin')
            setPassword('')
          }}
        >
          Đăng xuất
        </button>
      </header>
      <nav className="flex gap-1 border-b px-4">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === key ? 'border-wine text-wine' : 'border-transparent text-neutral-500'}`}
          >
            {tabs[key]}
          </button>
        ))}
      </nav>

      <main className="mx-auto max-w-4xl p-4">
        {tab === 'rsvps' && (
          <>
            <p className="mb-3 text-sm">
              <b>{coming.length}</b> phản hồi tham dự, tổng <b>{coming.reduce((sum, r) => sum + r.guests, 0)}</b> người ·{' '}
              <b>{rsvps.length - coming.length}</b> không tham dự
              <button className={`${btnCls} ml-3`} disabled={!rsvps.length} onClick={() => act(downloadRsvps(rsvps), 'Đã tải file Excel')}>
                Tải file Excel (.xlsx)
              </button>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-neutral-500">
                  <tr>
                    {['Tên', 'Tham dự', 'Số người', 'Khách của', 'Lời nhắn', 'Lúc', ''].map((h) => (
                      <th key={h} className="px-2 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rsvps.map((r) => (
                    <tr key={r.id} className="border-b align-top">
                      <td className="px-2 py-2 font-semibold">{r.name}</td>
                      <td className="px-2 py-2">{r.attending ? 'Có' : 'Không'}</td>
                      <td className="px-2 py-2">{r.attending ? r.guests : '–'}</td>
                      <td className="px-2 py-2">{r.side === 'bride' ? 'Nhà gái' : 'Nhà trai'}</td>
                      <td className="px-2 py-2">{r.message}</td>
                      <td className="px-2 py-2 whitespace-nowrap text-neutral-500">{when(r.at)}</td>
                      <td className="px-2 py-2">
                        <button aria-label={`Xoá ${r.name}`} onClick={() => remove('rsvps', r.id)} className="text-red-700">
                          <Trash2 className="size-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rsvps.length && <p className="py-8 text-center text-sm text-neutral-500">Chưa có ai xác nhận.</p>}
            </div>
          </>
        )}

        {tab === 'wishes' && (
          <ul className="divide-y">
            {wishes.map((w) => (
              <li key={w.id} className="flex items-start gap-3 py-3 text-sm">
                <div className="flex-1">
                  <b>{w.name}</b> <span className="text-neutral-500">· {when(w.at)}</span>
                  <p>{w.message}</p>
                </div>
                <button aria-label={`Xoá lời chúc của ${w.name}`} onClick={() => remove('wishes', w.id)} className="text-red-700">
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
            {!wishes.length && <p className="py-8 text-center text-sm text-neutral-500">Chưa có lời chúc nào.</p>}
          </ul>
        )}

        {tab === 'links' && <InviteLinks rsvps={rsvps} opens={stats.opens} password={password} />}

        {tab === 'content' && content && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              act(api('/site', { method: 'PUT', password, body: JSON.stringify(content) }), 'Đã lưu nội dung')
            }}
          >
            <p className="text-sm text-neutral-500">
              Ảnh và nhạc là file đặt trong thư mục <code>public/</code> của trang (ví dụ <code>images/anh-1.jpg</code>); ở đây chỉ nhập đường dẫn.
            </p>
            {Object.entries(content).map(([key, value]) => (
              <Field key={key} k={key} value={value} onChange={(next) => setContent({ ...content, [key]: next })} />
            ))}
            <button className={`${btnCls} sticky bottom-4 shadow-lg`}>Lưu nội dung</button>
          </form>
        )}
      </main>
    </div>
  )
}
