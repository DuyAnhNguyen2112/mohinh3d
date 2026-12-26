import { type CSSProperties, useEffect, useId, useRef, useState } from 'react'
import { PARTS } from '../content'
import { WebGLUnavailable } from '../../../core/viewer'
import { corridor, NoWebGL, placeCallout } from '../../../ui/Stage'
import { header, Show } from './show'
import { BRAKES, brakeBlock, configAt, CONFIGS, G } from '../physics/lift'
import { FACTS } from '../spec'
import './show.css'
import { airOf, type Moment, obey, pitchLimits, type Place, tonnes, type Tunnel, TUNNEL_START, verdict } from './story'

const vi = (n: number, digits = 0) => n.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

const PLACES: [Place, string][] = [['xuong', 'Trong xưởng'], ['ham', 'Hầm gió']]

interface SliderProps { label: string; unit: string; note: string; value: number; min: number; max: number; step: number; digits?: number; /** Mốc đỏ trên thanh, ví dụ góc thất tốc. */ mark?: number; /** Từ đây trở lên máy tính lái không cho tới, vẽ thành vùng gạch. */ ceiling?: number; onChange: (v: number) => void }
function Slider({ label, unit, note, value, min, max, step, digits = 0, mark, ceiling = max, onChange }: SliderProps) {
  const id = useId()
  const at = (v: number) => `${((v - min) / (max - min)) * 100}%`
  return (
    <div className="knob">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{vi(value, digits)}<small> {unit}</small></output>
      <div className="track">
        {mark !== undefined && mark > min && mark < max && <i style={{ left: at(mark) }} />}
        {ceiling < max && <b style={{ left: at(ceiling) }} />}
        <input id={id} type="range" min={min} max={max} step={step} value={value} aria-describedby={`${id}n`} style={{ '--fill': at(value) } as CSSProperties} onChange={(e) => onChange(+e.target.value)} />
      </div>
      <p id={`${id}n`}>{note}</p>
    </div>
  )
}

