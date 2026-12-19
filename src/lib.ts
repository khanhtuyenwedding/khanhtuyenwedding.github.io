import { useState, type FormEvent } from 'react'

export type Person = { name: string; father: string; mother: string; address: string }
export type GiftAccount = { label: string; bank: string; account: string; holder: string; qr: string }
export type Content = {
  coverTitle: string
  groom: Person
  bride: Person
  ceremonyPlace: string
  ceremonyAt: string // dạng 2027-01-17T13:30 (giờ địa phương)
  ceremonyLunar: string
  partyAt: string
  partyLunar: string
  venue: string
  address: string
  dressCode: string[]
  gifts: GiftAccount[]
  coverPhoto: string
  photos: string[]
  thanksPhoto: string
  thanks: string
  music: string
}
export type Wish = { id: string; name: string; message: string; at: string }
export type Rsvp = Wish & { attending: boolean; guests: number; side: 'groom' | 'bride' }

// Nội dung mặc định: hiện khi API chưa có dữ liệu hoặc không kết nối được.
// Ảnh/nhạc là đường dẫn tính từ thư mục public/ của FE.
// Link tuyenkhanhwedding.github.io là của nhà gái: mở ra mặc định là bản thiệp nhà gái (xem brideSide trong Invitation.tsx)
export const brideHost = location.hostname.startsWith('tuyenkhanh')

export const defaultContent: Content = {
  coverTitle: "We're getting married!",
  groom: {
    name: 'Nhật Khánh',
    father: 'Nguyễn Hữu Thành',
    mother: 'Lê Thị Huệ',
    address: 'Khu phố Phú Lâm 4, Phường Phú Yên - Tỉnh Đắk Lắk',
  },
  bride: {
    name: 'Thanh Tuyền',
    father: 'Trần Ngọc Quang',
    mother: 'Phạm Thị Ngọc Vân',
    address: 'Khu phố Vĩnh Phú, Phường Tuy Hòa - Tỉnh Đắk Lắk',
  },
  ceremonyPlace: 'Tại tư gia',
  ceremonyAt: '2027-01-01T11:00',
  ceremonyLunar: 'Nhằm ngày 24 tháng 11 năm Bính Ngọ',
  partyAt: '2027-01-02T17:00',
  partyLunar: 'Nhằm ngày 25 tháng 11 năm Bính Ngọ',
  venue: 'Nhà hàng Công Đoàn',
  address: '278 Nguyễn Huệ, Phường Tuy Hòa, Tỉnh Đắk Lắk',
  // Cô dâu chú rể chọn: trang phục tự do, không nhận mừng cưới qua thiệp. Hai mục tự ẩn khi để trống; thêm lại trong admin nếu đổi ý.
  dressCode: [],
  gifts: [],
  // Ảnh cưới thật (kt-*.jpg), cắt từ ảnh chụp màn hình Khánh gửi qua Zalo; bản đã cắt của cả 62 ảnh nằm ở anh-zalo/ (không đưa lên git)
  coverPhoto: 'images/kt-cover.jpg',
  photos: Array.from({ length: 10 }, (_, i) => `images/kt-${String(i + 1).padStart(2, '0')}.jpg`), // slideshow + album; thêm bớt tuỳ ý trong admin
  thanksPhoto: 'images/kt-thanks.jpg',
  thanks:
    'Cảm ơn bạn đã dành tình cảm cho chúng mình! Sự hiện diện của bạn là món quà ý nghĩa nhất, và chúng mình rất trân quý khi được cùng bạn chia sẻ niềm hạnh phúc trong ngày trọng đại này.',
  music: 'music.wav', // Canon in D tiếng hộp nhạc (tự tổng hợp); thay bằng file mp3 của bạn nếu muốn
}

// Bản thiệp nhà gái: lễ vu quy và tiệc tổ chức riêng, chép theo thiệp giấy nhà gái. Các trường này đè lên nội dung chung khi mở bản nhà gái.
// ponytail: để cứng trong code, admin chưa sửa được phần riêng của nhà gái; cần thì thêm một nhóm ô "nhà gái" vào tab nội dung và lưu chung trong /site
export const brideContent: Partial<Content> = {
  ceremonyPlace: 'Tại tư gia',
  ceremonyAt: '2027-01-01T06:00',
  ceremonyLunar: 'Nhằm ngày 24 tháng 11 năm Bính Ngọ',
  partyAt: '2027-01-01T08:00',
  partyLunar: 'Nhằm ngày 24 tháng 11 năm Bính Ngọ',
  venue: 'Nhà Văn Hóa Khu phố Vĩnh Phú',
  address: 'Phường Tuy Hòa, Tỉnh Đắk Lắk',
}

const API = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export async function api<T>(path: string, { password, ...init }: RequestInit & { password?: string } = {}): Promise<T> {
  const res = await fetch(`${API}/api${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(password ? { Authorization: `Bearer ${password}` } : {}),
    },
  }).catch(() => {
    throw new Error('Không kết nối được máy chủ, vui lòng thử lại')
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? `Lỗi ${res.status}`)
  return data
}

/** Nội dung thiệp: lấy từ API, thiếu trường nào thì dùng mặc định; API lỗi vẫn hiện được thiệp. */
export const loadContent = (): Promise<Content> =>
  api<Partial<Content> | null>('/site', { signal: AbortSignal.timeout(4000) })
    .then((remote) => ({ ...defaultContent, ...remote }))
    .catch(() => defaultContent)

/** Gửi form: giữ nguyên dữ liệu đã nhập nếu lỗi, chỉ xoá form khi gửi thành công. */
export function useForm(send: (fields: Record<string, string>) => Promise<unknown>) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    setStatus('sending')
    setError('')
    try {
      await send(Object.fromEntries(new FormData(form)) as Record<string, string>)
      form.reset()
      setStatus('done')
    } catch (err) {
      setError((err as Error).message)
      setStatus('idle')
    }
  }
  return { status, error, onSubmit }
}
