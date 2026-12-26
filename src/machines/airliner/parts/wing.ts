import { CatmullRomCurve3, Group, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Point2 } from '../../../core/geometry/airfoil'
import { lerp, linspace, monotone } from '../../../core/geometry/curve'
import { loft } from '../../../core/geometry/loft'
import {
  AILERON, FLAP, fixedSection, flapSection, section, slatSection, slice, spoilerSection, type LeadingEdge, type Section, type TrailingEdge,
} from '../../../core/geometry/section'
import { crease, densify, merge, ribbon, type Surface } from '../../../core/geometry/surface'
import { FACTS } from '../spec'
import { doubleSided, MATERIALS } from './materials'

const DEG = Math.PI / 180

/**
 * Mặt bằng nửa cánh. Dây cung gãy khúc ở `kink`, chọn sao cho diện tích và góc cụp
 * khớp số liệu công bố; có test giữ điều này.
 */
export const WING = {
  /** Phần cánh chính, chưa tính cánh cong. */
  semi: FACTS.wingBoxSpan.value / 2,
  apex: 11.7,
  sweepLE: 27.3 * DEG,
  kink: 6.4,
  chord: { root: 6.45, kink: 3.85, tip: 1.5 },
  rootY: -1.3,
  dihedral: FACTS.wingDihedral.value * DEG,
}

export const leadingEdge = (z: number) => WING.apex + z * Math.tan(WING.sweepLE)
export const chordAt = (z: number) =>
  z < WING.kink
    ? lerp(WING.chord.root, WING.chord.kink, z / WING.kink)
    : lerp(WING.chord.kink, WING.chord.tip, (z - WING.kink) / (WING.semi - WING.kink))
const thickness = monotone([[0, 0.152], [6.4, 0.122], [16.955, 0.108]])
const twist = monotone([[0, 3.4], [6.4, 1.6], [16.955, -0.4]])
export const shapeAt = (z: number): Section => section(thickness(z), 0.017, 0.45)

/** Đặt một điểm của mặt cắt (theo dây cung) vào cánh trái. */
export function onWing(z: number, [x, y]: Point2): Vector3 {
  const c = chordAt(z)
  const a = twist(z) * DEG
  const [dx, dy] = [(x - 0.25) * c, y * c]
  return new Vector3(leadingEdge(z) + 0.25 * c + dx * Math.cos(a) + dy * Math.sin(a), WING.rootY + z * Math.tan(WING.dihedral) - dx * Math.sin(a) + dy * Math.cos(a), z)
}

const span = (z0: number, z1: number, outline: (s: Section) => Point2[]) =>
  crease(loft(linspace(z0, z1, Math.max(1, Math.ceil((z1 - z0) / 1.2))).map((z) => outline(shapeAt(z)).map((p) => onWing(z, p))), { start: true, end: true }))

/** Từ đây ra ngoài là cánh cong. */
export const SHARKLET = 16.2
const FIXED: [number, number, LeadingEdge, TrailingEdge][] = [
  [0, 2.35, 'full', 'full'],
  [2.35, 5.15, 'slat', 'flap'],
  [5.15, 6.2, 'full', 'flap'],
  [6.2, 6.38, 'slat', 'flap'],
  [6.38, 6.48, 'slat', 'full'],
  [6.48, 13.2, 'slat', 'flap'],
  [13.2, 13.28, 'slat', 'full'],
  [13.28, 15.95, 'slat', 'aileron'],
  [15.95, SHARKLET, 'full', 'full'],
]
export const SLATS = [[2.38, 5.12], [6.23, 8.68], [8.71, 11.18], [11.21, 13.58], [13.61, 15.92]] as const
export const FLAPS = [[2.38, 6.36], [6.5, 13.17]] as const
export const SPOILERS = [[3.35, 6.15], [6.62, 8.15], [8.2, 9.73], [9.78, 11.31], [11.36, 12.89]] as const
export const AILERONS = [[13.31, 15.92]] as const
const TRACKS = [[19.61, -1.44, 4.88], [20.18, -1.02, 8.2], [21.28, -0.7, 11.87]] as const

/**
 * Cánh cong (sharklet): đầu cánh uốn dần từ nằm ngang sang gần thẳng đứng. Hai mép đi qua các điểm
 * đo từ ảnh; đỉnh dời nhẹ cho khớp sải cánh công bố.
 */
const tipX = FACTS.wingSpan.value / 2
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
export const SHARKLET_FRONT = [onWing(SHARKLET - 0.6, [0, 0]), onWing(SHARKLET, [0, 0]), v(20.62, 0.21, 16.72), v(21.02, 0.37, 17.1), v(21.36, 0.67, 17.44), v(21.74, 1.18, 17.65), v(22.3, 1.87, 17.77), v(22.95, 2.6, tipX - 0.02)]
export const SHARKLET_BACK = [onWing(SHARKLET - 0.6, [1, 0]), onWing(SHARKLET, [1, 0]), v(21.96, 0.09, 16.76), v(22.2, 0.24, 17.14), v(22.41, 0.55, 17.47), v(22.64, 1.13, 17.66), v(22.96, 1.86, 17.78), v(23.38, 2.72, tipX - 0.01)]

