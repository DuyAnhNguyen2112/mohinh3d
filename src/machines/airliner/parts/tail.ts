import { Group, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Point2 } from '../../../core/geometry/airfoil'
import { lerp, linspace } from '../../../core/geometry/curve'
import { loft } from '../../../core/geometry/loft'
import { section, slice } from '../../../core/geometry/section'
import { crease, densify, merge, ribbon } from '../../../core/geometry/surface'
import { FACTS } from '../spec'
import { doubleSided, MATERIALS } from './materials'

const DEG = Math.PI / 180

/** Cánh hình thang tính từ diện tích, độ vươn, độ thuôn và góc cụp ở đường 1/4 dây cung. */
export function trapezoid(area: number, reach: number, taper: number, sweepDeg: number) {
  const root = (2 * area) / (reach * (1 + taper))
  const tip = root * taper
  return { reach, root, tip, sweepTan: Math.tan(sweepDeg * DEG) + (root - tip) / 4 / reach }
}

export const FIN = { ...trapezoid(FACTS.finArea.value, FACTS.finHeight.value, FACTS.finTaper.value, FACTS.finSweep.value), x: 30, y: 1.7 }
export const STAB = {
  ...trapezoid(FACTS.tailArea.value / 2, FACTS.tailSpan.value / 2, FACTS.tailTaper.value, FACTS.tailSweep.value),
  x: 31.5, y: 0.95, dihedral: 6 * DEG,
}
const HINGE = 0.7

const finAt = (t: number, [x, y]: Point2) => {
  const c = lerp(FIN.root, FIN.tip, t)
  return new Vector3(FIN.x + t * FIN.reach * FIN.sweepTan + x * c, FIN.y + t * FIN.reach, y * c)
}
const stabAt = (z: number, [x, y]: Point2) => {
  const c = lerp(STAB.root, STAB.tip, z / STAB.reach)
  return new Vector3(STAB.x + z * STAB.sweepTan + x * c, STAB.y + z * Math.tan(STAB.dihedral) + y * c, z)
}

const finShape = section(0.11)
const stabShape = section(0.1)
const across = (place: (t: number, p: Point2) => Vector3, a: number, b: number, outline: Point2[], n = 5) =>
  crease(loft(linspace(a, b, n).map((t) => outline.map((p) => place(t, p))), { start: true, end: true }))

export function buildTail(): Group[] {
  const part = (id: string, ...meshes: Mesh[]) => {
    const g = new Group()
    g.userData.part = id
    g.add(...meshes)
    return g
  }
  const seam = doubleSided(MATERIALS.seam)
  const mirrored = (g: Group) => {
    const m = g.clone()
    m.scale.z = -1
    return m
  }

  // Phần gốc nối mềm vào lưng thân.
  const fillet = loft(linspace(0, 1, 8).map((t) => {
    const y = lerp(1.98, 3.1, t)
    const x0 = lerp(27.4, FIN.x + (3.1 - FIN.y) * FIN.sweepTan, t ** 0.75)
    const x1 = 32.2
    return linspace(0, 1, 12).toReversed().map((k) => new Vector3(lerp(x0, x1, k), y, 0.21 * Math.sqrt(k) * lerp(1, 0.9, t)))
      .concat(linspace(0, 1, 12).slice(1).map((k) => new Vector3(lerp(x0, x1, k), y, -0.21 * Math.sqrt(k) * lerp(1, 0.9, t))))
  }), { end: true })
  const finSeams = [1, -1].flatMap((s) => [0.1, 0.36, 0.64].map((t) =>
    ribbon((x, h) => finAt(h, [x, s * (finShape.up(x) + 0.0012)]), densify([[0.02, t], [0.69, t]], 0.06), 0.01)))
  const fin = part('fin', new Mesh(across(finAt, 0, 1, slice(finShape, 0, HINGE, 18)), MATERIALS.paint), new Mesh(fillet, MATERIALS.paint), new Mesh(merge(finSeams), seam))
  const rudder = part('rudder', new Mesh(across(finAt, 0.045, 0.985, slice(finShape, HINGE + 0.005, 1, 8)), MATERIALS.control))

  const stabilizer = part('stabilizer', new Mesh(across(stabAt, 0.25, STAB.reach, slice(stabShape, 0, HINGE, 18)), MATERIALS.wing))
  const elevator = part('elevators', new Mesh(across(stabAt, 0.95, STAB.reach - 0.12, slice(stabShape, HINGE + 0.005, 1, 8)), MATERIALS.control))

  const lamp = new Mesh(new SphereGeometry(0.06, 16, 12), MATERIALS.lamp)
  lamp.position.set(FACTS.length.value - 0.02, 1.36, 0)
  return [fin, rudder, stabilizer, mirrored(stabilizer), elevator, mirrored(elevator), part('lights', lamp)]
}
