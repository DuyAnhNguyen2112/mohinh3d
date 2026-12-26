import { BufferGeometry, Group, Mesh, MeshStandardMaterial, type Object3D, PlaneGeometry, SphereGeometry, Vector3 } from 'three'
import { lerp, linspace, monotone } from '../../../core/geometry/curve'
import { loft, revolve, smoothProfile } from '../../../core/geometry/loft'
import { merge } from '../../../core/geometry/surface'
import type { Anchor } from '../../../core/machine'
import { FACTS, GROUND } from '../spec'
import { buildEngine } from './engine'
import { buildFuselage, DOORS, skin } from './fuselage'
import { buildMainGear, buildNoseGear, type Fold } from './gear'
import { buildTailArt, buildTitles } from './livery'
import { MATERIALS } from './materials'
import { buildTail, FIN, STAB } from './tail'
import { buildWing, buildWingLights, onWing } from './wing'

/** Miệng hút động cơ trái. Động cơ hơi ngóc mũi: trục chếch xuống về phía sau 2°, đo từ ảnh. */
const ENGINE = {
  x: FACTS.nacelleX.value,
  y: GROUND + FACTS.nacelleClearance.value + FACTS.nacelleWidth.value / 2 + 0.05,
  z: FACTS.engineSpacing.value / 2,
  tilt: (-2 * Math.PI) / 180,
}

