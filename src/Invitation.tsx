import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { CalendarPlus, Check, Copy, Gift, Heart, MapPin, MessageCircle, MessageCircleOff, Music, Send, Share2, VolumeX, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { api, brideContent, brideHost, loadContent, useForm, type Content, type GiftAccount, type Wish } from './lib'

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
const pad = (n: number) => String(n).padStart(2, '0')
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const initial = (name: string) => name.trim().split(/\s+/).at(-1)?.[0] ?? ''
// Link mời riêng: .../?to=Tên khách → hiện tên trên bìa và điền sẵn vào form (tạo link ở trang admin)
const guest = new URLSearchParams(location.search).get('to')?.trim().slice(0, 60) ?? ''
// Bản thiệp nhà gái: link tuyenkhanhwedding.github.io, hoặc ?nha=gai / ?nha=trai trên link để chọn ngược lại → tên cô dâu và nhà gái đứng trước, "lễ vu quy" thay "lễ thành hôn", tông hồng (index.css)
const nha = new URLSearchParams(location.search).get('nha')
const brideSide = nha ? nha === 'gai' : brideHost
if (brideSide) document.documentElement.dataset.nha = 'gai'
const couple = (c: Content) => (brideSide ? [c.bride, c.groom] : [c.groom, c.bride])
const rite = brideSide ? 'lễ vu quy' : 'lễ thành hôn'

const inputCls =
  'w-full rounded-xl border border-wine/20 bg-white px-3 py-2.5 font-sans text-base text-neutral-800 outline-none focus:border-wine'
const buttonCls =
  'inline-flex items-center justify-center gap-2 rounded-full bg-wine px-6 py-2.5 font-sans text-sm font-semibold text-cream shadow-md transition duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-95 disabled:opacity-60'
// Các lớp nổi (nút nhạc, lời chúc, thanh dưới) nằm trong cột thiệp: desktop thì cột thiệp là nửa phải (khớp với lưới ở <main>)
const DESKTOP_COLUMN = 'lg:left-1/2 xl:left-[60%]'

type ModalName = 'wishes' | 'gift' | 'rsvp'

export default function Invitation() {
  const [c, setC] = useState<Content>()
  const [wishes, setWishes] = useState<Wish[]>([])
  const [stage, setStage] = useState<'closed' | 'opening' | 'open'>('closed')
  const [modal, setModal] = useState<ModalName>()
  const [playing, setPlaying] = useState(false)
  const [showWishes, setShowWishes] = useState(true)
  const audio = useRef<HTMLAudioElement>(null)
  const userPaused = useRef(false)

  useEffect(() => {
    loadContent().then((x) => setC(brideSide ? { ...x, ...brideContent } : x))
    api<Wish[]>('/wishes').then(setWishes, () => {}) // API lỗi thì chỉ là chưa có lời chúc
    // Đếm lượt xem: mỗi tab một lần (tải lại trang không tính thêm). Đánh dấu trước khi gửi để StrictMode không đếm đôi.
    if (!sessionStorage.getItem('viewed')) {
      sessionStorage.setItem('viewed', '1')
      api('/views', { method: 'POST', body: JSON.stringify({ to: guest }) }).catch(() => {}) // kèm tên trên link mời để admin biết ai đã mở
    }
  }, [])
  useEffect(() => {
    document.body.style.overflow = stage === 'open' ? '' : 'hidden'
  }, [stage])
  useEffect(() => {
    // Thử phát nhạc ngay khi vào trang. Đa số trình duyệt (nhất là điện thoại) chặn tiếng trước khi
    // người dùng chạm vào trang → khi đó nhạc sẽ bật ở cú chạm mở phong bì (xem openEnvelope).
    audio.current?.play().catch(() => {})
  }, [c?.music])
  const slide = useSlide(c?.photos.length ?? 0) // một nhịp đổi ảnh chung cho slideshow trong thiệp và khung ảnh lớn trên desktop

  if (!c) return <div className="paper fixed inset-0" />

  const ceremony = new Date(c.ceremonyAt)
  const party = new Date(c.partyAt)
  const openEnvelope = () => {
    if (stage !== 'closed') return
    setStage('opening')
    // Phải gọi ngay trong cú chạm thì trình duyệt mới cho phát; bỏ qua nếu khách đã chủ động tắt nhạc ở trang bìa
    if (!userPaused.current) audio.current?.play().catch(() => {})
    setTimeout(() => setStage('open'), 1100)
  }
  const toggleMusic = () => {
    const player = audio.current
    if (!player) return
    userPaused.current = !player.paused
    if (player.paused) player.play().catch(() => {})
    else player.pause()
  }

  return (
    <MotionConfig reducedMotion="user">
      {c.music && (
        <audio ref={audio} src={c.music} loop onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      )}
      <AnimatePresence>
        {stage !== 'open' && <Cover key="cover" c={c} opening={stage === 'opening'} onOpen={openEnvelope} />}
      </AnimatePresence>

      {/* Màn hình rộng (lg trở lên): nửa trái là khung ảnh đứng yên, nửa phải là thiệp cuộn như trên điện thoại */}
      <div className="lg:grid lg:grid-cols-2 xl:grid-cols-[3fr_2fr]">
      <DesktopStage c={c} date={party} current={slide} active={stage === 'open'} />
      <main className="paper relative mx-auto min-h-dvh w-full max-w-[430px] overflow-x-clip pb-32 shadow-2xl lg:max-w-none">
        {/* Desktop: nền giấy giãn hết cột phải; nội dung canh giữa, tối đa 640px để chữ không loãng trên màn rất rộng */}
        <div className="mx-auto max-w-[640px] space-y-16">
        {/* Save the date */}
        <section className="pt-10 text-center">
          <Reveal>
            <p className="font-display text-xl tracking-[0.2em] italic">SAVE THE DATE</p>
          </Reveal>
          <Reveal delay={0.2} className="relative mx-auto mt-10 h-[370px] w-[300px]">
            <OpenEnvelope>
              <img
                src={c.coverPhoto}
                alt={`${couple(c)[0].name} và ${couple(c)[1].name}`}
                className="absolute top-0 left-[78px] h-[270px] w-[192px] rotate-6 rounded-[3px] border-[6px] border-white object-cover shadow-[0_10px_28px_rgba(60,15,20,.35)]"
              />
            </OpenEnvelope>
            <Seal c={c} className="absolute top-[234px] left-1/2 -translate-x-1/2" />
            <Bouquet className="absolute top-[84px] -left-9" />
          </Reveal>
          <Names c={c} className="mt-12" />
        </section>

        {/* Lễ cưới */}
        <section className="relative mx-4 rounded-[28px] bg-wine px-4 py-10 text-center text-cream shadow-xl">
          <Bouquet className="absolute -top-12 -right-7 scale-75" />
          <Reveal>
            <Heading>Thông tin lễ cưới</Heading>
          </Reveal>
          <Reveal className="mt-6 grid grid-cols-2 divide-x divide-cream/30 text-[15px] leading-relaxed">
            {couple(c).map((p, i) => (
              <div key={i} className="px-2">
                <p className="text-xs tracking-widest text-gold uppercase">{p === c.bride ? 'Nhà gái' : 'Nhà trai'}</p>
                <p className="mt-1 opacity-80">Ông Bà</p>
                <p className="font-semibold">{p.father}</p>
                <p className="font-semibold">{p.mother}</p>
                <p className="mt-2 text-sm opacity-80">{p.address}</p>
              </div>
            ))}
          </Reveal>
          <Reveal className="mt-10 text-base tracking-wide uppercase">
            Trân trọng báo tin {rite}
            <br />
            của con chúng tôi
          </Reveal>
          <Names c={c} className="mt-8" />
          <Reveal className="mt-8 text-[17px] tracking-wide uppercase">
            {rite} được cử hành
            <br />
            {c.ceremonyPlace}
            <p className="mt-4">Vào lúc {clock(ceremony)}</p>
          </Reveal>
          <DateRow date={ceremony} lunar={c.ceremonyLunar} />
        </section>

        {c.photos.length > 0 && (
          <Reveal className="px-6 lg:hidden">
            <Slideshow photos={c.photos} current={slide} />
          </Reveal>
        )}

        {/* Tiệc cưới */}
        <section className="relative mx-4 rounded-[28px] bg-wine px-4 py-10 text-center text-cream shadow-xl">
          <Bouquet className="absolute -bottom-10 -left-8 scale-75" />
          <Reveal>
            <Heading>Thông tin tiệc cưới</Heading>
            <p className="mt-5 text-[17px] tracking-wide uppercase">Vào lúc {clock(party)}</p>
          </Reveal>
          <DateRow date={party} lunar={c.partyLunar} />
          <Reveal>
            <Countdown to={party} />
            <Calendar date={party} />
            <a href={calendarUrl(c, party)} target="_blank" rel="noreferrer" className={`${buttonCls} mt-6 !bg-cream !text-wine`}>
              <CalendarPlus className="size-4" /> Thêm vào lịch
            </a>
          </Reveal>
        </section>

        {/* Địa điểm */}
        <section className="px-6 text-center">
          <Reveal>
            <Heading>Tiệc cưới tổ chức tại</Heading>
            <p className="mt-3 text-xl font-semibold">{c.venue}</p>
            <p className="text-lg">{c.address}</p>
          </Reveal>
          <Reveal delay={0.15}>
            <iframe
              title="Bản đồ địa điểm tiệc cưới"
              src={`https://www.google.com/maps?q=${encodeURIComponent(`${c.venue}, ${c.address}`)}&z=16&output=embed`}
              loading="lazy"
              className="mt-5 h-60 w-full rounded-2xl border-0 shadow-lg lg:h-80"
            />
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.venue}, ${c.address}`)}`}
              target="_blank"
              rel="noreferrer"
              className={`${buttonCls} mt-4`}
            >
              <MapPin className="size-4" /> Chỉ đường
            </a>
          </Reveal>
        </section>

        {/* Dress code */}
        {c.dressCode.length > 0 && (
          <section className="text-center">
            <Reveal>
              <Heading>Dress code</Heading>
            </Reveal>
            <div className="mt-6 flex justify-center gap-6">
              {c.dressCode.map((color, i) => (
                <Reveal key={i} delay={i * 0.15}>
                  <div className="size-14 rounded-full shadow-lg ring-2 ring-white/70" style={{ background: color }} />
                </Reveal>
              ))}
            </div>
          </section>
        )}

        {/* RSVP */}
        <section className="px-8 text-center">
          <Reveal>
            <p className="font-sans text-xs tracking-[0.3em] opacity-60">R.S.V.P.</p>
            <Heading className="mt-2">Xác nhận tham dự</Heading>
            <p className="mt-2 text-lg leading-snug">
              Vui lòng xác nhận tham dự để chúng mình chuẩn bị lễ cưới được thuận lợi và trọn vẹn nhất.
            </p>
            <button className={`${buttonCls} mt-5`} onClick={() => setModal('rsvp')}>
              Gửi xác nhận
            </button>
          </Reveal>
        </section>

        {/* Mừng cưới: chỉ hiện khi có tài khoản (thêm trong admin) */}
        {c.gifts.length > 0 && (
        <section className="text-center">
          <Reveal>
            <Heading>Mừng cưới</Heading>
            <motion.button
              aria-label="Mở thông tin mừng cưới"
              onClick={() => setModal('gift')}
              className="mx-auto mt-4 block w-52 cursor-pointer"
              animate={{ scale: [1, 1.06, 1] }}
              transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
            >
              <ScribbleHeart />
            </motion.button>
            <p className="text-base opacity-70">Chạm vào trái tim để gửi quà mừng</p>
          </Reveal>
        </section>
        )}

        {/* Album */}
        {c.photos.length > 1 && (
          <section className="px-4">
            <Reveal className="text-center">
              <Heading>Album ảnh</Heading>
            </Reveal>
            <div className="mt-6 columns-2 gap-3">
              {c.photos.map((src, i) => (
                <Reveal key={i} delay={(i % 2) * 0.15} className="mb-3 break-inside-avoid">
                  <img src={src} alt="" loading="lazy" className="w-full rounded-xl shadow-md transition duration-500 hover:scale-[1.03] hover:shadow-xl" />
                </Reveal>
              ))}
            </div>
          </section>
        )}

        {/* Thank you */}
        <section className="relative">
          <img src={c.thanksPhoto} alt="" loading="lazy" className="h-[480px] w-full object-cover lg:h-[680px]" />
          <div className="absolute inset-0 flex flex-col justify-end bg-linear-to-t from-black/75 via-black/20 to-transparent p-6 pb-10 text-center text-white">
            <Reveal>
              <p className="font-script text-6xl">Thank you</p>
              <p className="mt-3 text-lg leading-snug">{c.thanks}</p>
            </Reveal>
          </div>
        </section>

        <p className="text-center font-script text-3xl">
          {couple(c)[0].name} <Heart className="inline size-4 fill-current" /> {couple(c)[1].name}
        </p>
        </div>
      </main>
      </div>

      {/* Nút nhạc nằm trên cả trang bìa (z-60 > bìa z-50) để tắt/bật được ngay từ lúc mới vào.
          Trên desktop: bìa phủ cả màn hình nên nút nằm giữa; mở thiệp xong thì trượt sang cột thiệp bên phải. */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-60 mx-auto flex max-w-[430px] flex-col items-end lg:max-w-none gap-2 p-3 text-white transition-[left] duration-700 *:pointer-events-auto *:flex *:size-10 *:items-center *:justify-center *:rounded-full *:bg-black/60 *:shadow-lg *:backdrop-blur *:transition *:hover:bg-black/80 ${stage === 'open' ? DESKTOP_COLUMN : ''}`}
      >
        {c.music && (
          <button onClick={toggleMusic} aria-label={playing ? 'Tắt nhạc' : 'Bật nhạc'}>
            {playing ? <Music className="size-5 animate-[spin_4s_linear_infinite]" /> : <VolumeX className="size-5" />}
          </button>
        )}
        {/* Lời chúc chạy có thể che chữ trên thiệp → cho khách tự ẩn */}
        {stage === 'open' && wishes.length > 0 && (
          <button
            onClick={() => setShowWishes(!showWishes)}
            aria-pressed={!showWishes}
            aria-label={showWishes ? 'Ẩn lời chúc' : 'Hiện lời chúc'}
            title={showWishes ? 'Ẩn lời chúc' : 'Hiện lời chúc'}
          >
            {showWishes ? <MessageCircle className="size-5" /> : <MessageCircleOff className="size-5" />}
          </button>
        )}
      </div>

      {stage === 'open' && (
        <>
          <div className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[430px] flex-col gap-2 p-3 lg:max-w-[640px] ${DESKTOP_COLUMN}`}>
            {showWishes && <Ticker wishes={wishes} />}
            <div className="pointer-events-auto flex items-center gap-2 font-sans text-sm text-white">
              <button onClick={() => setModal('wishes')} className="flex-1 rounded-full bg-black/45 px-4 py-2.5 text-left backdrop-blur transition hover:bg-black/60">
                Gửi lời chúc…
              </button>
              <HeartShooter />
              {c.gifts.length > 0 && (
                <RoundButton label="Quà mừng" onClick={() => setModal('gift')}>
                  <Gift className="size-5" />
                </RoundButton>
              )}
              <RoundButton label="Chia sẻ" onClick={share}>
                <Share2 className="size-5" />
              </RoundButton>
            </div>
          </div>
        </>
      )}

      <Modal open={modal === 'wishes'} onClose={() => setModal(undefined)} title="Gửi lời chúc">
        <WishForm onSent={(w) => setWishes((ws) => [w, ...ws])} />
        <ul className="mt-5 space-y-3">
          {wishes.map((w) => (
            <li key={w.id} className="rounded-xl bg-white/70 px-3 py-2 text-lg leading-snug">
              <b>{w.name}</b>
              <p>{w.message}</p>
            </li>
          ))}
        </ul>
      </Modal>
      <Modal open={modal === 'rsvp'} onClose={() => setModal(undefined)} title="Xác nhận tham dự">
        <RsvpForm c={c} />
      </Modal>
      <Modal open={modal === 'gift'} onClose={() => setModal(undefined)} title="Mừng cưới">
        <div className="space-y-4">
          {c.gifts.map((g, i) => (
            <GiftCard key={i} gift={g} />
          ))}
        </div>
      </Modal>
    </MotionConfig>
  )
}

