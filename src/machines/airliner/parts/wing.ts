import { Group, Mesh, SphereGeometry, Vector3 } from 'three'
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
  semi: FACTS.wingSpan.value / 2,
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
const shapeAt = (z: number): Section => section(thickness(z), 0.017, 0.45)

/** Đặt một điểm của mặt cắt (theo dây cung) vào cánh trái. */
export function onWing(z: number, [x, y]: Point2): Vector3 {
  const c = chordAt(z)
  const a = twist(z) * DEG
  const [dx, dy] = [(x - 0.25) * c, y * c]
  return new Vector3(leadingEdge(z) + 0.25 * c + dx * Math.cos(a) + dy * Math.sin(a), WING.rootY + z * Math.tan(WING.dihedral) - dx * Math.sin(a) + dy * Math.cos(a), z)
}

const span = (z0: number, z1: number, outline: (s: Section) => Point2[]) =>
  crease(loft(linspace(z0, z1, Math.max(1, Math.ceil((z1 - z0) / 1.2))).map((z) => outline(shapeAt(z)).map((p) => onWing(z, p))), { start: true, end: true }))

const FIXED: [number, number, LeadingEdge, TrailingEdge][] = [
  [0, 2.35, 'full', 'full'],
  [2.35, 5.15, 'slat', 'flap'],
  [5.15, 6.2, 'full', 'flap'],
  [6.2, 6.38, 'slat', 'flap'],
  [6.38, 6.48, 'slat', 'full'],
  [6.48, 13.2, 'slat', 'flap'],
  [13.2, 13.28, 'slat', 'full'],
  [13.28, 15.95, 'slat', 'aileron'],
  [15.95, WING.semi - 0.03, 'full', 'full'],
]
const SLATS = [[2.38, 5.12], [6.23, 8.68], [8.71, 11.18], [11.21, 13.58], [13.61, 15.92]] as const
const FLAPS = [[2.38, 6.36], [6.5, 13.17]] as const
const SPOILERS = [[3.35, 6.15], [6.62, 8.15], [8.2, 9.73], [9.78, 11.31], [11.36, 12.89]] as const
const AILERONS = [[13.31, 15.92]] as const
const TRACKS = [6.42, 9.1, 12.1]

/** Cánh nhỏ dựng đứng ở đầu cánh. */
function fence(height: number) {
  const z = WING.semi - 0.03
  const trailing = leadingEdge(z) + chordAt(z)
  const base = onWing(z, [0.5, 0]).y
  const s = section(0.05)
  return loft(linspace(0, 1, 4).map((t) => {
    const chord = lerp(1.5, 0.42, t)
    const x0 = trailing - 1.42 + t * 1.02
    return slice(s, 0, 1, 10).map(([x, y]) => new Vector3(x0 + x * chord, base + height * t, z + 0.002 + y * chord * 0.75))
  }), { start: true, end: true })
}

/** Vỏ bọc ray cánh tà, hình thoi dài dưới bụng cánh. */
function trackFairing(z: number) {
  const c = chordAt(z)
  const start = onWing(z, [0.5, shapeAt(z).lo(0.5)])
  const length = c * 0.72
  return loft(linspace(0, 1, 18).map((t) => {
    const r = 0.17 * Math.sin(Math.PI * Math.min(1, t * 0.985 + 0.012)) ** 0.62 * lerp(1.1, 0.85, z / 13)
    return linspace(0, Math.PI * 2, 18).map((a) =>
      new Vector3(start.x + t * length, start.y - 0.1 - 0.13 * t + 1.35 * r * Math.cos(a), z + 0.8 * r * Math.sin(a)))
  }), { start: true, end: true })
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
    new Mesh(merge(seams), doubleSided(MATERIALS.seam)))
  part('slats', ...SLATS.map(([a, b]) => new Mesh(span(a, b, slatSection), MATERIALS.bare)))
  part('flaps', ...FLAPS.map(([a, b]) => new Mesh(span(a, b, flapSection), MATERIALS.control)),
    new Mesh(merge(TRACKS.map(trackFairing)), MATERIALS.wing))
  part('spoilers', ...SPOILERS.map(([a, b]) => new Mesh(span(a, b, spoilerSection), MATERIALS.control)))
  part('ailerons', ...AILERONS.map(([a, b]) => new Mesh(span(a, b, (s) => slice(s, AILERON + 0.004, 1, 8)), MATERIALS.control)))
  part('wingtip', new Mesh(merge([fence(0.86), fence(-0.62)].map((g) => crease(g))), MATERIALS.paint))
  return wing
}

/** Đèn vị trí: đỏ bên trái, xanh lục bên phải, đúng quy ước hàng không. */
export function buildWingLights(): Group {
  const lights = new Group()
  lights.userData.part = 'lights'
  for (const side of [1, -1]) {
    const p = onWing(WING.semi - 0.3, [0.03, 0.004])
    const m = new Mesh(new SphereGeometry(0.07, 20, 12), side === 1 ? MATERIALS.port : MATERIALS.starboard)
    m.position.set(p.x, p.y, p.z * side)
    m.scale.set(1.5, 0.6, 1.6)
    lights.add(m)
  }
  return lights
}
