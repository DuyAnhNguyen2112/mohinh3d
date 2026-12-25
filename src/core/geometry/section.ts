import type { Point2 } from './airfoil'
import { linspace } from './curve'

/** Mặt cắt cánh dạng hàm: mặt trên và mặt dưới theo vị trí trên dây cung (0 là mép trước, 1 là mép sau). */
export interface Section { up: (x: number) => number; lo: (x: number) => number }

/** NACA 4 số viết theo hàm, bề dày đo theo phương thẳng đứng. */
export function section(thickness: number, camber = 0, camberAt = 0.4): Section {
  const half = (x: number) =>
    5 * thickness * (0.2969 * Math.sqrt(Math.max(0, x)) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4)
  const mean = (x: number) =>
    camber === 0 ? 0
      : x < camberAt ? (camber / camberAt ** 2) * (2 * camberAt * x - x * x)
      : (camber / (1 - camberAt) ** 2) * (1 - 2 * camberAt + 2 * camberAt * x - x * x)
  return { up: (x) => mean(x) + half(x), lo: (x) => mean(x) - half(x) }
}

/** Chia dày ở phía mép trước. */
const spaced = (a: number, b: number, n: number) => linspace(0, 1, n).map((t) => a + (b - a) * (a === 0 ? t * t : t))

/** Lát cắt theo dây cung từ x0 tới x1, viền khép kín, bắt đầu ở mép sau mặt trên. */
export function slice(s: Section, x0: number, x1: number, n = 16): Point2[] {
  const xs = spaced(x0, x1, n)
  const loop: Point2[] = [...xs.toReversed().map((x): Point2 => [x, s.up(x)]), ...(x0 === 0 ? xs.slice(1) : xs).map((x): Point2 => [x, s.lo(x)])]
  return [...loop, loop[0]!]
}

/** Điểm nằm giữa mặt dưới (k = 0) và mặt trên (k = 1). */
const between = (s: Section, x: number, k: number): Point2 => [x, s.lo(x) + (s.up(x) - s.lo(x)) * k]

export const SLAT = { upper: 0.15, lower: 0.045 }
export const FLAP = { skin: 0.8, lower: 0.69 }
export const AILERON = 0.75

/** Mũi cong của phần cánh cố định, nằm giấu sau cánh tà trước. `gap` đẩy đường cong ra phía trước. */
function innerNose(s: Section, gap: number): Point2[] {
  const p0: Point2 = [SLAT.upper - gap * 0.5, s.up(SLAT.upper) - 0.004]
  const p2: Point2 = [SLAT.lower - gap * 0.5, s.lo(SLAT.lower) + 0.002]
  const p1: Point2 = [0.02 - gap, s.up(SLAT.upper) * 0.72]
  return linspace(0, 1, 9).map((t) => [0, 1].map((k) => (1 - t) ** 2 * p0[k]! + 2 * t * (1 - t) * p1[k]! + t * t * p2[k]!) as Point2)
}

export type LeadingEdge = 'full' | 'slat'
export type TrailingEdge = 'full' | 'flap' | 'aileron'

/** Phần cánh đứng yên sau khi khoét chỗ cho cánh tà và cánh liệng. */
export function fixedSection(s: Section, le: LeadingEdge, te: TrailingEdge): Point2[] {
  const upperEnd = te === 'full' ? 1 : te === 'flap' ? FLAP.skin : AILERON
  const lowerEnd = te === 'full' ? 1 : te === 'flap' ? FLAP.lower : AILERON
  const x0 = le === 'slat' ? SLAT.upper : 0
  const x2 = le === 'slat' ? SLAT.lower : 0
  const upper = spaced(x0, upperEnd, 18).toReversed().map((x): Point2 => [x, s.up(x)])
  const lower = spaced(x2, lowerEnd, 18).map((x): Point2 => [x, s.lo(x)])
  const nose = le === 'slat' ? innerNose(s, 0) : []
  const cove = te === 'flap'
    ? [between(s, 0.695, 0.3), between(s, 0.702, 0.56), between(s, 0.725, 0.78), between(s, 0.765, 0.91), between(s, FLAP.skin, 0.93)]
    : []
  const loop = [...upper, ...nose, ...(le === 'full' ? lower.slice(1) : lower), ...cove]
  return [...loop, loop[0]!]
}

export function slatSection(s: Section): Point2[] {
  const upper = spaced(0, SLAT.upper - 0.002, 14).toReversed().map((x): Point2 => [x, s.up(x)])
  const lower = spaced(0, SLAT.lower - 0.003, 7).slice(1).map((x): Point2 => [x, s.lo(x)])
  const loop = [...upper, ...lower, ...innerNose(s, 0.006).toReversed()]
  return [...loop, loop[0]!]
}

export function flapSection(s: Section): Point2[] {
  const upper = linspace(FLAP.skin + 0.004, 1, 9).toReversed().map((x): Point2 => [x, s.up(x)])
  const nose = [between(s, 0.79, 0.88), between(s, 0.76, 0.8), between(s, 0.732, 0.62), between(s, 0.715, 0.4), between(s, 0.712, 0.2), between(s, 0.722, 0.05)]
  const lower = linspace(0.735, 1, 10).map((x): Point2 => [x, s.lo(x)])
  const loop = [...upper, ...nose, ...lower]
  return [...loop, loop[0]!]
}

/** Tấm cản: miếng mỏng nằm trên mặt lưng cánh, ngay trước cánh tà sau. */
export function spoilerSection(s: Section): Point2[] {
  const xs = linspace(0.665, FLAP.skin - 0.003, 6)
  const loop: Point2[] = [...xs.toReversed().map((x): Point2 => [x, s.up(x) + 0.0012]), ...xs.map((x): Point2 => [x, s.up(x) - 0.004])]
  return [...loop, loop[0]!]
}
