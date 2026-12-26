import { alphaFor, brakeBlock, calibrated, configAt, density, dumped, flapEffect, G, KNOT, liftAt, liftForce, slowCut, soundSpeed, spoilerAngles, stallSpeed, standardAir } from '../physics/lift'
import type { Aloft, Controls, Flight } from '../physics/flight'
import { FACTS } from '../spec'

/** Ba nơi xem máy bay: xưởng sáng, hầm gió tối và bầu trời. */
export type Place = 'xuong' | 'ham' | 'bay'
/** Thông số người xem tự chỉnh: tốc độ gió (kt), góc mũi (độ), nấc FLAPS, khối lượng (tấn), độ cao (ft), độ lệch nhiệt độ so với khí quyển chuẩn (°C), nấc tấm cản, quạt gió bật hay tắt. */
export interface Tunnel { speed: number; alpha: number; lever: number; mass: number; altitude: number; warmer: number; gear: boolean; brake: number; wind: boolean }
/** Bản đang chạy dần tới thông số đã chọn. Cánh tà tính bằng độ vì chúng đi qua các góc ở giữa hai nấc. */
export interface Live { speed: number; alpha: number; mass: number; altitude: number; warmer: number; slat: number; flap: number; clMax: number; s1: number; s2: number; s3: number; s4: number; s5: number }
/** Không khí ở độ cao đang chọn. */
export const airOf = ({ altitude, warmer }: { altitude: number; warmer: number }) => { const a = standardAir(altitude); return { pressure: a.pressure, temp: a.temp + warmer } }
const casOf = (t: Tunnel) => { const a = airOf(t); return calibrated(t.speed, a.pressure, a.temp) }
export function settled(t: Tunnel): Live {
  const { slat, flap, clMax } = configAt(t.lever, casOf(t))
  const [s1, s2, s3, s4, s5] = spoilerAngles(t.brake, brakeBlock(t.brake, t.lever, t.alpha))
  return { speed: t.wind ? t.speed : 0, alpha: t.alpha, mass: t.mass, altitude: t.altitude, warmer: t.warmer, slat, flap, clMax, s1, s2, s3, s4, s5 }
}

