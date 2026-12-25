import { BoxGeometry, type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, Shape, Vector2, Vector3 } from 'three'
import { linspace, range } from '../../../core/geometry/curve'
import { revolve, smoothProfile } from '../../../core/geometry/loft'
import { crease, merge, rod } from '../../../core/geometry/surface'
import { FACTS, GROUND } from '../spec'
import { fleetNumber } from './livery'
import { MATERIALS } from './materials'

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)

const orient = <T>(s: number, list: T[]) => (s < 0 ? list.toReversed() : list)

/** Bánh xe nằm quanh trục z, tâm ở gốc. Trả về lốp và mâm. */
function wheel(diameter: number, width: number): { tyre: BufferGeometry; rim: BufferGeometry; bolts: BufferGeometry } {
  const [R, w] = [diameter / 2, width / 2]
  const rimR = R * 0.52
  const tyre = revolve(smoothProfile([[-w * 0.72, rimR], [-w * 0.98, rimR + (R - rimR) * 0.42], [-w * 0.86, R * 0.94], [-w * 0.5, R * 0.995], [0, R], [w * 0.5, R * 0.995], [w * 0.86, R * 0.94], [w * 0.98, rimR + (R - rimR) * 0.42], [w * 0.72, rimR]], 5), 56)
  const grooves = [-0.42, -0.14, 0.14, 0.42].map((k) => revolve([[k * w - 0.007, R * 0.98], [k * w - 0.007, R + 0.0015], [k * w + 0.007, R + 0.0015], [k * w + 0.007, R * 0.98]], 56))
  // Mặt bên kia phải vẽ ngược thứ tự để pháp tuyến vẫn hướng ra ngoài.
  const face = (s: number) => crease(revolve(orient(s, [[s * w * 0.7, rimR + 0.004], [s * w * 0.78, rimR - 0.004], [s * w * 0.74, rimR * 0.86], [s * w * 0.42, rimR * 0.74], [s * w * 0.5, rimR * 0.42], [s * w * 0.86, rimR * 0.34], [s * w * 0.86, 0.0001]].map((p) => p as [number, number])), 40), 30)
  const bolts = range(10).flatMap((i) => [1, -1].map((s) => {
    const a = (i / 10) * Math.PI * 2
    const r = rimR * 0.6
    return rod(v(s * w * 0.44, r * Math.cos(a), r * Math.sin(a)), v(s * w * 0.56, r * Math.cos(a), r * Math.sin(a)), rimR * 0.055, rimR * 0.055, 8)
  }))
  const turn = (g: BufferGeometry) => g.rotateY(Math.PI / 2)
  return { tyre: turn(merge([tyre, ...grooves])), rim: turn(merge([face(1), face(-1)])), bolts: turn(merge(bolts)) }
}

function wheelPair(diameter: number, width: number, spacing: number, axle: Vector3): Mesh[] {
  const w = wheel(diameter, width)
  return [1, -1].flatMap((s) => (([['tyre', MATERIALS.rubber], ['rim', MATERIALS.steel], ['bolts', MATERIALS.dark]] as const).map(([k, material]) => {
    const m = new Mesh(w[k], material)
    m.position.copy(axle).add(v(0, 0, (s * spacing) / 2))
    return m
  })))
}

/** Khớp chữ V giữ cho bánh không xoay quanh trục giảm xóc. */
const torqueLink = (hi: Vector3, lo: Vector3, reach: number) => {
  const knee = hi.clone().add(lo).multiplyScalar(0.5).add(v(reach, 0, 0))
  return [-0.05, 0.05].flatMap((z) => [rod(hi.clone().add(v(0, 0, z)), knee, 0.026, 0.02, 10), rod(knee, lo.clone().add(v(0, 0, z)), 0.02, 0.026, 10)])
}

