import { BufferGeometry, Group, Mesh, MeshStandardMaterial, type Object3D, PlaneGeometry, SphereGeometry, Vector3 } from 'three'
import type { Point2 } from '../../../core/geometry/airfoil'
import { lerp, linspace } from '../../../core/geometry/curve'
import { loft, revolve, smoothProfile } from '../../../core/geometry/loft'
import { section, slice } from '../../../core/geometry/section'
import { merge } from '../../../core/geometry/surface'
import type { Anchor } from '../../../core/machine'
import { FACTS, GROUND } from '../spec'
import { buildEngine } from './engine'
import { buildFuselage, skin } from './fuselage'
import { buildMainGear, buildNoseGear } from './gear'
import { MATERIALS } from './materials'
import { buildTail, FIN, STAB } from './tail'
import { buildWing, buildWingLights, chordAt, leadingEdge, onWing, WING } from './wing'

const ENGINE_Z = FACTS.engineSpanwise.value * WING.semi
const ENGINE_X = 11.05
const ENGINE_Y = GROUND + FACTS.nacelleClearance.value + FACTS.nacelleWidth.value / 2

/** Giá treo nối nóc vỏ động cơ với bụng cánh. */
function pylon() {
  const g = new Group()
  g.userData.part = 'pylon'
  const s = section(0.075)
  const topOf = (x: number) => onWing(ENGINE_Z, [Math.max(0.02, (x - leadingEdge(ENGINE_Z)) / chordAt(ENGINE_Z)), 0]).y
  const rows = linspace(0, 1, 6).map((t) => {
    const x0 = lerp(12.1, 14.35, t ** 0.8)
    const x1 = lerp(15.9, 17.4, t)
    const chord = x1 - x0
    return slice(s, 0, 1, 16).map(([x, y]: Point2) => {
      const at = x0 + x * chord
      const low = ENGINE_Y + lerp(1.05, 0.32, Math.min(1, Math.max(0, (at - 13.6) / 1.4)))
      return new Vector3(at, lerp(low, topOf(at) + 0.02, t), ENGINE_Z + y * chord * 1.15)
    })
  })
  g.add(new Mesh(loft(rows, { start: true, end: true }), MATERIALS.wing))
  return g
}

const PERSON = { height: 1.7, x: 9.5, z: 3.75 }

/** Hình người tối giản, đứng cạnh động cơ để so kích thước. */
function person() {
  const g = new Group()
  g.userData.part = 'person'
  const h = PERSON.height
  const body = revolve([[0, 0.001], ...smoothProfile([[0, 0.15], [0.12 * h, 0.135], [0.45 * h, 0.15], [0.74 * h, 0.2], [0.81 * h, 0.17], [0.845 * h, 0.06], [0.87 * h, 0.05]])], 40)
  body.rotateZ(Math.PI / 2).scale(0.72, 1, 1.12)
  const head = new SphereGeometry(0.066 * h, 28, 20).translate(0, h * (1 - 0.066), 0)
  g.add(new Mesh(merge([body, head]), MATERIALS.dark))
  g.position.set(PERSON.x, GROUND, PERSON.z)
  return g
}