export interface Moment {
  body: number; wing: number; engine: number
  /** Độ xòe của cánh tà, tấm cản, cánh cong khi cánh đã tháo ra. */
  spread: number
  /** Phần đường gió được vẽ, 0 tới 1. */
  density: number
  /** Làm nổi các đường quấn quanh xoáy đầu cánh, 0 tới 1. */
  tip: number
  /** Số dãy đèn xưởng còn sáng, 0 tới 1. */
  lights: number
  pitch: number; alpha: number; gear: number
  /** Góc cánh tà trước và sau (độ); `spill` là mức cánh tà làm lệch gió, 0 tới 1. */
  slat: number; flap: number; spill: number
  /** Góc năm tấm cản mỗi bên (độ) và phần lực nâng chúng phá, 0 tới 1. */
  spoilers: number[]; dump: number
  /** Không khí: mật độ (kg/m³), số Mach, tốc độ đồng hồ (kt), áp suất (hPa), nhiệt độ (°C). */
  rho: number; mach: number; cas: number; pressure: number; temp: number
  /** Hệ số nâng, góc thất tốc (độ) và mức gió đã tách khỏi cánh, 0 tới 1. */
  cl: number; stall: number; separated: number
  /** Tốc độ gió qua máy bay, m/s. */
  speed: number
  /** Khối lượng máy bay (kg) và lực nâng (N) để so với nhau. */
  mass: number; lift: number
  /** Góc các cánh lái, độ; chiều dương như trong rig.ts. */
  elevator: number; aileron: number; rudder: number
  /** Thân nghiêng và quay mũi khi bay, độ; dương là sang trái. */
  bank: number; yaw: number
  /** 0 là chưa ra trời, 1 là đang bay thử. */
  sky: number
  air: { flight: Flight; now: Aloft } | null
  jet: number
  camera: { target: [number, number, number]; distance: number; azimuth: number; elevation: number }
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
const ramp = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Góc máy quay. Phương vị 0 là nhìn thẳng vào mũi, 90 là nhìn từ bên trái, 180 là từ sau đuôi. */
export type Shot = Moment['camera']
const HALL: Shot = { target: [18.6, 0.9, 0], distance: 57, azimuth: 41, elevation: 7 }
const HALL_APART: Shot = { target: [18.6, 1.6, 0], distance: 82, azimuth: 50, elevation: 24 }
const TUNNEL: Shot = { target: [18.6, 0.6, 0], distance: 58, azimuth: 46, elevation: 12 }
const TUNNEL_APART: Shot = { target: [18.6, 1.4, 0], distance: 80, azimuth: 48, elevation: 17 }
/** Nhìn từ phía sau khi thử cánh lái, vì cả ba cánh lái đều nằm ở mép sau. */
const SKY_BEHIND: Shot = { target: [20, -0.6, 0], distance: 84, azimuth: 128, elevation: 24 }
const SKY: Shot = { target: [18.6, 0.2, 0], distance: 80, azimuth: 58, elevation: 9 }
export const between = (a: Shot, b: Shot, k: number): Shot => ({
  target: [0, 1, 2].map((n) => mix(a.target[n]!, b.target[n]!, k)) as Shot['target'],
  distance: Math.exp(mix(Math.log(a.distance), Math.log(b.distance), k)),
  azimuth: mix(a.azimuth, b.azimuth, k), elevation: mix(a.elevation, b.elevation, k),
})

/**
 * Mọi thứ trong cảnh. `inside` đi từ 0 (trong xưởng) tới 1 (trong hầm gió), `apart` từ 0 (ráp liền) tới 1 (tháo hết),
 * `gear` là mức thả càng. Hàm thuần: cùng đầu vào thì ra đúng một cảnh.
 */
export function momentAt(inside: number, apart: number, gear: number, t: Live): Moment {
  // Đèn xưởng tắt trước, rồi gió mới nổi lên.
  const free = ramp(inside, 0.3, 1)
  const [alpha, slat, flap, speed] = [t.alpha * free, t.slat * free, t.flap * free, t.speed * KNOT * free]
  const open = ramp(apart, 0, 1)
  const { pressure, temp } = airOf(t)
  const rho = density(pressure, temp)
  const mach = speed / soundSpeed(temp)
  const spoilers = [t.s1, t.s2, t.s3, t.s4, t.s5].map((s) => s * free)
  const dump = dumped(spoilers)
  const air = liftAt(alpha, flap, t.clMax, mach, dump)
  return {
    // Thân tách trước một nhịp, rồi tới cánh, động cơ và các mảnh nhỏ trên cánh.
    body: ramp(apart, 0, 0.8), wing: ramp(apart, 0.1, 0.9), engine: ramp(apart, 0.2, 1), spread: ramp(apart, 0.2, 1),
    density: 0.75, tip: 0,
    lights: 1 - clamp(inside / 0.35),
    pitch: alpha, alpha, slat, flap, spill: flapEffect(flap), spoilers, dump, speed,
    rho, mach, cas: calibrated(speed / KNOT, pressure, temp), pressure, temp,
    cl: air.cl, stall: air.stall, separated: air.separated * free,
    gear: mix(1, gear, free), mass: mix(FACTS.mtow.value, t.mass * 1000, free), lift: liftForce(rho, speed, air.cl),
    elevator: 0, aileron: 0, rudder: 0, bank: 0, yaw: 0, sky: 0, air: null, jet: free * (1 - open) * clamp(speed / 40),
    camera: between(between(HALL, HALL_APART, open), between(TUNNEL, TUNNEL_APART, open), ease(clamp(inside))),
  }
}

/** Các động tác lái để thử. Mỗi động tác làm máy bay lệch đi rồi tự trở về. */
export const MOVES = [
  { name: 'Giữ thẳng', note: 'Cánh lái ở giữa', text: '' },
  { name: 'Nghiêng trái', note: 'Cánh liệng: trái hất lên, phải cụp xuống', text: 'Cánh liệng trái hất lên, phải cụp xuống: cánh trái chìm' },
  { name: 'Nghiêng phải', note: 'Cánh liệng: phải hất lên, trái cụp xuống', text: 'Cánh liệng phải hất lên, trái cụp xuống: cánh phải chìm' },
  { name: 'Ngóc mũi', note: 'Bánh lái độ cao hất lên', text: 'Bánh lái độ cao hất lên: gió ấn đuôi xuống, mũi ngóc lên' },
  { name: 'Chúi mũi', note: 'Bánh lái độ cao cụp xuống', text: 'Bánh lái độ cao cụp xuống: gió nâng đuôi lên, mũi chúi xuống' },
  { name: 'Quay trái', note: 'Bánh lái hướng lệch trái', text: 'Bánh lái hướng lệch trái: gió đẩy đuôi sang phải, mũi quay sang trái' },
  { name: 'Quay phải', note: 'Bánh lái hướng lệch phải', text: 'Bánh lái hướng lệch phải: gió đẩy đuôi sang trái, mũi quay sang phải' },
]
/** Bộ phận chuyển động trong từng động tác, để tô sáng. */
export const MOVE_PARTS = [null, 'ailerons', 'ailerons', 'elevators', 'elevators', 'rudder', 'rudder'] as const
/** Máy quay mất chừng này giây để vòng ra sau, rồi cánh lái mới động. */
const LOOK = 1.2
export const MOVE_TIME = 8.2
/** Thân và cánh lái ở giây thứ `t` của động tác. Biên độ chọn cho dễ nhìn, không phải số đo. */
export function steer(move: number, t: number) {
  const still = { bank: 0, nose: 0, yaw: 0, aileron: 0, elevator: 0, rudder: 0 }
  if (!move || t < LOOK || t >= MOVE_TIME) return still
  t -= LOOK
  const lean = ramp(t, 0.5, 2.6) * (1 - ramp(t, 4.4, 6.6))
  // Muốn lệch đi thì đánh lái một chiều, muốn trở về thì đánh chiều ngược lại.
  const push = ramp(t, 0, 0.5) * (1 - ramp(t, 2, 2.8)) - ramp(t, 4.1, 4.6) * (1 - ramp(t, 6, 6.8))
  const side = move % 2 ? 1 : -1
  if (move <= 2) return { ...still, bank: 28 * side * lean, aileron: 22 * side * push }
  if (move <= 4) return { ...still, nose: 7 * side * lean, elevator: 18 * side * push }
  return { ...still, yaw: 9 * side * lean, rudder: 20 * side * ramp(t, 0, 0.6) * (1 - ramp(t, 4.2, 5.2)) }
}
/** Trạng thái cánh tà và càng lúc bay thử; chúng chạy từ từ nên không nằm trong `Controls`. */
export interface Wings { slat: number; flap: number; clMax: number; gear: number }
/** Đưa cảnh `m` ra ngoài trời. `sky` đi từ 0 tới 1; `behind` là mức máy quay đã vòng ra sau. */
export function takeToSky(m: Moment, sky: number, flight: Flight, now: Aloft, w: Wings, control: ReturnType<typeof steer>, behind = 0): Moment {
  if (sky <= 0) return m
  const k = ease(sky)
  const alpha = alphaFor(now.cl, w.flap, w.clMax, now.mach)
  const path = Math.asin(clamp(now.climb / Math.max(40, flight.speed), -0.3, 0.3)) * (180 / Math.PI)
  return {
    ...m, sky: k, air: { flight, now },
    alpha: alpha * k, pitch: mix(m.pitch, alpha + path + control.nose, k), slat: mix(m.slat, w.slat, k), flap: mix(m.flap, w.flap, k), gear: mix(m.gear, w.gear, k),
    elevator: control.elevator * k, aileron: control.aileron * k, rudder: control.rudder * k, bank: control.bank * k, yaw: control.yaw * k,
    jet: mix(m.jet, 0.15 + 0.85 * now.power, k), camera: between(m.camera, between(SKY, SKY_BEHIND, ease(behind)), k),
  }
}
/** Câu nhận xét khi bay thử. */
export function airVerdict(c: Controls, { flight, now }: { flight: Flight; now: Aloft }): { text: string; bad: boolean } {
  const n = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 0 })
  const conf = configAt(c.lever, now.cas)
  if (now.trouble === 'landed') return { text: flight.fuel > 0 ? 'Đã xuống sát mặt đất. Đẩy tay ga để bay lên' : 'Đã xuống sát mặt đất. Đổ thêm nhiên liệu để bay tiếp', bad: true }
  if (now.trouble === 'empty') return { text: `Hết nhiên liệu: máy bay lượn xuống, mỗi giây mất ${n(-now.climb)} m độ cao`, bad: true }
  if (now.cas > conf.vfe + 1) return { text: `Quá nhanh cho cánh tà nấc ${conf.name}: tối đa ${n(conf.vfe)} kt, đang ${n(now.cas)} kt`, bad: true }
  if (c.gear && now.cas > FACTS.vle.value + 1) return { text: `Quá nhanh khi thả càng: tối đa ${n(FACTS.vle.value)} kt, đang ${n(now.cas)} kt`, bad: true }
  if (now.trouble === 'thin') return { text: 'Không khí quá loãng so với khối lượng này, phải hạ thấp xuống', bad: true }
  if (now.trouble === 'sinking') return { text: 'Lực đẩy không đủ: máy bay hạ dần để khỏi thất tốc', bad: true }
  if (now.trouble === 'weak') return { text: 'Lực đẩy không đủ để leo lên. Đẩy thêm ga', bad: false }
  if (now.climb > 0.5) return { text: 'Đang leo: lực đẩy thừa đổi thành độ cao', bad: false }
  if (now.climb < -0.5) return { text: 'Đang hạ độ cao', bad: false }
  if (now.trouble === 'limited') return { text: 'Đã tới tốc độ tối đa, máy tính tự bớt lực đẩy', bad: false }
  const odd = now.thrust / now.drag - 1
  if (odd > 0.02) return { text: 'Lực đẩy lớn hơn lực cản: máy bay nhanh dần', bad: false }
  if (odd < -0.02) return { text: 'Lực cản lớn hơn lực đẩy: máy bay chậm dần', bad: false }
  return { text: 'Bốn lực cân bằng: máy bay bay đều', bad: false }
}

