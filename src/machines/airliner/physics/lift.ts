import { FACTS } from '../spec'
import { SPOILERS } from '../parts/wing'
import { liftCoefficient } from './flow'

/**
 * Lực nâng trong hầm gió: L = ½ ρ V² S CL. Mật độ lấy từ áp suất và nhiệt độ, CL lấy từ góc tấn, cánh tà và số Mach.
 * Độ dốc và phần cánh tà do mô hình xoáy tính; điểm thất tốc lấy theo tốc độ thất tốc của A320.
 */
const DEG = Math.PI / 180
const R_AIR = 287.05
const GAMMA = 1.4
const SEA = { pressure: 101325, density: 1.225, sound: 340.294 }
export const G = 9.81
export const KNOT = 1852 / 3600

/** Vị trí cần FLAPS. `slat` và `flap` là góc cánh tà trước, sau (độ); `vfe` là tốc độ tối đa được thả (kt). */
export interface Config { lever: string; name: string; slat: number; flap: number; vfe: number; clMax: number }
const conf = (lever: string, name: string, slat: number, flap: number, vfe: number, stall: number): Config => {
  // CL tối đa suy từ tốc độ thất tốc 1 g ở 78 tấn, mặt biển.
  const clMax = (2 * 78000 * 9.81) / (SEA.density * (stall * KNOT) ** 2 * FACTS.wingArea.value)
  return { lever, name, slat, flap, vfe, clMax }
}
/** Góc và VFE: bảng của EASA cho A320 động cơ PW. Tốc độ thất tốc: nguồn thứ cấp, ước tính. */
export const CONFIGS = [
  conf('0', '0', 0, 0, Infinity, FACTS.stall0.value),
  conf('1', '1+F', 18, 10, FACTS.vfe1F.value, FACTS.stall1F.value),
  conf('2', '2', 22, 15, FACTS.vfe2.value, FACTS.stall2.value),
  conf('3', '3', 22, 20, FACTS.vfe3.value, FACTS.stall3.value),
  conf('FULL', 'FULL', 27, FACTS.flapFull.value, FACTS.vfeFull.value, FACTS.stallFull.value),
]
const CONF_1 = conf('1', '1', 18, 0, FACTS.vfe1.value, FACTS.stall1.value)
/** Ở nấc 1, máy bay tự thu cánh tà sau về 0 khi nhanh hơn 210 kt, chỉ còn cánh tà trước. */
export const configAt = (lever: number, cas: number) => (lever === 1 && cas > FACTS.flapAutoRetract.value ? CONF_1 : CONFIGS[lever]!)

/** Góc tấn mà máy tính lái đẩy hết ga cứu máy bay, theo nấc FLAPS. Tấm cản cũng tự thu từ đây. */
export const ALPHA_FLOOR = [FACTS.floor0, FACTS.floor12, FACTS.floor12, FACTS.floor3, FACTS.floorFull].map((f) => f.value)

/** Vị trí cần tấm cản. Ba nấc đầu dùng khi bay, chỉ dựng tấm 2 tới 4; nấc cuối là bung cả năm tấm lúc chạm đất. */
export const BRAKES = ['0', '1/2', 'FULL', 'GND'] as const
export type Block = 'flaps' | 'alpha' | null
/** A320 không cho dựng tấm cản khi bay ở FLAPS FULL, hoặc khi góc tấn đã cao. */
export const brakeBlock = (brake: number, lever: number, alpha: number): Block =>
  brake !== 1 && brake !== 2 ? null : lever === 4 ? 'flaps' : alpha >= ALPHA_FLOOR[lever]! ? 'alpha' : null
/** Góc của năm tấm mỗi bên, từ trong ra ngoài. */
export function spoilerAngles(brake: number, block: Block): [number, number, number, number, number] {
  if (brake === 3) { const g = FACTS.groundSpoiler.value; return [g, g, g, g, g] }
  const k = block ? 0 : brake / 2
  const [inner, outer] = [FACTS.brakeInner.value * k, FACTS.brakeOuter.value * k]
  return [0, inner, outer, outer, 0]
}
const PANELS = SPOILERS.map(([a, b]) => b - a)
const dumpOf = (angles: readonly number[]) => angles.reduce((s, a, i) => s + PANELS[i]! * Math.sin(a * DEG), 0)
/** Phần lực nâng bị tấm cản phá, 0 là cụp hết, 1 là bung hết trên mặt đất. */
export const dumped = (angles: readonly number[]) => dumpOf(angles) / dumpOf(spoilerAngles(3, null))
/** Bung hết thì CL mất bấy nhiêu khi cánh thu gọn, và mất thêm chừng đó khi cánh tà mở hết. Giả định. */
const DUMP = 0.5

/** Tốc độ thất tốc 1 g theo đồng hồ (kt) ở khối lượng `tonnes`. */
export const stallSpeed = (tonnes: number, clMax: number) => Math.sqrt((2 * tonnes * 9810) / (SEA.density * FACTS.wingArea.value * clMax)) / KNOT
/** Góc ngóc tối đa giảm dần khi bay chậm. Khoảng giảm (từ 1,23 lần tốc độ thất tốc xuống đúng tốc độ thất tốc) là giả định. */
export const slowCut = (cas: number, stall: number) => FACTS.pitchSlowCut.value * clamp((1.23 - cas / stall) / 0.23)