/** Giá treo nối động cơ với cánh: nhô khỏi nóc vỏ động cơ, chạy qua mép trước rồi chìm vào bụng cánh. */
function pylon() {
  const g = new Group()
  g.userData.part = 'pylon'
  const top = monotone([[12.15, -0.86], [12.6, -0.68], [13.1, -0.61], [14.2, -0.6], [14.9, -0.64], [15.5, -0.76], [17.4, -0.95]])
  const low = monotone([[12.15, -0.92], [13, -1.2], [13.6, -1.5], [15.2, -1.6], [16.2, -1.42], [17.4, -1.05]])
  const wide = monotone([[12.15, 0.03], [12.6, 0.19], [13.2, 0.26], [14.8, 0.26], [16, 0.19], [17.4, 0.03]])
  const rings = [...linspace(12.15, 13.2, 14), ...linspace(13.2, 17.4, 24).slice(1)].map((x) => {
    const [t, b] = [top(x), low(x)]
    return linspace(0, Math.PI * 2, 32).map((a) => {
      const [c, s] = [Math.cos(a), Math.sin(a)]
      return new Vector3(x, (t + b) / 2 + ((t - b) / 2) * Math.sign(c) * Math.abs(c) ** 0.6, ENGINE.z + wide(x) * Math.sign(s) * Math.abs(s) ** 0.6)
    })
  })
  g.add(new Mesh(loft(rings, { start: true, end: true }), MATERIALS.wing))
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

export interface Aircraft {
  root: Group; scenery: Object3D; rotors: Object3D[]; anchors: Record<string, Anchor[]>
  /** Các mảnh cần cho phần chuyển động và tháo rời. */
  pieces: { body: Object3D[]; tail: Object3D[]; wings: Object3D[]; pylons: Object3D[]; engines: Object3D[]; mainGears: Object3D[]; noseGear: Object3D; mainFold: Fold; noseFold: Fold; person: Object3D; wingLights: Object3D }
}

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
  const body = [...buildFuselage(), buildTitles()]
  const tail = [...buildTail(), ...buildTailArt()]
  const [wings, pylons, mainGears] = [[wing, mirrored(wing)], [mount, mirrored(mount)], [gear, mirrored(gear)]]
  const [nose, man, wingLights] = [buildNoseGear(), person(), buildWingLights()]
  root.add(...body, ...tail, ...wings, wingLights, ...mainGears, nose, ...pylons, man)

  // Hai động cơ quay cùng chiều nên không lấy đối xứng gương.
  const engine = buildEngine()
  const engines = [engine.root, engine.root.clone()]
  engines.forEach((e, i) => {
    e.position.set(ENGINE.x, ENGINE.y, i ? -ENGINE.z : ENGINE.z)
    e.rotation.z = ENGINE.tilt
  })
  root.add(...engines)

  const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
  const one = (at: Vector3, from: Vector3, size: number): Anchor => ({ at, from: from.normalize(), size })
  /** Bộ phận có ở cả hai bên: thêm bản đối xứng. */
  const both = (at: Vector3, from: Vector3, size: number) => [one(at, from, size), one(at.clone().setZ(-at.z), from.clone().setZ(-from.z), size)]
  const wingPoint = (z: number, x: number) => onWing(z, [x, 0.06])
  const fromEngine = (p: Vector3) => p.clone().applyAxisAngle(v(0, 0, 1), ENGINE.tilt).add(v(ENGINE.x, ENGINE.y, ENGINE.z))
  const inEngine = (id: string, from: Vector3, size: number) => both(fromEngine(engine.anchors[id]!), from, size)
  const finPoint = (t: number, x: number) => v(FIN.x + t * FIN.reach * FIN.sweepTan + x * lerp(FIN.root, FIN.tip, t), FIN.y + t * FIN.reach, 0)
  const stabPoint = (z: number, x: number) => v(STAB.x + z * STAB.sweepTan + x * lerp(STAB.root, STAB.tip, z / STAB.reach), STAB.y + z * Math.tan(STAB.dihedral), z)

  const anchors: Record<string, Anchor[]> = {
    fuselage: [one(skin(15, 0.5), v(-0.4, 0.32, 1), 27)],
    cockpit: [one(skin(1.95, 0.45), v(-1, 0.3, 0.8), 4.2)],
    windows: both(skin(10.43, 1.257), v(-0.3, 0.15, 1), 5.5),
    doors: both(skin(DOORS[0]!.x, 1.3), v(-0.35, 0.1, 1), 4),
    cargo: [one(skin(8.35, -2.2), v(-0.3, -0.05, -1), 4.5)],
    fairing: both(v(20.4, -1.6, 1.85), v(0.35, -0.08, 1), 9),
    apu: [one(v(FACTS.length.value, 1.3, 0), v(1, 0.25, 0.7), 2.6)],
    antenna: [one(skin(5.4, 0).add(v(0.1, 0.28, 0)), v(-0.4, 0.45, 1), 2.4)],
    pitot: both(skin(2.97, 2.26).add(v(-0.1, -0.08, 0.1)), v(-0.6, -0.12, 1), 1.8),
    lights: both(onWing(16.5, [0.03, 0.01]).add(v(0, 0.03, 0)), v(-1, 0.35, 0.6), 2.6),
    wing: both(wingPoint(9.6, 0.4), v(-0.35, 0.8, 0.55), 17),
    slats: both(wingPoint(9.9, 0.03), v(-1, 0.45, 0.35), 8),
    flaps: both(wingPoint(8.6, 0.93), v(1, 0.6, 0.35), 10),
    spoilers: both(wingPoint(9, 0.72), v(0.75, 0.9, 0.2), 8),
    ailerons: both(wingPoint(14.6, 0.88), v(1, 0.55, 0.5), 5),
    wingtip: both(v(22.5, 1.55, 17.78), v(-0.45, 0.3, 1), 5.5),
    fin: [one(finPoint(0.45, 0.35), v(-0.45, 0.12, 1), 12.5)],
    rudder: [one(finPoint(0.45, 0.86), v(0.6, 0.15, 1), 11)],
    stabilizer: both(stabPoint(3.4, 0.35), v(-0.3, 0.8, 0.7), 8),
    elevators: both(stabPoint(3.6, 0.88), v(1, 0.65, 0.45), 7),
    pylon: both(v(14, -0.72, ENGINE.z + 0.2), v(-0.7, 0.35, 0.8), 4.5),
    nacelle: inEngine('nacelle', v(-0.75, 0.15, 1), 6),
    fan: inEngine('fan', v(-1, 0.12, 0.3), 3.4),
    spinner: inEngine('spinner', v(-1, 0.1, 0.5), 2.2),
    guideVanes: inEngine('guideVanes', v(1, 0.05, 0.42), 3),
    core: inEngine('core', v(1, 0.02, 0.8), 3.6),
    noseGear: [one(v(FACTS.noseGearX.value, -2.75, 0.3), v(-0.9, -0.02, 0.8), 3)],
    mainGear: both(v(FACTS.noseGearX.value + FACTS.wheelBase.value, -2.35, FACTS.wheelTrack.value / 2), v(1, 0, 0.42), 3.6),
    person: [one(v(PERSON.x, GROUND + PERSON.height, PERSON.z), v(-1, 0.1, 0.55), 6.5)],
  }
  return {
    root, scenery: floorPaint(), rotors: engines.map((e) => e.getObjectByName('rotor')!), anchors,
    pieces: { body, tail, wings, pylons, engines, mainGears, noseGear: nose, mainFold: gear.fold, noseFold: nose.fold, person: man, wingLights },
  }
}