export const tonnes = (newton: number) => newton / G / 1000

/** Góc mũi máy tính lái cho phép: chúi nhất, ngóc nhất ở tốc độ đang thử, và ngóc nhất khi bay đủ nhanh. */
export function pitchLimits(t: Tunnel) {
  const cas = casOf(t)
  const full = t.lever === 4 ? FACTS.pitchMaxFull.value : FACTS.pitchMax.value
  return { low: FACTS.pitchMin.value, high: Math.round((full - slowCut(cas, stallSpeed(t.mass, configAt(t.lever, cas).clMax))) * 10) / 10, full }
}
/** Đổi tốc độ, cánh tà hay trọng tải có thể hạ giới hạn góc mũi; máy tính lái sẽ ấn mũi xuống theo. */
export const obey = (t: Tunnel): Tunnel => ({ ...t, alpha: Math.min(t.alpha, pitchLimits(t).high) })

const FRESH = { altitude: 0, warmer: 0, brake: 0, wind: true }
/** Lúc mới vào hầm gió: đang bay bằng, chọn sao cho lực nâng vừa đủ đỡ máy bay. */
export const TUNNEL_START: Tunnel = { ...FRESH, altitude: 35000, speed: 450, alpha: 1.7, lever: 0, mass: 72, gear: false }

