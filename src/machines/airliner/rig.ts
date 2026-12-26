import { BufferGeometry, Group, type Material, Mesh, MeshStandardMaterial, type Object3D, Plane, Quaternion, Vector3 } from 'three'
import { linspace } from '../../core/geometry/curve'
import { patch } from '../../core/geometry/surface'
import { PALETTE } from '../../core/palette'
import type { Aircraft } from './parts/aircraft'
import { buildCabin, buildCoreInternals, buildRadar } from './parts/cabin'
import { buildCowlHalf } from './parts/engine'
import { bellyAt, bottom, hull } from './parts/fuselage'
import { poseGear } from './parts/gear'
import { doubleSided, MATERIALS } from './parts/materials'
import { FIN, finEdges, STAB } from './parts/tail'
import { AILERON } from '../../core/geometry/section'
import { AILERONS, FLAPS, onWing, shapeAt, SLATS, SPOILERS } from './parts/wing'

const DEG = Math.PI / 180
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Xoay một vật quanh bản lề đi qua `at` theo hướng `axis`, rồi dời thêm `shift`. */
function swing(o: Object3D, at: Vector3, axis: Vector3, angle: number, shift = v(0, 0, 0)) {
  o.quaternion.setFromAxisAngle(axis, angle)
  o.position.copy(at).sub(at.clone().applyQuaternion(o.quaternion)).add(shift)
}
const partIn = (o: Object3D, id: string) => o.children.filter((c) => c.userData.part === id)

/** Cửa càng trên vỏ bụng: tấm cửa có bản lề và mảng tối phía sau, chỉ thấy khi cửa mở. */
function bay(surface: (u: number, w: number) => Vector3, u0: number, u1: number, w0: number, w1: number, material: Material) {
  const grid = (lift: number) => patch((u, w) => surface(u, w).add(v(0, -lift, 0)), [
    ...linspace(u0, u1, 10), ...linspace(u1, u1, 10), ...linspace(u1, u0, 10), ...linspace(u0, u0, 10),
  ].map((u, i): [number, number] => [u, i < 11 ? w0 : i < 22 ? w0 + ((w1 - w0) * (i - 11)) / 10 : i < 33 ? w1 : w1 - ((w1 - w0) * (i - 33)) / 10]), false, 6)
  const well = new Mesh(grid(0.004), doubleSided(MATERIALS.dark))
  const door = new Mesh(grid(0.012), doubleSided(material as MeshStandardMaterial))
  return { well, door, hinge: surface(u0, w0), axis: surface(u1, w0).sub(surface(u0, w0)).normalize() }
}

/** Chỉ giữ những tam giác nằm trong khoảng x của một khúc thân, để mỗi khúc không phải vẽ lại cả máy bay. */
function within(g: BufferGeometry, x0: number, x1: number, dx: number): BufferGeometry | null {
  const p = g.getAttribute('position')
  const index = g.index?.array ?? Uint32Array.from({ length: p.count }, (_, i) => i)
  const keep: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    const xs = [0, 1, 2].map((k) => p.getX(index[i + k]!) + dx)
    if (Math.max(...xs) > x0 && Math.min(...xs) < x1) keep.push(index[i]!, index[i + 1]!, index[i + 2]!)
  }
  if (!keep.length) return null
  const cut = new BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes)) cut.setAttribute(name, a)
  return cut.setIndex(keep)
}

/** Độ dời của từng mảnh khi tách hết cỡ, theo mét. Cánh và động cơ dời đối xứng hai bên. */
/** Bản lề vỏ động cơ, tính từ trục động cơ. */
const HINGE_Y = 1.24
const APART = { radome: -8.4, nose: -6.2, tail: 5.4, lift: 3.1, wing: 4.6, engine: v(-1.8, -1.6, 5.4) }
/** Ba mặt cắt chia thân thành bốn khúc. Không phải chỗ nối thật; chọn để thấy rõ bên trong. */
const CUTS = [0.95, 10, 23.9]