// ---------- Trang bìa: phong bì chạm để mở ----------

function Cover({ c, opening, onOpen }: { c: Content; opening: boolean; onOpen: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      aria-label="Chạm để mở thiệp"
      exit={{ opacity: 0, scale: 1.1 }}
      transition={{ duration: 0.8 }}
      className="paper fixed inset-0 z-50 flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden px-6 text-wine"
    >
      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1 }}>
        <p className="font-display text-xl">{c.coverTitle}</p>
        <p className="mt-3 font-script text-5xl leading-tight">
          {couple(c)[0].name} &amp; {couple(c)[1].name}
        </p>
        {guest && (
          <p className="mt-5 text-sm tracking-[0.2em] uppercase">
            <span className="opacity-70">Trân trọng kính mời</span>
            <span className="mt-1 block font-display text-2xl tracking-normal normal-case">{guest}</span>
          </p>
        )}
      </motion.div>
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1, delay: 0.3 }}
        className="relative mt-14 w-[min(88vw,400px)]"
      >
        <svg viewBox="0 0 300 210" className="tint w-full overflow-visible drop-shadow-[0_18px_28px_rgba(60,15,20,.4)]">
          <EnvelopeDefs />
          <rect width="300" height="210" rx="14" fill="#48131a" />
          <g clipPath="url(#env-clip)">
            <path d="M0 14q0-10 8-4l140 100L8 206q-8 6-8-6Z" fill="url(#env-side)" />
            <path d="M0 14q0-10 8-4l140 100L8 206q-8 6-8-6Z" fill="url(#env-side)" transform="matrix(-1 0 0 1 300 0)" />
            <path d="M14 210q-12 0-4-8l128-98q12-9 24 0l128 98q8 8-4 8Z" fill="url(#env-body)" filter="url(#env-shadow)" />
          </g>
          <path
            className="flap"
            d="M14 0h272q12 0 4 8L162 112q-12 9-24 0L10 8q-8-8 4-8Z"
            fill="url(#env-flap)"
            filter="url(#env-shadow)"
            stroke="#8a3a44"
            strokeOpacity=".35"
            strokeWidth=".8"
            style={{ transform: opening ? 'scaleY(-1)' : undefined }}
          />
        </svg>
        <motion.div animate={{ opacity: opening ? 0 : 1, scale: opening ? 1.4 : 1 }} className="absolute top-[55%] left-1/2 -mt-7 -ml-7">
          <Seal c={c} className="!size-14 !text-base" />
        </motion.div>
        <Bouquet className="absolute -bottom-10 -left-8" />
        <Bouquet className="absolute -right-8 -bottom-10 -scale-x-100" />
      </motion.div>
      <motion.p
        animate={{ opacity: [0.35, 1, 0.35] }}
        transition={{ repeat: Infinity, duration: 2 }}
        className="mt-14 text-base font-semibold tracking-[0.3em]"
      >
        CHẠM ĐỂ MỞ
      </motion.p>
    </motion.button>
  )
}

