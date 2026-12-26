import { FACTS } from '../spec'
import { calibrated, configAt, density, G, KNOT, soundSpeed, standardAir, topLift } from './lift'

/**
 * Bay thử: người xem đẩy tay ga, đổ nhiên liệu, xếp tải và chọn độ cao; máy bay tự tìm ra tốc độ.
 * Lực nâng luôn được giữ bằng trọng lượng (máy lái tự động chỉnh góc mũi), còn lực đẩy hơn kém lực cản bao nhiêu
 * thì máy bay tăng tốc, leo cao hay chìm xuống bấy nhiêu.
 */
export interface Controls {
  /** Tay ga, 0 tới 100. */
  throttle: number
  /** Khách và hàng, tấn. */
  payload: number
  /** Độ cao muốn bay, ft. */
  altitude: number
  lever: number
  gear: boolean
  /** Tua nhanh hay chạy theo thời gian thật. */
  fast: boolean
}
/** `speed` là tốc độ thật (m/s), `altitude` tính bằng ft, `fuel` bằng tấn, `power` là mức lực đẩy đã đạt tới (0 tới 1). */
export interface Flight { speed: number; altitude: number; fuel: number; power: number }

export const FAST = 30
const DEG = Math.PI / 180
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
/** Sức chứa của ba thùng, tấn. */
export const TANKS = Math.floor((FACTS.fuelVolume.value * FACTS.fuelDensity.value) / 100) / 10
export const EMPTY = FACTS.emptyWeight.value / 1000
export const MAX_PAYLOAD = Math.floor(FACTS.mzfw.value / 1000 - EMPTY)
const MTOW = FACTS.mtow.value / 1000
/** Chở càng nặng thì càng phải đổ ít nhiên liệu, để không vượt khối lượng cất cánh tối đa. */
export const fuelRoom = (payload: number) => Math.round(Math.min(TANKS, MTOW - EMPTY - payload) * 10) / 10

/** Lực đẩy còn lại khi kéo hết ga về, so với hết ga. */
const IDLE = 0.07
/** Lực đẩy tối đa của cả hai động cơ, newton. Không khí loãng thì ít lực đẩy; bay càng nhanh lực đẩy cũng giảm. */
export function maxThrust(mach: number, pressure: number, temp: number) {
  const ram = 1 + 0.2 * mach * mach
  // Động cơ bị giới hạn nhiệt độ khi không khí ấm hơn mức này (so với 15 °C). Ngưỡng là giả định.
  const heat = Math.max(0, ((temp + 273.15) / 288.15) * ram - 1.07)
  return 2 * FACTS.takeoffThrust.value * 1000 * (pressure / 1013.25) * ram ** 3.5 * (1 - FACTS.thrustMach.value * Math.sqrt(mach) - (3 * heat) / (1.5 + mach))
}
const BENCH = [[IDLE, FACTS.fuelIdle.value], [0.3, FACTS.fuelApproach.value], [0.85, FACTS.fuelClimb.value], [1, FACTS.fuelTakeoff.value]] as const
/** Nhiên liệu cả hai động cơ đốt, kg/s. `power` là lực đẩy so với mức tối đa ở chính độ cao đó. */
export function fuelFlow(thrust: number, power: number, mach: number, temp: number) {
  const i = Math.max(0, BENCH.findLastIndex(([at]) => at <= power + 1e-9))
  const [[a, fa], [b, fb]] = [BENCH[Math.min(i, 2)]!, BENCH[Math.min(i, 2) + 1]!]
  const full = FACTS.fuelTakeoff.value
  // Non ga thì động cơ kém tiết kiệm hơn: so mức đốt trên mỗi newton với lúc hết ga.
  const waste = (x: number, f: number) => f / x / full
  const part = waste(a, fa) + (waste(b, fb) - waste(a, fa)) * clamp((power - a) / (b - a))
  // Mức đốt trên mỗi newton lực đẩy trong một giờ, tính theo trọng lượng nhiên liệu.
  const still = (full / (FACTS.takeoffThrust.value * 1000)) * 3600 * G * part
  return (thrust * (still + FACTS.fuelMach.value * mach) * Math.sqrt((temp + 273.15) / 288.15)) / G / 3600
}
/** Hệ số cản: phần luôn có, phần sinh ra cùng lực nâng, cánh tà, càng, và phần tăng vọt khi gần tốc độ âm thanh. */
export function dragCoefficient(cl: number, mach: number, flap: number, gear: number) {
  const flaps = 0.9 * FACTS.dragFlapChord.value ** 1.38 * FACTS.dragFlapArea.value * Math.sin(flap * DEG) ** 2
  const cos = Math.cos(FACTS.wingSweep.value * DEG)
  // Công thức Korn và Lock cho cánh kiểu siêu tới hạn.
  const critical = 0.95 / cos - FACTS.wingThickness.value / cos ** 2 - cl / (10 * cos ** 3) - (0.1 / 80) ** (1 / 3)
  return FACTS.dragZero.value + FACTS.dragInduced.value * cl * cl + flaps + FACTS.dragGear.value * gear + 20 * Math.max(0, mach - critical) ** 4
}