/** Câu nhận xét về tình trạng đang thử. `bad` là vượt giới hạn hoặc mất lực nâng. */
export function verdict(t: Tunnel, m: Moment): { text: string; bad: boolean } {
  const n = (v: number, d = 0) => v.toLocaleString('vi-VN', { maximumFractionDigits: d })
  if (!t.wind) return { text: 'Đã tắt gió, cánh không có lực nâng', bad: false }
  const conf = configAt(t.lever, m.cas)
  const over = (what: string, limit: number) => ({ text: `${what} ${n(limit)} kt, đang ${n(m.cas)} kt`, bad: true })
  if (m.alpha > m.stall) return { text: `Thất tốc: mũi ngóc quá ${n(m.stall, 1)}°, gió tách khỏi cánh`, bad: true }
  if (m.cas > conf.vfe + 0.5) return over(`Quá nhanh cho FLAPS ${conf.name}: tối đa`, conf.vfe)
  if (t.gear && m.cas > FACTS.vle.value + 0.5) return over('Quá nhanh khi đang thả càng: tối đa', FACTS.vle.value)
  if (m.mach > FACTS.mmo.value + 0.002) return { text: `Quá giới hạn Mach ${n(FACTS.mmo.value, 2)}, đang ${n(m.mach, 2)}`, bad: true }
  if (m.cas > FACTS.vmo.value + 0.5) return over('Quá tốc độ tối đa', FACTS.vmo.value)
  if (m.lift < 0) return { text: 'Lực nâng âm: gió đang đè máy bay xuống', bad: true }
  return m.lift >= m.mass * G * 0.995 ? { text: 'Cánh đỡ được máy bay', bad: false } : { text: m.dump > 0.05 ? 'Tấm cản phá bớt lực nâng, máy bay chìm xuống' : 'Chưa đủ lực nâng, máy bay sẽ chìm xuống', bad: false }
}