// ---------- Mảnh ghép giao diện ----------

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.9, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}

const Heading = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <h2 className={`text-2xl font-bold tracking-wider uppercase ${className}`}>{children}</h2>
)

function Names({ c, className = '' }: { c: Content; className?: string }) {
  return (
    <div className={`font-display ${className}`}>
      <Reveal>
        <p className="text-[42px] leading-tight">{couple(c)[0].name}</p>
      </Reveal>
      <Reveal delay={0.2}>
        <p className="font-script text-6xl leading-none text-gold">&amp;</p>
      </Reveal>
      <Reveal delay={0.4}>
        <p className="text-[42px] leading-tight">{couple(c)[1].name}</p>
      </Reveal>
    </div>
  )
}

/** Số thứ tự ảnh đang hiện, tự tăng mỗi 5 giây. */
function useSlide(count: number) {
  const [index, setIndex] = useState(0)
  const current = count ? index % count : 0 // phòng khi danh sách ảnh bị rút ngắn
  useEffect(() => {
    if (count < 2) return
    const timer = setTimeout(() => setIndex((current + 1) % count), 5000)
    return () => clearTimeout(timer)
  }, [current, count])
  return current
}

/** Ảnh lớn trong thiệp, tự đổi theo useSlide (mờ dần + thu phóng nhẹ). */
function Slideshow({ photos, current }: { photos: string[]; current: number }) {
  const count = photos.length
  return (
    <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-wine/10 shadow-xl">
      <AnimatePresence initial={false}>
        <motion.img
          key={current}
          src={photos[current]}
          alt={`Ảnh cưới ${current + 1}`}
          className="absolute inset-0 size-full object-cover"
          initial={{ opacity: 0, scale: 1.1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: 'easeInOut' }}
        />
      </AnimatePresence>
      {count > 1 && <img src={photos[(current + 1) % count]} alt="" className="hidden" />} {/* tải trước ảnh kế tiếp */}
    </div>
  )
}