export interface Rig {
  /** Cánh tà sau và trước, theo độ. */
  flaps(flap: number, slat: number): void
  /** Góc dựng của năm tấm cản mỗi bên, độ, từ trong ra ngoài. */
  spoilers(angles: readonly number[]): void
  /** Càng đáp, 0 là thu tới 1 là thả. */
  gear(t: number): void
  /** Bánh lái độ cao, độ; dương là mép sau hất lên. */
  elevator(deg: number): void
  /** Cánh liệng, độ; dương là bên trái hất lên, bên phải cụp xuống. */
  ailerons(deg: number): void
  /** Bánh lái hướng, độ; dương là mép sau lệch sang trái. */
  rudder(deg: number): void
  /** Tháo rời, mỗi số từ 0 tới 1. `spread` là độ xòe của các mảnh nhỏ trên cánh. */
  apart(body: number, wing: number, engine: number, spread: number): void
  /** Xẻ dọc vỏ động cơ thứ `i` (0 trái, 1 phải), từ 0 kín tới 1 mở hẳn. Gọi trước `apart`. */
  cowl(i: number, t: number): void
  /** Đèn khoang khách và đèn hiệu, 0 ban ngày tới 1 ban đêm. */
  night(t: number): void
}

export function rigAircraft({ root, pieces }: Aircraft): Rig {
  // --- cánh tà ---
  const surfaces = pieces.wings.flatMap((wing) => [
    ...partIn(wing, 'flaps').flatMap((g) => FLAPS.map(([z0, z1], i) => {
      const [p, q] = [onWing(z0, [0.75, shapeAt(z0).lo(0.75) - 0.02]), onWing(z1, [0.75, shapeAt(z1).lo(0.75) - 0.02])]
      return { mesh: g.children[i]!, at: p, axis: q.sub(p).normalize(), full: 35, sign: -1, shift: i ? v(0.3, -0.05, 0) : v(0.62, -0.12, 0) }
    })),
    ...partIn(wing, 'slats').flatMap((g) => SLATS.map(([z0, z1], i) => {
      const [p, q] = [onWing(z0, [0.1, 0]), onWing(z1, [0.1, 0])]
      return { mesh: g.children[i]!, at: p, axis: q.sub(p).normalize(), full: 27, sign: 1, shift: v(i ? -0.2 : -0.3, i ? -0.09 : -0.14, 0) }
    })),
  ])
  const panels = pieces.wings.flatMap((wing) => partIn(wing, 'spoilers').flatMap((g) => SPOILERS.map(([z0, z1], i) => {
    const [p, q] = [z0, z1].map((z) => onWing(z, [0.665, shapeAt(z).up(0.665)])) as [Vector3, Vector3]
    return { mesh: g.children[i]!, i, at: p, axis: q.sub(p).normalize() }
  })))
  const [rollA, rollB] = AILERONS[0].map((z) => onWing(z, [AILERON, shapeAt(z).up(AILERON) / 2 + shapeAt(z).lo(AILERON) / 2])) as [Vector3, Vector3]
  const rollAxis = rollB.clone().sub(rollA).normalize()
  const rolls = pieces.wings.flatMap((wing) => partIn(wing, 'ailerons').map((g) => ({ mesh: g.children[0]!, side: wing.scale.z < 0 ? -1 : 1 })))
  const elevators = root.children.filter((c) => c.userData.part === 'elevators')
  const hinge = [1, 5.8].map((z) => v(STAB.x + z * STAB.sweepTan + 0.7 * (STAB.root + ((STAB.tip - STAB.root) * z) / STAB.reach), STAB.y + z * Math.tan(STAB.dihedral), z))
  const [rudderFoot, rudderTop] = [0.1, 0.95].map((t) => { const y = FIN.y + t * FIN.reach; return v(finEdges(y).hinge, y, 0) }) as [Vector3, Vector3]
  const rudderAxis = rudderTop.clone().sub(rudderFoot).normalize()
  const hingeAxis = hinge[1]!.clone().sub(hinge[0]!).normalize()

  // --- càng và cửa càng ---
  const belly = bay((x, z) => v(x, bellyAt(x, z), z), 16.95, 18.6, 0.1, 2.08, MATERIALS.cream)
  const chin = bay((x, z) => v(x, hull(x, Math.PI - Math.asin(Math.min(1, z / 1.85))).y, z), 2.98, 4.86, 0.46, 0.02, MATERIALS.cream)
  void bottom
  const bays = [belly, chin].map((b) => {
    const left = new Group()
    left.userData.part = b === belly ? 'mainGear' : 'noseGear'
    left.add(b.well, b.door)
    const right = left.clone()
    right.scale.z = -1
    root.add(left, right)
    return { ...b, sides: [left, right], sign: b === belly ? 1 : -1 }
  })

  // --- các khúc thân ---
  const shells = pieces.body
  // Ba dải sơn của vỏ thân cần thêm mặt trong màu sơn lót.
  const shellParts = new Set(['blue', 'gold', 'cream'])
  const segments = [0, ...CUTS].map((x0, i) => {
    const x1 = CUTS[i] ?? 40
    const planes: Plane[] = []
    if (i > 0) planes.push(new Plane(v(1, 0, 0), -x0))
    if (i < CUTS.length) planes.push(new Plane(v(-1, 0, 0), x1))
    const g = new Group()
    for (const s of shells) {
      const c = s.clone()
      for (const o of c.children.slice()) if (o instanceof Mesh) {
        const part = within(o.geometry, x0, x1, o.position.x)
        if (part) o.geometry = part
        else c.remove(o)
      }
      if (!c.children.length) continue
      c.traverse((o) => {
        if (!(o instanceof Mesh)) return
        const own = (o.material as Material).clone()
        own.clippingPlanes = planes
        o.material = own
      })
      if (c.userData.part === 'fuselage') {
        const lining = new MeshStandardMaterial({ color: PALETTE.primer, roughness: 0.7, side: 1, clippingPlanes: planes })
        for (const o of c.children.slice()) if (o instanceof Mesh && shellParts.has(o.name)) c.add(Object.assign(new Mesh(o.geometry, lining), { name: 'lining' }))
      }
      g.add(c)
    }
    if (i > 0) g.add(buildCabin(x0, x1))
    if (i === 1) g.add(buildRadar())
    g.visible = false
    root.add(g)
    return { g, planes, x0, x1 }
  })
  const internals = pieces.engines.map((e) => {
    const g = buildCoreInternals()
    g.visible = false
    e.add(g)
    return g
  })
  // Vỏ động cơ xẻ đôi: nửa ngoài lật lên quanh bản lề trên đỉnh, nửa trong đứng yên.
  const halves = pieces.engines.map((e, i) => {
    const out = i ? -1 : 1
    const near = new Group()
    const lid = buildCowlHalf(out)
    lid.position.y = -HINGE_Y
    near.position.y = HINGE_Y
    near.add(lid)
    const far = buildCowlHalf(out === 1 ? -1 : 1)
    near.visible = far.visible = false
    e.add(near, far)
    return { near, far, out }
  })
  const opened = [0, 0]
  const cowls = pieces.engines.map((e) => ({
    nacelle: partIn(e, 'nacelle')[0]!, vanes: partIn(e, 'guideVanes')[0]!, core: partIn(e, 'core')[0]!, rotor: e.getObjectByName('rotor')!,
    fan: partIn(e.getObjectByName('rotor')!, 'fan')[0]!, spinner: partIn(e.getObjectByName('rotor')!, 'spinner')[0]!,
  }))
  const engineHome = pieces.engines.map((e) => e.position.clone())
  const [fins, rudders, stabs] = ['fin', 'rudder', 'stabilizer'].map((id) => pieces.tail.filter((t) => t.userData.part === id)) as [Object3D[], Object3D[], Object3D[]]
  const tailLamp = pieces.tail.filter((t) => t.userData.part === 'lights')
  const tailBack = pieces.tail.filter((t) => t.userData.part === 'fuselage')

  // --- đèn ---
  const glass = new Set<MeshStandardMaterial>()
  const lamps = new Set<MeshStandardMaterial>()
  const collectLights = () => root.traverse((o) => {
    if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return
    let p: Object3D | null = o
    while (p && !p.userData.part) p = p.parent
    if (p?.userData.part === 'windows' && o.material.color.getHexString() === MATERIALS.glass.color.getHexString()) glass.add(o.material)
    if (p?.userData.part === 'lights') lamps.add(o.material)
  })
  let gearNow = -1

  return {
    flaps(flap, slat) {
      // Cánh tà trượt ra gần hết trước, rồi mới cụp xuống nhiều.
      for (const s of surfaces) {
        const deg = s.sign < 0 ? flap : slat
        swing(s.mesh, s.at, s.axis, s.sign * deg * DEG, s.shift.clone().multiplyScalar(Math.min(1, (deg / s.full) * 1.6)))
      }
    },
    spoilers(angles) {
      for (const s of panels) swing(s.mesh, s.at, s.axis, angles[s.i]! * DEG)
    },
    gear(t) {
      if (Math.abs(t - gearNow) < 1e-5) return
      gearNow = t
      const up = 1 - t
      // Cửa mở trước, càng gập vào, rồi cửa khép lại.
      const legs = smooth(0.16, 0.84, up)
      const doors = smooth(0, 0.16, up) * (1 - smooth(0.84, 1, up))
      for (const g of pieces.mainGears) { poseGear(g, pieces.mainFold, legs); g.visible = up < 0.985 }
      poseGear(pieces.noseGear, pieces.noseFold, legs)
      pieces.noseGear.visible = up < 0.985
      for (const b of bays) for (const s of b.sides) {
        s.visible = doors > 0.001
        swing(s.children[1]!, b.hinge, b.axis, b.sign * 86 * DEG * doors)
      }
    },
    ailerons(deg) {
      for (const a of rolls) swing(a.mesh, rollA, rollAxis, a.side * deg * DEG)
    },
    rudder(deg) {
      // Hình sen bên phải nằm trong nhóm lật gương, nên phải xoay ngược dấu mới đi cùng tấm bánh lái.
      for (const r of rudders) for (const m of r.children) swing(m, rudderFoot, rudderAxis, -Math.sign(r.scale.z) * deg * DEG)
    },
    elevator(deg) {
      for (const e of elevators) for (const m of e.children) swing(m, hinge[0]!, hingeAxis, deg * DEG)
    },
    cowl(i, t) { opened[i] = t },
    apart(body, wing, engine, spread) {
      const open = body > 1e-3
      for (const s of shells) s.visible = !open
      const up = APART.lift * Math.max(body, wing)
      const shift = [APART.radome * body, APART.nose * body, 0, APART.tail * body]
      segments.forEach((s, i) => {
        s.g.visible = open
        s.g.position.set(shift[i]!, up, 0)
        if (s.planes.length === 2) { s.planes[0]!.constant = -(s.x0 + shift[i]!); s.planes[1]!.constant = s.x1 + shift[i]! }
        else if (i === 0) s.planes[0]!.constant = s.x1 + shift[i]!
        else s.planes[0]!.constant = -(s.x0 + shift[i]!)
      })
      const aft = shift[3]!
      const side = (o: Object3D) => (o.scale.z < 0 ? -1 : 1)
      for (const o of fins) o.position.set(aft + 0.5 * body, up + 2 * body, 0)
      for (const o of rudders) o.position.set(aft + 2.1 * body, up + 2 * body, 0)
      for (const o of stabs) o.position.set(aft + 0.4 * body, up, side(o) * 1.7 * body)
      for (const o of elevators) o.position.set(aft + 1.6 * body, up, side(o) * 1.7 * body)
      for (const o of [...tailLamp, ...tailBack]) o.position.set(aft, up, 0)
      const out = APART.wing * wing
      for (const w of pieces.wings) {
        w.position.set(0, up, side(w) * out)
        const move = (id: string, d: Vector3) => partIn(w, id).forEach((g) => g.position.copy(d).multiplyScalar(spread))
        move('slats', v(-1.7, 0.1, 0.7)); move('flaps', v(2.1, -0.1, -0.7)); move('spoilers', v(0.75, 1.15, 0)); move('ailerons', v(1.7, 0, 0)); move('wingtip', v(0.6, 0.5, 1.7))
      }
      pieces.wingLights.children.forEach((l, i) => { l.userData.home ??= l.position.toArray(); l.position.fromArray(l.userData.home).add(v(0.6 * spread, up + 0.5 * spread, (i ? -1 : 1) * (out + 1.7 * spread))) })
      pieces.pylons.forEach((p) => p.position.set(-0.5 * engine, up - 1.1 * engine, side(p) * (out + (APART.engine.z - APART.wing) * engine)))
      pieces.engines.forEach((e, i) => {
        const s = i ? -1 : 1
        e.position.copy(engineHome[i]!).add(v(APART.engine.x * engine, up + APART.engine.y * engine, s * (out + (APART.engine.z - APART.wing) * engine)))
        const c = cowls[i]!
        c.spinner.position.x = -3.5 * engine
        c.fan.position.x = -2.5 * engine
        c.nacelle.position.x = -0.4 * engine
        c.vanes.position.x = 1.55 * engine
        c.core.position.x = 4.9 * engine
        internals[i]!.visible = engine > 0.01
        internals[i]!.position.x = 2.55 * engine
        // Xẻ vỏ: chỉ hai nửa vỏ cử động, các khối khác vẫn nằm tách ra như cũ.
        const { near, far, out: away } = halves[i]!
        const t = smooth(0, 1, opened[i]!)
        c.nacelle.visible = t <= 0
        near.visible = far.visible = t > 0
        near.position.x = far.position.x = c.nacelle.position.x
        near.rotation.x = -away * 118 * DEG * t
      })
    },
    night(t) {
      if (!glass.size) collectLights()
      for (const g of glass) { g.emissive.set('#ffd49a'); g.emissiveIntensity = 0.85 * t }
      for (const l of lamps) l.emissiveIntensity = 0.45 + 3 * t
    },
  }
}
void Quaternion
