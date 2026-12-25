import { Group, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Point2 } from '../../../core/geometry/airfoil'
import { lerp, linspace } from '../../../core/geometry/curve'
import { loft } from '../../../core/geometry/loft'
import { section, slice } from '../../../core/geometry/section'
import { crease, densify, merge, ribbon } from '../../../core/geometry/surface'
import { FACTS, FIN_TOP } from '../spec'
import { doubleSided, MATERIALS } from './materials'

const DEG = Math.PI / 180

/** Cánh hình thang tính từ diện tích, độ vươn, độ thuôn và góc cụp ở đường 1/4 dây cung. */
export function trapezoid(area: number, reach: number, taper: number, sweepDeg: number) {
  const root = (2 * area) / (reach * (1 + taper))
  const tip = root * taper
  return { reach, root, tip, sweepTan: Math.tan(sweepDeg * DEG) + (root - tip) / 4 / reach }
}

/** Cánh đuôi đứng đo từ ảnh: hai mép thẳng, chân ở y = 1,7 (đã chìm trong lưng thân), đỉnh ở đúng chiều cao công bố. */
export const FIN = { x: 29.59, y: FIN_TOP - FACTS.finHeight.value, reach: FACTS.finHeight.value, root: 5.655, tip: 1.83, sweepTan: 0.847 }
export const STAB = {
  ...trapezoid(FACTS.tailArea.value / 2, FACTS.tailSpan.value / 2, FACTS.tailTaper.value, FACTS.tailSweep.value),
  x: 31.5, y: 0.73, dihedral: 6 * DEG,
}
const HINGE = 0.7
const RUDDER = { from: 0.034, to: 0.998 }
/** Từ độ cao này trở lên mép trước cánh đuôi để kim loại trần. */
const EDGE = { from: 0.27, width: 0.03 }

/** Góc trước ở đỉnh cánh đuôi được bo tròn. */
const tipRound = (t: number) => 0.42 * Math.max(0, (t - 0.94) / 0.06) ** 2.2
const finSpan = (t: number) => {
  const lead = FIN.x + t * FIN.reach * FIN.sweepTan + tipRound(t)
  return [lead, lerp(FIN.root, FIN.tip, t) - tipRound(t)] as const
}
const finAt = (t: number, [x, y]: Point2) => {
  const [lead, c] = finSpan(t)
  return new Vector3(lead + x * c, FIN.y + t * FIN.reach, y * c)
}
const stabAt = (z: number, [x, y]: Point2) => {
  const c = lerp(STAB.root, STAB.tip, z / STAB.reach)
  return new Vector3(STAB.x + z * STAB.sweepTan + x * c, STAB.y + z * Math.tan(STAB.dihedral) + y * c, z)
}

const finShape = section(0.11)
const stabShape = section(0.1)
const heights = [...linspace(0, 0.94, 5), ...linspace(0.94, 1, 6).slice(1)]
const across = (place: (t: number, p: Point2) => Vector3, stations: number[], outline: Point2[]) =>
  crease(loft(stations.map((t) => outline.map((p) => place(t, p))), { start: true, end: true }))
const finSlice = (a: number, b: number, x0: number, x1: number, n: number) =>
  across(finAt, [a, ...heights.filter((t) => t > a + 1e-3 && t < b - 1e-3), b], slice(finShape, x0, x1, n))

// Phần gốc nối mềm vào lưng thân, mép trước cong lõm.
const FILLET = { y0: 1.96, y1: 3.35, x: 28.7, end: 32.2 }
const filletSpan = (y: number) => {
  const t = Math.min(1, Math.max(0, (y - FILLET.y0) / (FILLET.y1 - FILLET.y0)))
  return lerp(FILLET.x, FIN.x + (FILLET.y1 - FIN.y) * FIN.sweepTan, t ** 0.58)
}
const filletHalf = (x: number, y: number) => {
  const [x0, t] = [filletSpan(y), (y - FILLET.y0) / (FILLET.y1 - FILLET.y0)]
  if (y < FILLET.y0 - 0.1 || t > 1 || x <= x0 || x > FILLET.end) return 0
  return 0.23 * Math.sqrt((x - x0) / (FILLET.end - x0)) * lerp(1.1, 0.9, t)
}

/** Nửa bề dày cánh đuôi đứng (kể cả phần gốc) tại một điểm nhìn từ bên hông. */
export const finHalf = (x: number, y: number) => {
  const t = (y - FIN.y) / FIN.reach
  if (t < 0 || t > 1) return 0
  const [lead, c] = finSpan(t)
  const k = (x - lead) / c
  return Math.max(filletHalf(x, y), k > 0 && k < 1 ? finShape.up(k) * c : 0)
}
/** Các đường mép của cánh đuôi đứng theo độ cao. */
export const finEdges = (y: number) => {
  const [lead, c] = finSpan(Math.min(1, Math.max(0, (y - FIN.y) / FIN.reach)))
  return { lead, metal: lead + EDGE.width * c, hinge: lead + HINGE * c, trail: lead + c }
}
export const RUDDER_Y = FIN.y + RUDDER.from * FIN.reach

export function buildTail(): Group[] {
  const part = (id: string, ...meshes: Mesh[]) => {
    const g = new Group()
    g.userData.part = id
    g.add(...meshes)
    return g
  }
  const mirrored = (g: Group) => {
    const m = g.clone()
    m.scale.z = -1
    return m
  }

  const fillet = loft(linspace(0, 1, 14).map((t) => {
    const y = lerp(FILLET.y0, FILLET.y1, t)
    const ks = linspace(0, 1, 14).map((k) => k * k)
    const side = (s: number) => ks.map((k) => {
      const x = lerp(filletSpan(y), FILLET.end, k)
      return new Vector3(x, y, s * filletHalf(x, y))
    })
    return [...side(1).toReversed(), ...side(-1).slice(1)]
  }), { end: true })
  const finSeams = [1, -1].flatMap((s) => [0.36, 0.64].map((t) =>
    ribbon((x, h) => finAt(h, [x, s * (finShape.up(x) + 0.0012)]), densify([[0.06, t], [0.69, t]], 0.06), 0.01)))
  const fin = part('fin',
    new Mesh(merge([finSlice(0, EDGE.from, 0, HINGE, 18), finSlice(EDGE.from, 1, EDGE.width, HINGE, 16), fillet]), MATERIALS.blue),
    new Mesh(finSlice(EDGE.from, 1, 0, EDGE.width - 0.001, 8), MATERIALS.bare),
    new Mesh(merge(finSeams), doubleSided(MATERIALS.seam)))
  const rudder = part('rudder', new Mesh(finSlice(RUDDER.from, RUDDER.to, HINGE + 0.005, 1, 8), MATERIALS.blue))

  const stab = (a: number, b: number, x0: number, x1: number, n: number) => across(stabAt, linspace(a, b, 5), slice(stabShape, x0, x1, n))
  const stabilizer = part('stabilizer', new Mesh(stab(0.25, STAB.reach, 0.04, HINGE, 16), MATERIALS.wing), new Mesh(stab(0.25, STAB.reach, 0, 0.039, 8), MATERIALS.bare))
  const elevator = part('elevators', new Mesh(stab(0.95, STAB.reach - 0.12, HINGE + 0.005, 1, 8), MATERIALS.control))

  const lamp = new Mesh(new SphereGeometry(0.05, 16, 12), MATERIALS.lamp)
  lamp.position.set(FACTS.length.value - 0.06, 1.34, 0)
  return [fin, rudder, stabilizer, mirrored(stabilizer), elevator, mirrored(elevator), part('lights', lamp)]
}