function DateRow({ date, lunar }: { date: Date; lunar: string }) {
  return (
    <Reveal className="mt-4 uppercase">
      <div className="flex items-center justify-center gap-5 text-[17px] tracking-wide">
        <span className="w-24 text-right">{WEEKDAYS[date.getDay()]}</span>
        <span className="font-display text-5xl">{pad(date.getDate())}</span>
        <span className="w-24 text-left">Tháng {date.getMonth() + 1}</span>
      </div>
      <p className="mt-3 text-[17px] tracking-wide">Năm {date.getFullYear()}</p>
      {lunar && <p className="mt-2 text-base normal-case italic opacity-90">({lunar})</p>}
    </Reveal>
  )
}

function Countdown({ to }: { to: Date }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const s = Math.max(0, Math.floor((to.getTime() - now) / 1000))
  const parts = [
    [Math.floor(s / 86400), 'ngày'],
    [Math.floor(s / 3600) % 24, 'giờ'],
    [Math.floor(s / 60) % 60, 'phút'],
    [s % 60, 'giây'],
  ] as const
  return (
    <div className="mx-auto mt-8 grid max-w-md grid-cols-4 text-gold">
      {parts.map(([value, unit]) => (
        <div key={unit}>
          <p className="font-display text-2xl tabular-nums">{value}</p>
          <p className="text-base">{unit}</p>
        </div>
      ))}
    </div>
  )
}