export function buildMainGear(): Group {
  const g = new Group()
  g.userData.part = 'mainGear'
  const z = FACTS.wheelTrack.value / 2
  const x = FACTS.noseGearX.value + FACTS.wheelBase.value
  const D = FACTS.mainWheel.value
  const axle = v(x, GROUND + D / 2, z)
  const head = v(x - 0.12, -0.95, z + 0.06)
  const along = (t: number) => head.clone().lerp(axle, t)
  const steel = [
    rod(head, along(0.62), 0.145, 0.135, 28), rod(along(0.6), along(0.66), 0.165, 0.165, 28), rod(along(0.02), along(0.1), 0.185, 0.175, 28),
    rod(axle.clone().add(v(0, 0, -0.62)), axle.clone().add(v(0, 0, 0.62)), 0.075, 0.075, 20), rod(along(0.95), axle.clone().add(v(0, -0.06, 0)), 0.13, 0.13, 22),
    // Thanh giằng ngang gập đôi khi thu càng.
    rod(along(0.5), v(x - 0.1, -1.62, z - 1.02), 0.05, 0.05, 14), rod(v(x - 0.1, -1.62, z - 1.02), v(x - 0.12, -1.2, 1.95), 0.055, 0.055, 14),
    rod(v(x - 0.1, -1.62, z - 1.02), along(0.12), 0.03, 0.03, 10),
    ...torqueLink(along(0.64).add(v(0.12, 0, 0)), along(0.94).add(v(0.1, 0, 0)), 0.36),
  ]
  const brakes = [1, -1].map((s) => rod(axle.clone().add(v(0, 0, s * 0.12)), axle.clone().add(v(0, 0, s * 0.3)), 0.21, 0.21, 28))
  const hoses = [-1, 1].map((s) => rod(along(0.2).add(v(-0.16, 0, s * 0.05)), along(0.9).add(v(-0.13, 0, s * 0.07)), 0.013, 0.013, 8))
  // Tấm che gắn vào chân càng, trên rộng dưới hẹp.
  const cover = new Shape([[-0.62, 0.86], [0.55, 0.86], [0.3, -0.86], [-0.2, -0.86]].map(([a, b]) => new Vector2(a, b)))
  const door = new ExtrudeGeometry(cover, { depth: 0.035, bevelEnabled: false }).translate(x - 0.06, -1.93, z + 0.31)
  g.add(new Mesh(merge(steel), MATERIALS.gear), new Mesh(rod(along(0.6), along(0.95), 0.088, 0.088, 28), MATERIALS.chrome),
    new Mesh(merge([...brakes, ...hoses]), MATERIALS.dark), new Mesh(door, MATERIALS.wing),
    ...wheelPair(D, FACTS.mainWheelWidth.value, FACTS.mainWheelSpacing.value, axle))
  return g
}

export function buildNoseGear(): Group {
  const g = new Group()
  g.userData.part = 'noseGear'
  const x = FACTS.noseGearX.value
  const D = FACTS.noseWheel.value
  const axle = v(x, GROUND + D / 2, 0)
  const head = v(x + 0.22, -1.62, 0)
  const along = (t: number) => head.clone().lerp(axle, t)
  const frame = [
    rod(head, along(0.62), 0.1, 0.095, 24), rod(along(0.58), along(0.66), 0.12, 0.12, 24),
    rod(axle.clone().add(v(0, 0, -0.34)), axle.clone().add(v(0, 0, 0.34)), 0.05, 0.05, 16), rod(along(0.95), axle, 0.085, 0.085, 18),
    ...[-1, 1].map((s) => rod(along(0.5), v(x - 0.95, -1.9, s * 0.16), 0.035, 0.035, 12)),
    ...torqueLink(along(0.64).add(v(0.08, 0, 0)), along(0.94).add(v(0.06, 0, 0)), 0.25),
    ...[-1, 1].map((s) => rod(along(0.4).add(v(-0.06, 0, s * 0.2)), along(0.4).add(v(0.06, 0, s * 0.2)), 0.032, 0.032, 10)),
  ]
  const lamps = linspace(-1, 1, 1).map((s) => {
    const c = along(0.42)
    const m = new CylinderGeometry(0.085, 0.06, 0.07, 24)
    m.rotateZ(Math.PI / 2)
    return m.translate(c.x - 0.13, c.y, s * 0.17)
  })
  // Hai cửa lớn phía trước đóng lại sau khi thả càng. Chỉ còn hai cửa nhỏ phía sau, mang ba số cuối của số đăng ký.
  const plate = { x: x + 0.34, y: -2.28, z: 0.36, w: 0.52, h: 0.46 }
  const doors = [1, -1].map((s) => new BoxGeometry(plate.w, plate.h, 0.028).translate(plate.x, plate.y, s * plate.z))
  const onPlate = (g: BufferGeometry, s: number, y: number) => g.rotateY(s === 1 ? 0 : Math.PI).translate(plate.x, y, s * (plate.z + 0.018))
  const numbers = [1, -1].map((s) => onPlate(fleetNumber(0.36), s, plate.y - 0.02))
  const stripes = [1, -1].map((s) => new BoxGeometry(plate.w, 0.09, 0.032).translate(plate.x, plate.y - plate.h / 2 + 0.045, s * plate.z))
  g.add(new Mesh(merge(frame), MATERIALS.gear), new Mesh(rod(along(0.6), along(0.95), 0.06, 0.06, 24), MATERIALS.chrome),
    new Mesh(merge(lamps), MATERIALS.lamp), new Mesh(merge(doors), MATERIALS.gear), new Mesh(merge(numbers), MATERIALS.darkMark), new Mesh(merge(stripes), MATERIALS.redMark),
    ...wheelPair(D, FACTS.noseWheelWidth.value, FACTS.noseWheelSpacing.value, axle))
  return g
}