interface Option { name: string; note: string }
/** Một ô gọn chỉ hiện lựa chọn đang dùng; bấm vào mới sổ ra các lựa chọn khác. */
function Choice({ label, reading, locked = false, options, value, onChange }: { label: string; reading: string; locked?: boolean; options: Option[]; value: number; onChange: (v: number) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    // Nghe trước mọi nơi khác, để Esc chỉ đóng danh sách chứ không lùi máy quay.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus() } }
    addEventListener('pointerdown', away, true)
    addEventListener('keydown', key, true)
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', key, true) }
  }, [open])
  return (
    <div className="choice" ref={box} role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} title={locked ? 'Đang khóa' : undefined}>{reading}{locked && <svg className="locked" viewBox="0 0 12 14" role="img" aria-label="đang khóa"><path d="M3 6V4a3 3 0 016 0v2M1 6h10v7H1z" /></svg>}<svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 6.5l5-5 5 5" /></svg></button>
      {open && (
        <div className="options">
          {options.map((o, i) => (
            <button key={o.name} type="button" aria-pressed={value === i} onClick={() => { onChange(i); setOpen(false) }}><b>{o.name}</b><small>{o.note}</small></button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Thước so lực nâng với trọng tải: vạch đứng là trọng tải, thanh chạy qua vạch thì cánh đỡ được máy bay. */
function Scale({ m, tunnel }: { m: Moment; tunnel: Tunnel }) {
  const ratio = m.lift / (m.mass * G)
  const now = verdict(tunnel, m)
  return (
    <div className="scale" data-flying={ratio >= 0.995} data-bad={now.bad} style={{ '--lift': `${Math.min(1.5, Math.max(0, ratio)) / 1.5}` } as CSSProperties}>
      <p><span>Lực nâng</span> <strong>{vi(tonnes(m.lift))}</strong> tấn</p>
      <div><i /><b /></div>
      <p role="status">{now.text}</p>
    </div>
  )
}

/**
 * Bảng đèn LDG GEAR của A320: mỗi càng một ô, chữ UNLK đỏ khi càng chưa khóa ở vị trí đã chọn,
 * tam giác xanh khi càng đã thả và khóa. Thu xong và khóa thì cả ô tắt.
 */
function GearPanel({ down, gear }: { down: boolean; gear: number }) {
  const [out, home] = [gear > 0.999, gear < 0.001]
  const moving = down ? !out : !home
  return (
    <div className="gear">
      <h2>LDG GEAR</h2>
      <div>{['Trái', 'Mũi', 'Phải'].map((name) => (
        <div key={name}>
          <span className="unlk" data-on={moving}>UNLK</span>
          <span className="lock" data-on={out}><svg viewBox="0 0 20 14" aria-hidden="true"><path d="M2 2h16l-8 10z" /></svg></span>
          <small>{name}</small>
        </div>
      ))}</div>
      <p role="status">{moving ? 'Chưa khóa' : out ? 'Đã thả và khóa' : 'Đã thu và khóa'}</p>
    </div>
  )
}

const BRAKE_OPTIONS: Option[] = BRAKES.map((name, i) => ({
  name: i ? name : 'Thu',
  note: i === 0 ? 'Cụp sát lưng cánh' : i === 3 ? 'Bung cả 5 tấm khi chạm đất' : `Tấm 2: ${(FACTS.brakeInner.value * i) / 2}°, tấm 3 và 4: ${(FACTS.brakeOuter.value * i) / 2}°`,
}))
const flapOptions = (cas: number): Option[] => CONFIGS.map((c, i) => {
  const now = configAt(i, cas)
  return { name: c.lever, note: i ? `Trước ${now.slat}°, sau ${now.flap}°, tối đa ${now.vfe} kt` : 'Cánh thu gọn' }
})

export default function AirlinerPage() {
  const host = useRef<HTMLDivElement>(null)
  const show = useRef<Show>(null)
  const callout = useRef<HTMLDivElement>(null)
  const [m, setM] = useState<Moment | null>(null)
  const [place, setPlace] = useState<Place>('xuong')
  const [apart, setApart] = useState(false)
  const [tunnel, setTunnel] = useState<Tunnel>(TUNNEL_START)
  const [active, setActive] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const foot = useRef<HTMLDivElement>(null)
  /** Trên điện thoại, bảng thanh chỉnh chỉ mở khi cần. */
  const [sheet, setSheet] = useState(false)
  /** Cả bảng chỉnh trượt xuống dưới mép màn hình, chỉ còn mô hình trong hầm gió. */
  const [tucked, setTucked] = useState(false)

  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let s: Show
    try {
      s = new Show(host.current!)
    } catch (e) {
      if (!(e instanceof WebGLUnavailable)) throw e
      setFailed(true)
      return
    }
    show.current = s
    s.onMoment = setM
    s.onActive = setActive
    s.onPick = () => setOpen(null)
    // Màn hình nhỏ: đang xem gần một bộ phận thì gập bảng thanh chỉnh lại cho rộng chỗ.
    s.onFocus = (id) => { setFocus(id); if (id) setSheet(false) }
    s.onCallout = (p) => { if (callout.current) placeCallout(callout.current, p, ...(callout.current.dataset.open === 'true' ? [] : [header(innerWidth), s.covered] as const)) }
    s.reaching = corridor(callout)
    void import('./flow-data').then(async ({ default: text }) => {
      const packed = new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))])
      const file = await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      if (show.current !== s) return
      s.addWind(file)
    })
    return () => { show.current = null; s.dispose() }
  }, [])
  useEffect(() => show.current?.setTunnel(tunnel), [tunnel])
  useEffect(() => show.current?.go(place), [place])
  useEffect(() => show.current?.apart(apart), [apart])
  useEffect(() => {
    show.current?.hold(open !== null)
    const close = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; if (open) setOpen(null); else show.current?.overview() }
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [open])

  const go = (to: Place) => {
    if (to === place) return
    setOpen(null)
    // Vào hầm gió thì ráp máy bay lại, vì gió chỉ có nghĩa khi máy bay còn nguyên.
    setApart(false)
    setPlace(to)
  }
  const toggle = () => { setOpen(null); setApart(!apart) }
  const night = (m?.lights ?? 1) < 0.35
  const desk = m && place === 'ham' && night
  useEffect(() => {
    const el = foot.current
    if (!el) return
    const watch = new ResizeObserver(() => show.current?.setFooter(desk && tucked ? 0 : el.offsetHeight))
    watch.observe(el)
    return () => watch.disconnect()
  }, [desk, tucked])
  const part = PARTS.find((p) => p.id === active)
  const set = (more: Partial<Tunnel>) => setTunnel((t) => obey({ ...t, ...more }))
  const pitch = pitchLimits(tunnel)
  const block = brakeBlock(tunnel.brake, tunnel.lever, tunnel.alpha)
  const takeApart = <button type="button" className="take" aria-pressed={apart} onClick={toggle}>{apart ? 'Ráp lại' : 'Tháo rời toàn bộ'}</button>
  const back = focus && <button type="button" className="back" onClick={() => { setOpen(null); show.current?.overview() }}>Về toàn cảnh</button>
  if (failed) return <NoWebGL />
  return (
    <main data-night={night} data-place={place} className="show">
      <div className="set" ref={host}>
        {part && (
          <div key={part.id} ref={callout} className="callout" data-open={open === part.id}>
            <i />
            <div className="card">
              <h2>{part.name} <span lang="en">{part.english}</span></h2>
              <p>{open === part.id ? part.brief : part.hint}</p>
              <div className="card-more" inert={open !== part.id}><div>{part.detail.map((d) => <p key={d}>{d}</p>)}</div></div>
              <button type="button" aria-expanded={open === part.id} onClick={() => setOpen(open === part.id ? null : part.id)}>{open === part.id ? 'Thu gọn' : 'Xem thêm'}</button>
            </div>
          </div>
        )}
      </div>
      <header>
        <a href="#">Tất cả máy</a>
        <h1>Airbus A320neo</h1>
        <nav aria-label="Nơi xem">{PLACES.map(([id, name]) => <button key={id} type="button" aria-current={place === id} onClick={() => go(id)}>{name}</button>)}</nav>
      </header>
      {desk ? (
        <aside className="desk" ref={foot} key="ham" data-sheet={sheet} data-tucked={tucked}>
          <button type="button" className="tuck" aria-expanded={!tucked} aria-label={tucked ? 'Hiện bảng thông số' : 'Ẩn bảng thông số'} title={tucked ? 'Hiện bảng thông số' : 'Ẩn bảng thông số'} onClick={() => setTucked(!tucked)}><svg viewBox="0 0 16 9" aria-hidden="true"><path d="M1 1l7 7 7-7" /></svg></button>
          {back}
          <div className="board" inert={tucked}>
            <div className="lift">
              <Scale m={m} tunnel={tunnel} />
              {takeApart}
              <button type="button" className="more" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>{sheet ? 'Thu gọn' : 'Chỉnh thông số'}</button>
            </div>
            <Slider label="Tốc độ gió" unit="knot" min={0} max={480} step={1} value={tunnel.speed} note={`Đồng hồ ${vi(m.cas)}, Mach ${vi(m.mach, 2)}`} onChange={(speed) => set({ speed })} />
            <Slider label="Độ cao" unit="ft" min={0} max={FACTS.ceiling.value} step={100} value={tunnel.altitude} note={`Áp suất ${vi(m.pressure)} hPa`} onChange={(altitude) => set({ altitude })} />
            <Slider label="Nhiệt độ" unit="°C" min={-75} max={50} step={1} value={Math.round(airOf(tunnel).temp)} note={`Mật độ khí ${vi(m.rho, 3)} kg/m³`} onChange={(temp) => set({ warmer: temp - airOf({ ...tunnel, warmer: 0 }).temp })} />
            <Slider label="Góc mũi" unit="°" min={pitch.low} max={pitch.full} ceiling={pitch.high} step={0.1} digits={1} mark={m.stall} value={tunnel.alpha} note={`Thất tốc ${vi(m.stall, 1)}°, tối đa ${vi(pitch.high, pitch.high % 1 ? 1 : 0)}°`} onChange={(alpha) => set({ alpha })} />
            <Slider label="Trọng tải" unit="tấn" min={41} max={FACTS.mtow.value / 1000} step={1} value={tunnel.mass} note={`Tối đa ${vi(FACTS.mtow.value / 1000)}, hạ cánh ${vi(FACTS.mlw.value / 1000, 1)}`} onChange={(mass) => set({ mass })} />
            <div className="pair">
              <Choice label="Cánh tà" reading={CONFIGS[tunnel.lever]!.lever} options={flapOptions(m.cas)} value={tunnel.lever} onChange={(lever) => set({ lever })} />
              <Choice label="Tấm cản" reading={BRAKE_OPTIONS[tunnel.brake]!.name} locked={Boolean(block)} options={BRAKE_OPTIONS} value={tunnel.brake} onChange={(brake) => set({ brake })} />
            </div>
            <div className="switches">
              <button type="button" className="lever" onClick={() => set({ gear: !tunnel.gear })}>{tunnel.gear ? 'Thu càng' : 'Thả càng'}</button>
              <GearPanel down={tunnel.gear} gear={m.gear} />
              <button type="button" className="fan" role="switch" aria-checked={tunnel.wind} onClick={() => set({ wind: !tunnel.wind })}><span>Luồng gió</span><i /><b>{tunnel.wind ? 'Bật' : 'Tắt'}</b></button>
            </div>
            <p className="honest">Lực nâng = ½ × mật độ {vi(m.rho, 3)} × (tốc độ {vi(m.speed)} m/s)² × cánh {vi(FACTS.wingArea.value, 1)} m² × hệ số nâng {vi(m.cl, 2)}. Số ước tính, vệt gió là minh họa. <a href="#nguon">Nguồn số liệu</a></p>
          </div>
        </aside>
      ) : (
        <div className="foot" ref={foot} key="xuong">
          {place === 'xuong' && <div className="centre">{takeApart}{back}</div>}
          <p className="honest">Mô hình học tập, không liên kết với Airbus hay Vietnam Airlines. <a href="#nguon">Nguồn số liệu</a></p>
        </div>
      )}
    </main>
  )
}