function Calendar({ date }: { date: Date }) {
  const year = date.getFullYear()
  const month = date.getMonth()
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7 // tuần bắt đầu từ thứ Hai
  const days = new Date(year, month + 1, 0).getDate()
  return (
    <div className="mx-auto mt-6 grid max-w-md grid-cols-7 gap-y-2 rounded-3xl bg-white/10 px-3 py-4 text-lg">
      {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
        <span key={d} className="text-xs opacity-60">
          {d}
        </span>
      ))}
      {Array.from({ length: blanks }, (_, i) => (
        <span key={`blank-${i}`} />
      ))}
      {Array.from({ length: days }, (_, i) => i + 1).map((day) => (
        <span key={day} className="relative flex h-9 items-center justify-center">
          {day === date.getDate() && (
            <motion.span
              className="absolute"
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ repeat: Infinity, duration: 1.4 }}
            >
              <Heart className="size-10 fill-[#c0392b] text-[#c0392b]" />
            </motion.span>
          )}
          <span className="relative">{day}</span>
        </span>
      ))}
    </div>
  )
}

const stamp = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
const calendarUrl = (c: Content, start: Date) =>
  'https://calendar.google.com/calendar/render?' +
  new URLSearchParams({
    action: 'TEMPLATE',
    text: `Đám cưới ${couple(c)[0].name} & ${couple(c)[1].name}`,
    dates: `${stamp(start)}/${stamp(new Date(start.getTime() + 3 * 3_600_000))}`,
    location: `${c.venue}, ${c.address}`,
    ctz: 'Asia/Ho_Chi_Minh',
  })

function Seal({ c, className = '' }: { c: Content; className?: string }) {
  return (
    <div
      className={`flex size-12 items-center justify-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#f3dfae,#b98a45)] font-display text-sm text-wine shadow-lg ring-1 ring-[#a87b3a]/70 ring-inset ${className}`}
    >
      {initial(couple(c)[0].name)}
      <span className="mx-px text-[9px]">&amp;</span>
      {initial(couple(c)[1].name)}
    </div>
  )
}

// Màu chuyển và bóng đổ dùng chung cho phong bì (bo góc + đổ bóng mềm thay cho mảng màu phẳng)
const EnvelopeDefs = () => (
  <defs>
    <linearGradient id="env-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#6c222b" />
      <stop offset="1" stopColor="#4e161d" />
    </linearGradient>
    <linearGradient id="env-side" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#66202a" />
      <stop offset="1" stopColor="#521820" />
    </linearGradient>
    <linearGradient id="env-flap" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#541922" />
      <stop offset="1" stopColor="#3d1016" />
    </linearGradient>
    <filter id="env-shadow" x="-10%" y="-20%" width="120%" height="150%">
      <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#1a0406" floodOpacity=".5" />
    </filter>
    <clipPath id="env-clip">
      <rect width="300" height="210" rx="14" />
    </clipPath>
  </defs>
)

