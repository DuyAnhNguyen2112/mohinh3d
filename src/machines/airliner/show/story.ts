import { brakeBlock, calibrated, configAt, density, dumped, flapEffect, G, KNOT, liftAt, liftForce, slowCut, soundSpeed, spoilerAngles, stallSpeed, standardAir } from '../physics/lift'
import { FACTS } from '../spec'

/** Hai nơi xem máy bay: xưởng sáng và hầm gió tối. */
export type Place = 'xuong' | 'ham'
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
  elevator: number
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
    elevator: 0, jet: free * (1 - open) * clamp(speed / 40),
    camera: between(between(HALL, HALL_APART, open), between(TUNNEL, TUNNEL_APART, open), ease(clamp(inside))),
  }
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