function sharklet(from: number, to: number, x0: number, x1: number, n: number, end: boolean) {
  const [front, back] = [new CatmullRomCurve3(SHARKLET_FRONT), new CatmullRomCurve3(SHARKLET_BACK)]
  const last = SHARKLET_FRONT.length - 1
  const at = (c: CatmullRomCurve3, k: number) => c.getPoint(k / last)
  return crease(loft(linspace(from, to, Math.ceil((to - from) * 7)).map((k) => {
    const [a, b] = [at(front, k), at(back, k)]
    const e = Math.min(0.02, last - k) || 0
    const along = at(front, k + e).add(at(back, k + e)).sub(at(front, k - 0.02)).sub(at(back, k - 0.02))
    const chord = b.clone().sub(a)
    const out = along.clone().cross(chord).normalize().multiplyScalar(chord.length())
    const shape = section(lerp(0.108, 0.07, (k - 1) / (last - 1)), 0.01, 0.45)
    return slice(shape, x0, x1, n).map(([x, y]) => a.clone().addScaledVector(chord, x).addScaledVector(out, y))
  }), { start: false, end }), 30)
}

/** Vỏ bọc ray cánh tà: thon dài, mọc từ bụng cánh và chìa ra sau mép cánh. Điểm đuôi đo từ ảnh. */
function trackFairing([tipX, tipY, z]: readonly [number, number, number]) {
  const start = onWing(z, [0.4, shapeAt(z).lo(0.4)]).add(new Vector3(0, 0.02, 0))
  const tall = monotone([[0, 0.03], [0.3, 0.17], [0.55, 0.23], [0.8, 0.18], [1, 0.09]])
  const wide = monotone([[0, 0.03], [0.3, 0.13], [0.55, 0.155], [0.8, 0.11], [1, 0.035]])
  return crease(loft(linspace(0, 1, 20).map((t) => linspace(0, Math.PI * 2, 20).map((a) => {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    return new Vector3(lerp(start.x, tipX, t), lerp(start.y, tipY + 0.09, t) - 0.1 * Math.sin(Math.PI * t) + tall(t) * Math.sign(c) * Math.abs(c) ** 0.8, z + wide(t) * Math.sign(s) * Math.abs(s) ** 0.8)
  })), { start: true, end: true }), 40)
}

/** Cánh trái. Cánh phải là ảnh gương của nó. */
export function buildWing(): Group {
  const wing = new Group()
  const part = (id: string, ...meshes: Mesh[]) => {
    const g = new Group()
    g.userData.part = id
    g.add(...meshes)
    wing.add(g)
  }

  const lift = 0.0016
  const upper: Surface = (z, x) => onWing(z, [x, shapeAt(z).up(x) + lift])
  const lower: Surface = (z, x) => onWing(z, [x, shapeAt(z).lo(x) - lift])
  const box = (z0: number, z1: number, x0: number, x1: number): Point2[] => densify([[z0, x0], [z1, x0], [z1, x1], [z0, x1]], 0.6, true)
  const seams = [
    ...SPOILERS.map(([a, b]) => ribbon(upper, box(a - 0.02, b + 0.02, 0.66, FLAP.skin - 0.0005), 0.02, true)),
    ribbon(upper, densify([[2.4, 0.4], [15.8, 0.4]], 0.6), 0.01),
    ...[4.4, 8.7, 11.2, 13.6].map((z) => ribbon(upper, densify([[z, 0.16], [z, 0.65]], 0.1), 0.01)),
    // Nắp kiểm tra thùng nhiên liệu dưới bụng cánh.
    ...linspace(7.2, 14.4, 9).map((z) => {
      const c = chordAt(z)
      return ribbon(lower, linspace(0, Math.PI * 2, 28).slice(0, -1).map((a): Point2 => [z + 0.24 * Math.cos(a), 0.36 + (0.14 / c) * Math.sin(a)]), 0.012, true)
    }),
  ]
  part('wing', new Mesh(merge(FIXED.map(([a, b, le, te]) => span(a, b, (s) => fixedSection(s, le, te)))), MATERIALS.wing),
    new Mesh(merge(seams), doubleSided(MATERIALS.wingSeam)))
  part('slats', ...SLATS.map(([a, b]) => new Mesh(span(a, b, slatSection), MATERIALS.bare)))
  part('flaps', ...FLAPS.map(([a, b]) => new Mesh(span(a, b, flapSection), MATERIALS.control)),
    new Mesh(merge(TRACKS.map(trackFairing)), MATERIALS.wing))
  part('spoilers', ...SPOILERS.map(([a, b]) => new Mesh(span(a, b, spoilerSection), MATERIALS.control)))
  part('ailerons', ...AILERONS.map(([a, b]) => new Mesh(span(a, b, (s) => slice(s, AILERON + 0.004, 1, 8)), MATERIALS.control)))
  // Chân cánh cong màu xám như cánh, phía trên sơn xanh, mép trước để kim loại trần.
  const [PAINT, TOP, EDGE] = [4, SHARKLET_FRONT.length - 1, 0.13]
  part('wingtip', new Mesh(sharklet(1, PAINT, 0, 1, 16, false), MATERIALS.wing), new Mesh(sharklet(PAINT, TOP, EDGE, 1, 14, true), MATERIALS.blue),
    new Mesh(sharklet(PAINT, TOP, 0, EDGE, 8, true), MATERIALS.bare))
  return wing
}

/** Đèn vị trí: đỏ bên trái, xanh lục bên phải, đúng quy ước hàng không. */
export function buildWingLights(): Group {
  const lights = new Group()
  lights.userData.part = 'lights'
  for (const side of [1, -1]) {
    const p = onWing(SHARKLET + 0.3, [0.03, 0.004])
    const m = new Mesh(new SphereGeometry(0.07, 20, 12), side === 1 ? MATERIALS.port : MATERIALS.starboard)
    m.position.set(p.x + 0.02, p.y + 0.03, p.z * side)
    m.scale.set(1.5, 0.6, 1.6)
    lights.add(m)
  }
  return lights
}