/** Phong bì đang mở: lớp sau (nắp + lòng phong bì) → ảnh → lớp trước (túi chữ V bo tròn). */
function OpenEnvelope({ children }: { children: ReactNode }) {
  return (
    <>
      <svg viewBox="0 0 300 370" className="tint absolute inset-0 size-full">
        <path d="M8 162 138 52q12-10 24 0l130 110Z" fill="#3a0f15" />
        <rect y="150" width="300" height="220" rx="14" fill="#3f1117" />
      </svg>
      {children}
      <svg viewBox="0 0 300 370" className="tint absolute inset-0 size-full drop-shadow-[0_14px_22px_rgba(60,15,20,.35)]">
        <EnvelopeDefs />
        <path d="M0 164q0-12 10-5l128 92q12 8 24 0l128-92q10-7 10 5v192q0 14-14 14H14q-14 0-14-14Z" fill="url(#env-body)" />
        <path d="M6 366 138 268q12-9 24 0l132 98" fill="none" stroke="#2b0a0f" strokeOpacity=".22" strokeWidth="1.5" />
        <path d="M10 159 138 251q12 8 24 0l128-92" fill="none" stroke="#a8545e" strokeOpacity=".5" strokeWidth="1" />
      </svg>
    </>
  )
}

function Flower({ size, color = '#f1e4cf', center = '#c8a264', className = '' }: { size: number; color?: string; center?: string; className?: string }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" className={className}>
      {/* Cánh hoa đậm ở gốc, sáng ở đầu cánh cho có khối */}
      <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${color}, black 24%)` }} />
        <stop offset="1" style={{ stopColor: `color-mix(in srgb, ${color}, white 16%)` }} />
      </linearGradient>
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <ellipse key={a} cy="-27" rx="15" ry="22" fill={`url(#${id})`} stroke="rgba(0,0,0,.07)" transform={`rotate(${a})`} />
      ))}
      {[30, 90, 150, 210, 270, 330].map((a) => (
        <ellipse key={a} cy="-15" rx="10" ry="14" fill={`url(#${id})`} stroke="rgba(0,0,0,.1)" transform={`rotate(${a})`} />
      ))}
      <circle r="6" fill={center} />
    </svg>
  )
}

