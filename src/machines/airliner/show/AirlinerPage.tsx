import { type CSSProperties, useEffect, useId, useRef, useState } from 'react'
import { PARTS } from '../content'
import { WebGLUnavailable } from '../../../core/viewer'
import { corridor, NoWebGL, placeCallout } from '../../../ui/Stage'
import { header, Show } from './show'
import { BRAKES, brakeBlock, configAt, CONFIGS, G, KNOT } from '../physics/lift'
import { type Controls, CONTROLS_START, EMPTY, FAST, FLIGHT_START, fuelRoom, MAX_PAYLOAD, reach, TANKS } from '../physics/flight'
import { FACTS } from '../spec'
import './show.css'
import { BOOST, FORCES } from './air'
import { airOf, airVerdict, type Moment, MOVE_TIME, MOVES, obey, pitchLimits, type Place, tonnes, type Tunnel, TUNNEL_START, verdict } from './story'

const vi = (n: number, digits = 0) => n.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

const PLACES: [Place, string][] = [['xuong', 'Trong xưởng'], ['ham', 'Hầm gió'], ['bay', 'Bay thử']]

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

type Air = NonNullable<Moment['air']>
/** Thước tốc độ: từ mức thất tốc tới mức nhanh nhất cho phép, vạch trắng là tốc độ đang bay. */
function Speed({ air, controls, move }: { air: Air; controls: Controls; move: number }) {
  const { flight, now } = air
  const said = airVerdict(controls, air)
  const [low, high] = [now.stall * 0.9, Math.max(now.fastest, now.slowest) * 1.03]
  const at = (v: number) => `${Math.min(100, Math.max(0, ((v - low) / (high - low)) * 100))}%`
  const spare = Math.round((flight.speed - now.stall) / KNOT)
  return (
    <div className="scale speed" data-bad={said.bad}>
      <p><strong>{vi(flight.speed / KNOT)}</strong> knot, Mach {vi(now.mach, 2)}</p>
      <div style={{ '--stall': at(now.stall), '--slow': at(now.slowest), '--fast': at(now.fastest) } as CSSProperties}><b style={{ left: at(flight.speed) }} /></div>
      <p>{spare > 0 ? `Cách thất tốc ${vi(spare)} knot` : 'Đã chạm mức thất tốc'}</p>
      <p role="status">{move && !said.bad ? MOVES[move]!.text : said.text}</p>
    </div>
  )
}
const FORCE_NAMES = { lift: 'Lực nâng', weight: 'Trọng lượng', thrust: 'Lực đẩy', drag: 'Lực cản' }
const clock = (hours: number) => { const all = Math.floor(hours * 60); return `${Math.floor(all / 60)} giờ ${String(all % 60).padStart(2, '0')} phút` }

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
  const [controls, setControls] = useState<Controls>(CONTROLS_START)
  const [move, setMove] = useState({ id: 0 })
  const arrows = useRef<HTMLDivElement>(null)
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
    // Chữ của bốn mũi tên lực đi theo đầu mũi tên trên từng khung hình, nên ghi thẳng vào trang.
    s.onForces = (tips, shown) => {
      const box = arrows.current
      if (!box) return
      const [w, h] = [box.clientWidth, box.clientHeight]
      // Bảng mở rộng trên màn hình thấp chỉ chừa một dải hẹp, chữ sẽ đè lên nhau.
      box.style.opacity = String(h - s.covered - header(w) < 150 ? 0 : shown)
      tips.forEach((tip, i) => {
        const el = box.children[i] as HTMLElement
        const [ew, eh] = [el.offsetWidth, el.offsetHeight]
        // Màn hình hẹp không còn chỗ trước mũi và sau đuôi, nên hai chữ nằm dưới mũi tên của chúng.
        const [sx, sy] = [[-0.5, -1], ...(w > 700 ? [[0.12, -0.5], [-1, -0.5], [0, -0.5]] : [[-0.5, 0], [-0.5, 0.5], [-0.5, 0.5]])][i]!
        const x = Math.min(w - ew - 8, Math.max(8, tip.x + sx! * ew))
        const y = Math.min(h - s.covered - eh - 30, Math.max(header(w), tip.y + sy! * eh))
        el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
      })
    }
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
  useEffect(() => show.current?.setControls(controls), [controls])
  useEffect(() => {
    show.current?.steer(move.id)
    if (!move.id) return
    const done = setTimeout(() => setMove({ id: 0 }), MOVE_TIME * 1000)
    return () => clearTimeout(done)
  }, [move])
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
    // Vào hầm gió hay ra trời thì ráp máy bay lại, vì gió chỉ có nghĩa khi máy bay còn nguyên.
    setApart(false)
    setMove({ id: 0 })
    setPlace(to)
  }
  const toggle = () => { setOpen(null); setApart(!apart) }
  const night = (m?.lights ?? 1) < 0.35 && (m?.sky ?? 0) < 0.4
  const air = place === 'bay' && m && m.sky > 0.55 ? m.air : null
  const desk = air ? 'bay' : m && place === 'ham' && night ? 'ham' : null
  useEffect(() => {
    const el = foot.current
    if (!el) return
    const watch = new ResizeObserver(() => show.current?.setFooter(desk && tucked ? 0 : el.offsetHeight))
    watch.observe(el)
    return () => watch.disconnect()
  }, [desk, tucked])
  const part = PARTS.find((p) => p.id === active)
  const set = (more: Partial<Tunnel>) => setTunnel((t) => obey({ ...t, ...more }))
  const steerBy = (more: Partial<Controls>) => setControls((c) => ({ ...c, ...more }))
  const fuel = air?.flight.fuel ?? FLIGHT_START.fuel
  const room = fuelRoom(controls.payload)
  const load = (payload: number) => { steerBy({ payload }); if (fuel > fuelRoom(payload)) show.current?.refuel(fuelRoom(payload)) }
  const left = air && reach(air.flight, air.now)
  const pitch = pitchLimits(tunnel)
  const block = brakeBlock(tunnel.brake, tunnel.lever, tunnel.alpha)
  const takeApart = <button type="button" className="take" aria-pressed={apart} onClick={toggle}>{apart ? 'Ráp lại' : 'Tháo rời toàn bộ'}</button>
  const back = focus && <button type="button" className="back" onClick={() => { setOpen(null); show.current?.overview() }}>Về toàn cảnh</button>
  const tuck = <button type="button" className="tuck" aria-expanded={!tucked} aria-label={tucked ? 'Hiện bảng thông số' : 'Ẩn bảng thông số'} title={tucked ? 'Hiện bảng thông số' : 'Ẩn bảng thông số'} onClick={() => setTucked(!tucked)}><svg viewBox="0 0 16 9" aria-hidden="true"><path d="M1 1l7 7 7-7" /></svg></button>
  const more = <button type="button" className="more" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>{sheet ? 'Thu gọn' : 'Chỉnh thông số'}</button>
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
        <div className="forces" ref={arrows} hidden={place !== 'bay'}>
          {FORCES.map((id) => <p key={id} data-hidden={!air || (id === 'thrust' && air.now.thrust <= 0)}>{FORCE_NAMES[id]} <b>{vi(tonnes(air ? air.now[id === 'lift' ? 'weight' : id] : 0), id === 'thrust' || id === 'drag' ? 1 : 0)}</b> tấn</p>)}
        </div>
      </div>
      <header>
        <a href="#">Tất cả máy</a>
        <h1>Airbus A320neo</h1>
        <nav aria-label="Nơi xem">{PLACES.map(([id, name]) => <button key={id} type="button" aria-current={place === id} onClick={() => go(id)}>{name}</button>)}</nav>
      </header>
      {air ? (
        <aside className="desk" ref={foot} key="bay" data-sheet={sheet} data-tucked={tucked}>
          {tuck}
          <div className="board" inert={tucked}>
            <div className="lift">
              <Speed air={air} controls={controls} move={move.id} />
              {more}
            </div>
            <Slider label="Tay ga" unit="%" min={0} max={100} step={1} value={controls.throttle} note={`Hai động cơ đẩy ${vi(air.now.thrust / 1000)} kN`} onChange={(throttle) => steerBy({ throttle })} />
            <Slider label="Độ cao" unit="ft" min={1000} max={FACTS.ceiling.value} step={100} value={controls.altitude} note={`Đang ở ${vi(Math.round(air.flight.altitude / 10) * 10)} ft`} onChange={(altitude) => steerBy({ altitude })} />
            <dl className="burn">
              <div><dt>Tiêu hao</dt><dd>{vi(Math.round(air.now.burn / 10) * 10)} kg/giờ</dd></div>
              <div><dt>Thời gian</dt><dd>{left && left.hours > 0 ? clock(left.hours) : 'Hết'}</dd></div>
              <div><dt>Tầm bay</dt><dd>{vi(Math.round((left?.km ?? 0) / 10) * 10)} km</dd></div>
            </dl>
            <Slider label="Nhiên liệu" unit="tấn" min={0} max={TANKS} step={0.1} digits={1} ceiling={room} value={fuel} note={room < TANKS ? `Đổ được tối đa ${vi(room, 1)}` : `Đầy thùng là ${vi(TANKS, 1)}`} onChange={(to) => show.current?.refuel(Math.min(to, room))} />
            <Slider label="Khách, hàng" unit="tấn" min={0} max={MAX_PAYLOAD} step={1} value={controls.payload} note={`Tổng ${vi(EMPTY + controls.payload + fuel, 1)}, tối đa ${vi(FACTS.mtow.value / 1000)}`} onChange={load} />
            <div className="pair">
              <Choice label="Cánh tà" reading={CONFIGS[controls.lever]!.lever} options={flapOptions(air.now.cas)} value={controls.lever} onChange={(lever) => steerBy({ lever })} />
              <Choice label="Cánh lái" reading={MOVES[move.id]!.name} options={MOVES} value={move.id} onChange={(id) => setMove({ id })} />
            </div>
            <div className="switches">
              <button type="button" className="lever" onClick={() => steerBy({ gear: !controls.gear })}>{controls.gear ? 'Thu càng' : 'Thả càng'}</button>
              <GearPanel down={controls.gear} gear={m!.gear} />
              <button type="button" className="fan" role="switch" aria-checked={controls.fast} onClick={() => steerBy({ fast: !controls.fast })}><span>Tua {FAST} lần</span><i /><b>{controls.fast ? 'Bật' : 'Tắt'}</b></button>
            </div>
            <p className="honest">Mũi tên lực đẩy và lực cản vẽ to gấp {BOOST} lần cho dễ thấy. Số ước tính theo công thức rút gọn; độ nghiêng khi lái là minh họa. <a href="#nguon">Nguồn số liệu</a></p>
          </div>
        </aside>
      ) : m && desk ? (
        <aside className="desk" ref={foot} key="ham" data-sheet={sheet} data-tucked={tucked}>
          {tuck}
          {back}
          <div className="board" inert={tucked}>
            <div className="lift">
              <Scale m={m} tunnel={tunnel} />
              {takeApart}
              {more}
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