/** Hệ số nâng lớn nhất ở số Mach này. Bay nhanh gần âm thanh thì gió tách sớm hơn; mức giảm là giả định. */
export const topLift = (clMax: number, mach: number) => clMax * (1 - HIGH_MACH_LOSS * clamp((mach - 0.3) / 0.5))
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
/** Mức tăng lực nâng của cánh tà sau so với khi mở hết; mở thêm thì hiệu quả giảm dần. Số mũ là giả định. */
export const flapEffect = (flap: number) => clamp(flap / FACTS.flapFull.value) ** 0.8

export const density = (hPa: number, celsius: number) => (hPa * 100) / (R_AIR * (celsius + 273.15))
export const soundSpeed = (celsius: number) => Math.sqrt(GAMMA * R_AIR * (celsius + 273.15))
/** Độ cao (m) có áp suất này trong khí quyển chuẩn ISA. */
export const pressureAltitude = (hPa: number) => {
  const r = (hPa * 100) / SEA.pressure
  return r > 0.22336 ? 44330.8 * (1 - r ** 0.190263) : 11000 - 6341.62 * Math.log(r / 0.22336)
}
/** Khí quyển chuẩn ISA: áp suất (hPa) và nhiệt độ (°C) ở một độ cao tính bằng feet. */
export function standardAir(feet: number) {
  const h = feet * 0.3048
  const low = Math.min(h, 11000)
  const kelvin = 288.15 - 0.0065 * low
  const pressure = (SEA.pressure / 100) * (kelvin / 288.15) ** 5.25588 * Math.exp(-(h - low) / 6341.62)
  return { pressure, temp: kelvin - 273.15 }
}
/** Tốc độ đồng hồ CAS (kt) ứng với tốc độ gió thật (kt). Các giới hạn VFE, VLE, VMO tính theo tốc độ này. */
export const calibrated = (knots: number, hPa: number, celsius: number) => {
  const mach = (knots * KNOT) / soundSpeed(celsius)
  const impact = hPa * 100 * ((1 + 0.2 * mach * mach) ** 3.5 - 1)
  return (SEA.sound * Math.sqrt(5 * ((impact / SEA.pressure + 1) ** (1 / 3.5) - 1))) / KNOT
}

/** Không khí bị nén khi bay nhanh làm lực nâng tăng dốc hơn (công thức DATCOM cho cánh cụp). */
const compress = (mach: number) => {
  const A = FACTS.wingSpan.value ** 2 / FACTS.wingArea.value
  const sweep = Math.tan(FACTS.wingSweep.value * DEG) ** 2
  const slope = (m: number) => { const b2 = 1 - Math.min(0.85, m) ** 2; return A / (2 + Math.sqrt(4 + (A * A * (b2 + sweep)) / 0.9)) }
  return slope(mach) / slope(0)
}
const ZERO = liftCoefficient({ alpha: 0, flap: 0 })
const SLOPE = liftCoefficient({ alpha: 1, flap: 0 }) - ZERO
const FLAP = liftCoefficient({ alpha: 0, flap: 1 }) - ZERO
/** Đỉnh đường lực nâng được bo tròn trong khoảng này (độ), rồi giảm dần khi gió đã tách. Giả định. */
const ROUND = 2
const HIGH_MACH_LOSS = 0.35

/** Góc tấn cần có để cánh sinh ra đúng hệ số nâng này; không đủ sức thì trả về góc thất tốc. */
export function alphaFor(cl: number, flap: number, clMax: number, mach: number) {
  let [low, high] = [-8, liftAt(0, flap, clMax, mach).stall]
  for (let i = 0; i < 24; i++) { const mid = (low + high) / 2; if (liftAt(mid, flap, clMax, mach).cl < cl) low = mid; else high = mid }
  return (low + high) / 2
}

export interface Lift { cl: number; /** Góc tấn thất tốc, độ. */ stall: number; /** 0 là gió bám cánh, 1 là đã tách hẳn. */ separated: number; linear: number }
export function liftAt(alpha: number, flap: number, clMax: number, mach = 0, dump = 0): Lift {
  const gain = compress(mach)
  const line = (a: number) => (ZERO + SLOPE * a) * gain + FLAP * flapEffect(flap)
  const slope = SLOPE * gain
  const top = topLift(clMax, mach)
  const stall = alpha + (top - line(alpha)) / slope + ROUND
  const knee = stall - 2 * ROUND
  const past = clamp((alpha - stall) / 12)
  let cl = line(alpha)
  if (alpha > stall) cl = top * (1 - 0.35 * past * (2 - past))
  else if (alpha > knee) cl = top - (slope * (stall - alpha) ** 2) / (4 * ROUND)
  // Chúi mạnh thì gió tách ở mặt dưới cánh; giữ một mức sàn đơn giản.
  const bottom = -0.75
  if (cl < bottom + 0.2) cl = bottom + 0.2 * Math.exp((cl - bottom - 0.2) / 0.2)
  const separated = clamp((alpha - stall + 1) / 5)
  // Gió đã tách thì tấm cản không còn nhiều lực nâng để phá.
  cl -= dump * DUMP * (1 + flapEffect(flap)) * (1 - 0.7 * separated)
  return { cl, stall, separated, linear: line(alpha) }
}
/** Lực nâng, newton. */
export const liftForce = (rho: number, speed: number, cl: number) => 0.5 * rho * speed * speed * FACTS.wingArea.value * cl