function Bouquet({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none h-32 w-28 drop-shadow-[0_4px_6px_rgba(60,15,20,.3)] ${className}`}>
      <svg viewBox="0 0 100 120" className="absolute inset-0 size-full" fill="#b9a27a">
        <path d="M50 118C48 80 60 40 86 8" fill="none" stroke="#b9a27a" strokeWidth="1.5" />
        {[18, 36, 54, 72].map((y, i) => (
          <ellipse key={y} cx={i % 2 ? 76 - i * 4 : 62 + i * 2} cy={y + 8} rx="9" ry="3.5" transform={`rotate(${i % 2 ? 30 : -50} ${68} ${y + 8})`} />
        ))}
      </svg>
      <Flower size={62} color="#7a1f2b" center="#3d1016" className="absolute top-8 left-0" />
      <Flower size={50} className="absolute top-14 left-12" />
      <Flower size={38} color="#93303c" center="#3d1016" className="absolute top-20 left-3" />
      <Flower size={30} className="absolute top-3 left-11" />
    </div>
  )
}

function ScribbleHeart() {
  // Nét tô zigzag bị cắt theo hình trái tim → giống tim vẽ bằng bút sáp
  const zigzag = Array.from({ length: 17 }, (_, k) => {
    const jitter = ((k * 7) % 5) - 2 // lệch nhẹ cho nét tô bớt đều
    const bottom = `${k * 8 - 22 + jitter},95`
    const top = `${k * 8 + 14 - jitter},-5`
    return k % 2 ? `${top} ${bottom}` : `${bottom} ${top}`
  }).join(' ')
  return (
    <svg viewBox="0 0 100 90" className="w-full">
      <clipPath id="heart-clip">
        <path d="M50 86C20 62 2 44 2 26 2 11 14 3 26 3c10 0 19 6 24 15 5-9 14-15 24-15 12 0 24 8 24 23 0 18-18 36-48 60Z" />
      </clipPath>
      <polyline points={zigzag} clipPath="url(#heart-clip)" fill="none" stroke="#c0392b" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// ---------- Thanh nổi: lời chúc trôi, bắn tim, quà, chia sẻ ----------

function Ticker({ wishes }: { wishes: Wish[] }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 2000)
    return () => clearInterval(timer)
  }, [])
  if (!wishes.length) return null
  // Trôi như bình luận livestream: mỗi nhịp một lời chúc mới trồi lên từ dưới, lời trên cùng mờ dần rồi biến mất.
  // Hết danh sách thì quay vòng; chỉ đứng yên khi mới có đúng 1 lời chúc.
  const rotating = wishes.length > 1
  const size = Math.min(4, wishes.length)
  const shown = rotating ? Array.from({ length: size }, (_, i) => wishes[(tick + i) % wishes.length]) : wishes
  return (
    <div className="flex w-3/4 flex-col items-start gap-1.5 [mask-image:linear-gradient(to_bottom,transparent,black_45%)]">
      <AnimatePresence initial={false} mode="popLayout">
        {shown.map((w, i) => (
          <motion.p
            key={rotating ? tick + i : w.id}
            layout
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18 }}
            transition={{ duration: 0.5 }}
            className="line-clamp-2 rounded-lg bg-[#e08f8f]/85 px-2.5 py-1 font-sans text-xs text-white shadow-sm"
          >
            <b>{w.name}:</b> {w.message}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  )
}

function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} className="flex size-10 items-center justify-center rounded-full bg-black/45 backdrop-blur">
      {children}
    </button>
  )
}

function HeartShooter() {
  const [hearts, setHearts] = useState<{ id: number; x: number; size: number }[]>([])
  const next = useRef(0)
  const shoot = () =>
    setHearts((hs) => [
      ...hs,
      ...Array.from({ length: 6 }, () => ({ id: next.current++, x: Math.random() * 140 - 70, size: 16 + Math.random() * 20 })),
    ])
  return (
    <div className="relative">
      <button onClick={shoot} className="flex items-center gap-1.5 rounded-full bg-black/45 px-3.5 py-2.5 backdrop-blur">
        <Heart className="size-5 fill-[#ff5a79] text-[#ff5a79]" /> Bắn tim
      </button>
      {hearts.map((h) => (
        <motion.span
          key={h.id}
          className="pointer-events-none absolute bottom-full left-1/2"
          initial={{ opacity: 1, x: 0, y: 0, scale: 0.5 }}
          animate={{ opacity: 0, x: h.x, y: -220 - h.size * 6, scale: 1.2 }}
          transition={{ duration: 1.4 + h.size / 30, ease: 'easeOut' }}
          onAnimationComplete={() => setHearts((hs) => hs.filter((other) => other.id !== h.id))}
        >
          <Heart style={{ width: h.size, height: h.size }} className="fill-[#ff5a79] text-[#ff5a79]" />
        </motion.span>
      ))}
    </div>
  )
}

const share = () =>
  navigator.share // máy tính bàn thường không có → chép liên kết
    ? navigator.share({ title: document.title, url: location.href }).catch(() => {})
    : navigator.clipboard.writeText(location.href).then(() => alert('Đã sao chép liên kết thiệp'))

/**
 * Chỉ hiện trên màn hình rộng: nửa trái đứng yên khi cuộn. Ảnh cưới nằm trong khung trắng (giữ nguyên tỉ lệ,
 * ảnh dọc hay ngang đều không bị cắt), phía sau là chính ảnh đó phóng to làm mờ.
 */
function DesktopStage({ c, date, current, active }: { c: Content; date: Date; current: number; active: boolean }) {
  const photo = c.photos[current] ?? c.coverPhoto
  // Các khối lần lượt trồi lên sau khi phong bì mở
  const enter = (delay: number) => ({
    initial: { opacity: 0, y: 28 },
    animate: active ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 },
    transition: { duration: 0.9, delay: active ? delay : 0, ease: 'easeOut' as const },
  })
  return (
    <aside className="sticky top-0 hidden h-dvh self-start overflow-hidden bg-wine-dark text-cream lg:block">
      <AnimatePresence initial={false}>
        <motion.img
          key={current}
          src={photo}
          alt=""
          className="absolute inset-0 size-full scale-125 object-cover blur-3xl brightness-50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.6 }}
        />
      </AnimatePresence>
      <div className="absolute inset-0 bg-linear-to-b from-wine-dark/60 via-transparent to-wine-dark/75" />
      <div className="relative flex h-full flex-col items-center justify-center gap-7 p-10 text-center">
        <motion.p {...enter(0.3)} className="font-display text-base tracking-[0.3em] text-gold uppercase italic">
          {c.coverTitle}
        </motion.p>
        <motion.div {...enter(0.5)} className="relative h-[56dvh] w-full">
          <AnimatePresence initial={false}>
            <motion.img
              key={current}
              src={photo}
              alt={`Ảnh cưới ${current + 1}`}
              className="absolute inset-0 m-auto max-h-full max-w-full rounded-md border-[10px] border-white shadow-[0_30px_80px_rgba(0,0,0,.55)]"
              initial={{ opacity: 0, scale: 0.94, rotate: current % 2 ? 3 : -3 }}
              animate={{ opacity: 1, scale: 1, rotate: current % 2 ? 1.2 : -1.2 }}
              exit={{ opacity: 0, scale: 1.04 }}
              transition={{ duration: 1.2, ease: 'easeInOut' }}
            />
          </AnimatePresence>
        </motion.div>
        <motion.div {...enter(0.7)}>
          <p className="font-script text-[clamp(2.25rem,3.6vw,3.75rem)] leading-tight text-balance">
            {couple(c)[0].name} &amp; {couple(c)[1].name}
          </p>
          <p className="mt-4 font-display text-lg tracking-[0.35em]">
            {pad(date.getDate())} . {pad(date.getMonth() + 1)} . {date.getFullYear()}
          </p>
          <p className="mt-1 tracking-wide opacity-80">{c.venue}</p>
        </motion.div>
      </div>
      <DesktopQr />
    </aside>
  )
}

function DesktopQr() {
  const [open, setOpen] = useState(true)
  if (!open) return null
  return (
    <div className="absolute bottom-6 left-6 rounded-2xl bg-white/95 p-3 text-center font-sans text-xs text-neutral-600 shadow-xl">
      <button aria-label="Đóng" onClick={() => setOpen(false)} className="absolute top-1.5 right-1.5">
        <X className="size-4" />
      </button>
      <QRCodeSVG value={location.href} size={88} fgColor="#45121a" className="mx-auto mt-2" />
      <p className="mt-2 w-24">Quét mã để xem trên điện thoại</p>
    </div>
  )
}

// ---------- Hộp thoại & form ----------

function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()} // bấm ra nền mờ để đóng
      className="mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-3xl bg-cream text-wine backdrop:bg-black/50 sm:mb-auto sm:rounded-3xl"
    >
      <div className="max-h-[85dvh] overflow-y-auto p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-2xl font-bold">{title}</h3>
          <button aria-label="Đóng" onClick={onClose}>
            <X />
          </button>
        </div>
        {open && children}
      </div>
    </dialog>
  )
}

const FormError = ({ error }: { error: string }) => (error ? <p className="font-sans text-sm text-red-700">{error}</p> : null)

function WishForm({ onSent }: { onSent: (wish: Wish) => void }) {
  const { status, error, onSubmit } = useForm(async (f) => onSent(await api<Wish>('/wishes', { method: 'POST', body: JSON.stringify(f) })))
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input name="name" required maxLength={80} defaultValue={guest} placeholder="Tên của bạn" className={inputCls} />
      <textarea name="message" required maxLength={500} rows={3} placeholder="Lời chúc gửi đến cô dâu chú rể" className={inputCls} />
      <FormError error={error} />
      <button className={buttonCls} disabled={status === 'sending'}>
        <Send className="size-4" /> {status === 'sending' ? 'Đang gửi…' : 'Gửi lời chúc'}
      </button>
      {status === 'done' && <p className="font-sans text-sm text-green-800">Cảm ơn bạn đã gửi lời chúc!</p>}
    </form>
  )
}

function RsvpForm({ c }: { c: Content }) {
  const { status, error, onSubmit } = useForm((f) =>
    api('/rsvps', { method: 'POST', body: JSON.stringify({ ...f, attending: f.attending === 'yes', guests: Number(f.guests) }) }),
  )
  if (status === 'done')
    return <p className="py-6 text-center text-xl">Cảm ơn bạn! {couple(c)[0].name} và {couple(c)[1].name} đã nhận được xác nhận.</p>
  const radio = 'flex flex-1 cursor-pointer items-center gap-2 rounded-xl border border-wine/20 bg-white px-3 py-2.5 has-checked:border-wine has-checked:bg-wine/10'
  return (
    <form onSubmit={onSubmit} className="space-y-3 font-sans text-sm">
      <input name="name" required maxLength={80} defaultValue={guest} placeholder="Họ và tên" className={inputCls} />
      <div className="flex gap-2">
        <label className={radio}>
          <input type="radio" name="attending" value="yes" defaultChecked className="accent-wine" /> Sẽ tham dự
        </label>
        <label className={radio}>
          <input type="radio" name="attending" value="no" className="accent-wine" /> Rất tiếc, không thể
        </label>
      </div>
      <div className="flex gap-2">
        <select name="guests" aria-label="Số người tham dự" className={inputCls}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n} người
            </option>
          ))}
        </select>
        <select name="side" aria-label="Bạn là khách của" defaultValue={brideSide ? 'bride' : 'groom'} className={inputCls}>
          <option value="groom">Khách nhà trai</option>
          <option value="bride">Khách nhà gái</option>
        </select>
      </div>
      <textarea name="message" maxLength={500} rows={2} placeholder="Lời nhắn (không bắt buộc)" className={inputCls} />
      <FormError error={error} />
      <button className={`${buttonCls} w-full`} disabled={status === 'sending'}>
        {status === 'sending' ? 'Đang gửi…' : 'Gửi xác nhận'}
      </button>
    </form>
  )
}

function GiftCard({ gift }: { gift: GiftAccount }) {
  const [copied, setCopied] = useState(false)
  const copy = () =>
    navigator.clipboard.writeText(gift.account).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  return (
    <div className="rounded-2xl bg-white/80 p-4 text-center shadow-sm">
      <p className="text-xl font-bold">{gift.label}</p>
      {gift.qr && <img src={gift.qr} alt={`Mã QR ${gift.label}`} className="mx-auto mt-3 w-44 rounded-lg" />}
      <p className="mt-2 text-lg">{gift.bank}</p>
      <p className="font-display text-2xl tracking-wider">{gift.account}</p>
      <p className="text-lg">{gift.holder}</p>
      <button onClick={copy} className={`${buttonCls} mt-3 !px-4 !py-2`}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Đã sao chép' : 'Sao chép số tài khoản'}
      </button>
    </div>
  )
}