export type Trouble = 'empty' | 'landed' | 'sinking' | 'limited' | 'weak' | 'thin' | null
/** Mọi con số đọc được ở một thời điểm. Lực tính bằng newton, `climb` bằng m/s, `burn` bằng kg/giờ. */
export interface Aloft {
  mass: number; pressure: number; temp: number; rho: number; mach: number; cas: number
  /** `power` là lực đẩy đang dùng so với mức tối đa ở độ cao này. */
  thrust: number; power: number; drag: number; weight: number; cl: number
  /** Tốc độ thật, m/s: thất tốc, chậm nhất và nhanh nhất máy bay tự cho phép. */
  stall: number; slowest: number; fastest: number
  /** Gia tốc (m/s²) và tốc độ lên xuống (m/s). */
  gain: number; climb: number; burn: number
  /** Mức đốt nếu cứ bay bằng, giữ nguyên tốc độ và độ cao này; dùng để tính tầm bay. */
  cruise: number
  trouble: Trouble
}
/** Tốc độ chậm nhất máy bay tự cho phép: hơn tốc độ thất tốc 20%. */
const MARGIN = 1.2
const LOWEST = 1000

export function aloft(f: Flight, c: Controls): Aloft {
  const { pressure, temp } = standardAir(f.altitude)
  const rho = density(pressure, temp)
  const sound = soundSpeed(temp)
  const S = FACTS.wingArea.value
  const mass = (EMPTY + c.payload + f.fuel) * 1000
  const weight = mass * G
  const casAt = (v: number) => calibrated(v / KNOT, pressure, temp)
  const conf = configAt(c.lever, casAt(f.speed))
  const mach = f.speed / sound
  const cl = weight / (0.5 * rho * f.speed ** 2 * S)
  const drag = 0.5 * rho * f.speed ** 2 * S * dragCoefficient(cl, mach, conf.flap, c.gear ? 1 : 0)
  const full = maxThrust(mach, pressure, temp)
  let thrust = f.fuel > 0 ? full * f.power : 0

  const solve = (low: number, high: number, below: (v: number) => boolean) => {
    for (let i = 0; i < 30; i++) { const mid = (low + high) / 2; if (below(mid)) low = mid; else high = mid }
    return low
  }
  const hold = (margin: number) => solve(40, 300, (v) => (0.5 * rho * v * v * S * topLift(conf.clMax, v / sound)) / margin ** 2 < weight)
  const [stall, slowest] = [hold(1), hold(MARGIN)]
  const fastest = Math.min(FACTS.mmo.value * sound, solve(40, 400, (v) => casAt(v) < FACTS.vmo.value))

  // Lực đẩy thừa hay thiếu đổi ra tốc độ lên xuống nếu giữ nguyên tốc độ bay.
  const spare = ((thrust - drag) * f.speed) / weight
  const away = (c.altitude - f.altitude) * 0.3048
  let climb = away > 0 ? Math.min(away / 20, 0.75 * Math.max(0, spare), 20) : Math.max(away / 20, -12)
  let gain = (thrust - drag) / mass - (G * climb) / f.speed
  let trouble: Trouble = away > 90 && spare < 0.3 ? 'weak' : null
  // Hết tốc độ để mất thì hạ mũi, đổi độ cao lấy tốc độ.
  if (f.speed <= slowest * 1.001 && gain < 0) { climb = spare; gain = 0; if (spare < -0.3) trouble = 'sinking' }
  // Đã tới tốc độ tối đa thì máy tính bớt lực đẩy lại; bớt hết mà vẫn nhanh thì hạ độ cao chậm hơn.
  if (f.speed >= fastest * 0.999 && gain > 0) {
    if (away > 0) climb = Math.min(away / 20, spare, 20)
    const least = Math.min(thrust, full * IDLE)
    const wanted = drag + (weight * climb) / f.speed
    if (wanted < least) climb = ((least - drag) * f.speed) / weight
    if (thrust > least) trouble = 'limited'
    thrust = Math.max(least, Math.min(thrust, wanted))
    gain = 0
  }
  // Lên quá cao so với khối lượng: bay chậm thì thất tốc, bay nhanh thì vượt giới hạn, chỉ còn cách hạ xuống.
  if (slowest >= fastest) { climb = Math.min(climb, -3); gain = 0; trouble = 'thin' }
  if (f.fuel <= 0) trouble = 'empty'
  if (f.altitude <= LOWEST && climb < 0) { climb = 0; trouble = 'landed' }
  if (f.altitude >= FACTS.ceiling.value && climb > 0) climb = 0
  return { mass, pressure, temp, rho, mach, cas: casAt(f.speed), thrust, power: thrust / full, drag, weight, cl, stall, slowest, fastest, gain, climb, burn: thrust > 0 ? fuelFlow(thrust, thrust / full, mach, temp) * 3600 : 0, cruise: fuelFlow(drag, Math.min(1, drag / full), mach, temp) * 3600, trouble }
}