/** Vạch sơn trên sàn: đường dẫn vào chỗ đỗ, vạch dừng bánh mũi và viền an toàn quanh máy bay. */
function floorPaint() {
  const strip = (x0: number, z0: number, x1: number, z1: number, width: number): BufferGeometry => {
    const g = new PlaneGeometry(Math.hypot(x1 - x0, z1 - z0), width).rotateX(-Math.PI / 2).rotateY(-Math.atan2(z1 - z0, x1 - x0))
    return g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
  }
  const nose = FACTS.noseGearX.value
  const outline = [[-3.5, 0], [0, 4.5], [9, 5.5], [21, 19.5], [25.5, 19.5], [24, 5.5], [33, 8.5], [40, 8.5], [40, 0]] as const
  const dashes = [1, -1].flatMap((s) => outline.slice(1).flatMap(([x1, z1], i) => {
    const [x0, z0] = outline[i]!
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5))
    return linspace(0, n - 1, n - 1 || 1).slice(0, n).map((k) => strip(lerp(x0, x1, k / n), s * lerp(z0, z1, k / n), lerp(x0, x1, (k + 0.62) / n), s * lerp(z0, z1, (k + 0.62) / n), 0.12))
  }))
  const lines = [strip(-26, 0, nose - 0.7, 0, 0.16), strip(nose, -1.5, nose, -0.55, 0.3), strip(nose, 0.55, nose, 1.5, 0.3)]
  const paint = new Mesh(merge([...lines, ...dashes]), new MeshStandardMaterial({ color: '#f3f5ee', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  paint.position.y = GROUND + 0.006
  return paint
}

export interface Aircraft { root: Group; scenery: Object3D; rotors: Object3D[]; anchors: Record<string, Anchor[]> }

export function buildAircraft(): Aircraft {
  const root = new Group()
  const mirrored = (g: Object3D) => {
    const m = g.clone()
    m.scale.z *= -1
    return m
  }
  const wing = buildWing()
  const gear = buildMainGear()
  const mount = pylon()
  root.add(...buildFuselage(), ...buildTail(), wing, mirrored(wing), buildWingLights(), gear, mirrored(gear), buildNoseGear(), mount, mirrored(mount), person())

  // Hai động cơ quay cùng chiều nên không lấy đối xứng gương.
  const engine = buildEngine()
  const engines = [engine.root, engine.root.clone()]
  engines.forEach((e, i) => e.position.set(ENGINE_X, ENGINE_Y, i ? -ENGINE_Z : ENGINE_Z))
  root.add(...engines)

  const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
  const one = (at: Vector3, from: Vector3, size: number): Anchor => ({ at, from: from.normalize(), size })
  /** Bộ phận có ở cả hai bên: thêm bản đối xứng. */
  const both = (at: Vector3, from: Vector3, size: number) => [one(at, from, size), one(at.clone().setZ(-at.z), from.clone().setZ(-from.z), size)]
  const wingPoint = (z: number, x: number) => onWing(z, [x, 0.06])
  const fromEngine = (p: Vector3) => p.clone().add(v(ENGINE_X, ENGINE_Y, ENGINE_Z))
  const inEngine = (id: string, from: Vector3, size: number) => both(fromEngine(engine.anchors[id]!), from, size)
  const finPoint = (t: number, x: number) => v(FIN.x + t * FIN.reach * FIN.sweepTan + x * lerp(FIN.root, FIN.tip, t), FIN.y + t * FIN.reach, 0)
  const stabPoint = (z: number, x: number) => v(STAB.x + z * STAB.sweepTan + x * lerp(STAB.root, STAB.tip, z / STAB.reach), STAB.y + z * Math.tan(STAB.dihedral), z)

  const anchors: Record<string, Anchor[]> = {
    fuselage: [one(skin(15, 0.5), v(-0.4, 0.32, 1), 27)],
    cockpit: [one(skin(2.3, 0.3), v(-1, 0.4, 0.75), 4.2)],
    windows: both(skin(10.4, 1.33), v(-0.3, 0.15, 1), 5.5),
    doors: both(skin(5.02, 1.3), v(-0.35, 0.1, 1), 4),
    cargo: [one(skin(8.35, -2.2), v(-0.3, -0.05, -1), 4.5)],
    fairing: both(v(19.6, -1.7, 1.9), v(0.35, -0.08, 1), 9),
    apu: [one(v(FACTS.length.value, 1.3, 0), v(1, 0.25, 0.7), 2.6)],
    antenna: [one(skin(8.6, 0).add(v(0.1, 0.25, 0)), v(-0.4, 0.45, 1), 2.4)],
    pitot: both(skin(1.75, 1.62).add(v(-0.1, 0, 0.12)), v(-0.6, 0.1, 1), 1.8),
    lights: both(onWing(WING.semi - 0.3, [0.03, 0.01]), v(-1, 0.35, 0.6), 2.6),
    wing: both(wingPoint(9.6, 0.4), v(-0.35, 0.8, 0.55), 17),
    slats: both(wingPoint(9.9, 0.03), v(-1, 0.45, 0.35), 8),
    flaps: both(wingPoint(8.6, 0.93), v(1, 0.6, 0.35), 10),
    spoilers: both(wingPoint(9, 0.72), v(0.75, 0.9, 0.2), 8),
    ailerons: both(wingPoint(14.6, 0.88), v(1, 0.55, 0.5), 5),
    wingtip: both(onWing(WING.semi, [0.8, 0]).add(v(0.4, 0.5, 0)), v(-0.45, 0.3, 1), 4),
    fin: [one(finPoint(0.45, 0.35), v(-0.45, 0.12, 1), 12.5)],
    rudder: [one(finPoint(0.45, 0.86), v(0.6, 0.15, 1), 11)],
    stabilizer: both(stabPoint(3.4, 0.35), v(-0.3, 0.8, 0.7), 8),
    elevators: both(stabPoint(3.6, 0.88), v(1, 0.65, 0.45), 7),
    pylon: both(v(13.6, -0.95, ENGINE_Z + 0.2), v(-0.7, 0.35, 0.8), 4.5),
    nacelle: inEngine('nacelle', v(-0.75, 0.15, 1), 6),
    fan: inEngine('fan', v(-1, 0.12, 0.3), 3.4),
    spinner: inEngine('spinner', v(-1, 0.1, 0.5), 2.2),
    guideVanes: inEngine('guideVanes', v(1, 0.05, 0.42), 3),
    core: inEngine('core', v(1, 0.02, 0.8), 3.6),
    noseGear: [one(v(FACTS.noseGearX.value, -2.75, 0.3), v(-0.9, -0.02, 0.8), 3)],
    mainGear: both(v(FACTS.noseGearX.value + FACTS.wheelBase.value, -2.35, FACTS.wheelTrack.value / 2), v(1, 0, 0.42), 3.6),
    person: [one(v(PERSON.x, GROUND + PERSON.height, PERSON.z), v(-1, 0.1, 0.55), 6.5)],
  }
  return { root, scenery: floorPaint(), rotors: engines.map((e) => e.getObjectByName('rotor')!), anchors }
}