/** Cho máy bay bay thêm `dt` giây thật. Tua nhanh thì chia nhỏ ra để kết quả không phụ thuộc tốc độ khung hình. */
export function fly(f: Flight, c: Controls, dt: number): Flight {
  const goal = IDLE + ((1 - IDLE) * c.throttle) / 100
  const power = goal + (f.power - goal) * Math.exp(-dt / FACTS.spoolTime.value)
  const total = dt * (c.fast ? FAST : 1)
  const steps = Math.max(1, Math.ceil(total))
  const h = total / steps
  let now = { ...f, power }
  for (let i = 0; i < steps; i++) {
    const a = aloft(now, c)
    now = {
      power,
      speed: Math.min(now.speed + a.gain * h, a.fastest),
      altitude: clamp(now.altitude + (a.climb * h) / 0.3048, LOWEST, FACTS.ceiling.value),
      fuel: Math.max(0, now.fuel - (a.burn * h) / 3.6e6),
    }
    // Lên cao hay thu cánh tà thì tốc độ tối thiểu tăng, nên có lúc phải nhích lên cho kịp.
    const floor = Math.min(a.slowest, a.fastest)
    if (now.speed < floor) now.speed += (floor - now.speed) * (1 - Math.exp(-h / 8))
  }
  return now
}

export const CONTROLS_START: Controls = { throttle: 74, payload: 15, altitude: 35000, lever: 0, gear: false, fast: true }
export const FLIGHT_START: Flight = { speed: 231, altitude: 35000, fuel: 12, power: IDLE + (1 - IDLE) * 0.74 }
/** Còn bay được bao lâu (giờ) và bao xa (km) nếu bay bằng ở tốc độ, độ cao này tới cạn thùng. Chưa trừ nhiên liệu dự trữ. */
export const reach = (f: Flight, a: Aloft) => { const hours = (f.fuel * 1000) / a.cruise; return { hours, km: hours * f.speed * 3.6 } }
