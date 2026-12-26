import { BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { linspace, range } from '../../../core/geometry/curve'
import { loft, revolve } from '../../../core/geometry/loft'
import { merge, normalOf } from '../../../core/geometry/surface'
import { PALETTE } from '../../../core/palette'
import { hull, mid, skin } from './fuselage'

const m = (color: string, roughness: number, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness })
const primer = m('#9aa85a', 0.62, 0.1)
primer.side = DoubleSide
// Khung nhìn nghiêng gần như một sợi chỉ, độ sâu tính ra dễ lệch và lộ qua vỏ. Đẩy lùi nó một chút cho chắc.
Object.assign(primer, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })
const floor = m('#6f7d86', 0.85)
floor.side = DoubleSide
const seat = m('#2f6f86', 0.8)
const trim = m('#d8c08c', 0.7)
const metal = m('#aeb5b6', 0.4, 0.7)
const bin = m('#eef0ec', 0.5)
bin.side = DoubleSide

/** Khung thân cách nhau đúng bằng bước cửa sổ, nên mỗi ô cửa nằm giữa hai khung. */
export const FRAME_STEP = 0.533
const FLOOR_Y = -0.42
/** Khoang khách: hàng ghế đầu, hàng cuối. */
const CABIN = { from: 6.6, to: 28.9, rows: 29 }

const inside = (x: number, a: number, depth: number) => hull(x, a).addScaledVector(normalOf(hull, Math.max(x, 0.01), a, true), -depth)
/** Điểm trên vỏ trong ở độ cao y, bên trái. */
function wallAt(x: number, y: number) {
  let [lo, hi] = [0, Math.PI]
  for (let i = 0; i < 24; i++) { const a = (lo + hi) / 2; if (inside(x, a, 0.05).y > y) lo = a; else hi = a }
  return inside(x, lo, 0.05).z
}

/** Một khung vành: bản lưới đứng và mép trong, vẽ bằng dải mỏng chạy quanh thân. */
function frame(x: number): BufferGeometry {
  const angles = linspace(-Math.PI, Math.PI, 72)
  return loft(angles.map((a) => {
    const [o, i] = [inside(x, a, 0.012), inside(x, a, 0.115)]
    return [o.clone().add(new Vector3(-0.012, 0, 0)), i.clone().add(new Vector3(-0.012, 0, 0)), i.clone().add(new Vector3(0.045, 0, 0)), i.clone().add(new Vector3(0.012, 0.0, 0)), o.clone().add(new Vector3(0.012, 0, 0))]
  }))
}

/** Khung, sàn, ghế và hộc hành lý. Chỉ hiện khi thân được tách ra. */
export function buildCabin(x0: number, x1: number): Group {
  const g = new Group()
  g.userData.part = 'fuselage'
  const frames = range(80).map((i) => 1.9 + i * FRAME_STEP).filter((x) => x > x0 + 0.03 && x < Math.min(x1 - 0.03, 35.6))
  if (frames.length) g.add(new Mesh(merge(frames.map(frame)), primer))
  // Dầm dọc giữ vỏ giữa các khung.
  const [s0, s1] = [Math.max(2.2, x0 + 0.02), Math.min(35, x1 - 0.02)]
  if (s1 > s0) {
    const xs = linspace(s0, s1, Math.max(2, Math.round((s1 - s0) / 0.5)))
    g.add(new Mesh(merge(linspace(-Math.PI, Math.PI, 40).slice(1).map((a) => loft(xs.map((x) => {
      const [p, q] = [inside(x, a, 0.012), inside(x, a, 0.05)]
      const w = new Vector3(0, 0, 0.012).applyAxisAngle(new Vector3(1, 0, 0), -a)
      return [p.clone().sub(w), q.clone().sub(w), q.clone().add(w), p.clone().add(w)]
    })))), primer))
  }
  const [f0, f1] = [Math.max(3.9, x0), Math.min(31, x1)]
  if (f1 > f0) {
    const xs = linspace(f0, f1, Math.max(1, Math.round(f1 - f0)))
    g.add(new Mesh(loft(xs.map((x) => { const w = wallAt(x, FLOOR_Y) - 0.06; return [new Vector3(x, FLOOR_Y, -w), new Vector3(x, FLOOR_Y, w), new Vector3(x, FLOOR_Y - 0.05, w), new Vector3(x, FLOOR_Y - 0.05, -w), new Vector3(x, FLOOR_Y, -w)] }), { start: true, end: true }), floor))
    const beams = frames.filter((x) => x > f0 && x < f1).map((x) => new BoxGeometry(0.05, 0.13, 2 * wallAt(x, FLOOR_Y - 0.1) - 0.1).translate(x, FLOOR_Y - 0.115, 0))
    const legs = frames.filter((x) => x > f0 && x < f1).flatMap((x) => [1, -1].map((s) => { const y = mid(x) - 1.72; return new CylinderGeometry(0.022, 0.022, FLOOR_Y - 0.15 - y, 8).translate(x, (FLOOR_Y - 0.15 + y) / 2, s * 0.95) }))
    if (beams.length) g.add(new Mesh(merge([...beams, ...legs]), primer))
  }
  // Vách ngăn khoang dưới sàn ở khúc giữa, nơi có thùng nhiên liệu và hố càng.
  if (x0 > 5 && x1 < 30) for (const x of [x0 + 0.32, x1 - 0.32]) {
    const low = linspace(0.5, 1, 24).map((t) => inside(x, t * Math.PI, 0.02)).filter((p) => p.y < FLOOR_Y - 0.06)
    const w = wallAt(x, FLOOR_Y - 0.06)
    const ring = [new Vector3(x, FLOOR_Y - 0.06, w), ...low, ...low.toReversed().map((p) => p.clone().setZ(-p.z)), new Vector3(x, FLOOR_Y - 0.06, -w)]
    g.add(new Mesh(loft([ring, ring.map((p) => p.clone().add(new Vector3(0.04, 0, 0)))], { start: true, end: true }), primer))
  }
  // Ghế: đệm, lưng và tựa đầu; ba ghế mỗi bên lối đi.
  const step = (CABIN.to - CABIN.from) / CABIN.rows
  const places = range(CABIN.rows).map((i) => CABIN.from + i * step).filter((x) => x - 0.45 > x0 && x + 0.35 < x1)
    .flatMap((x) => [1, -1].flatMap((s) => [0.5, 0.96, 1.42].map((z) => new Matrix4().makeTranslation(x, FLOOR_Y, s * z))))
  if (places.length) {
    const cushion = merge([
      new RoundedBoxGeometry(0.46, 0.13, 0.43, 3, 0.05).translate(0, 0.43, 0),
      new RoundedBoxGeometry(0.12, 0.72, 0.43, 3, 0.05).rotateZ(-0.18).translate(0.27, 0.78, 0),
    ].map((q) => q.index ? q.toNonIndexed() : q))
    const head = new RoundedBoxGeometry(0.1, 0.19, 0.34, 3, 0.04).rotateZ(-0.18).translate(0.315, 1.08, 0)
    const rest = merge([new BoxGeometry(0.4, 0.04, 0.04).translate(0.02, 0.62, 0.225), new BoxGeometry(0.4, 0.04, 0.04).translate(0.02, 0.62, -0.225), new BoxGeometry(0.05, 0.38, 0.05).translate(-0.1, 0.2, 0.12), new BoxGeometry(0.05, 0.38, 0.05).translate(0.16, 0.2, -0.12)])
    for (const [geometry, material] of [[cushion, seat], [head, trim], [rest, metal]] as const) {
      const mesh = new InstancedMesh(geometry, material, places.length)
      places.forEach((p, i) => mesh.setMatrixAt(i, p))
      mesh.computeBoundingSphere()
      g.add(mesh)
    }
  }
  // Hộc hành lý trên đầu, chạy dọc hai bên trần.
  const [b0, b1] = [Math.max(6.2, x0 + 0.02), Math.min(29.2, x1 - 0.02)]
  if (b1 > b0) {
    const profile: [number, number][] = [[1.72, 1.02], [1.36, 0.98], [1.08, 1.06], [0.98, 1.28], [1.06, 1.45], [1.4, 1.42]]
    g.add(new Mesh(merge([1, -1].map((s) => loft([b0, b1].map((x) => [...profile, profile[0]!].map(([z, y]) => new Vector3(x, y, s * z))), { start: true, end: true }))), bin))
  }
  return g
}

/** Sau chụp ra-đa: vách ngăn và tấm ăng-ten ra-đa thời tiết. */
export function buildRadar(): Group {
  const g = new Group()
  g.userData.part = 'fuselage'
  const c = mid(0.95)
  const wall = linspace(0, 2 * Math.PI, 64).map((a) => skin(0.97, a).sub(new Vector3(0, c, 0)).multiplyScalar(0.985).add(new Vector3(0.02, c, 0)))
  g.add(new Mesh(loft([wall, wall.map((p) => p.clone().add(new Vector3(0.05, 0, 0)))], { start: true, end: true }), primer))
  const dish = merge([new CylinderGeometry(0.36, 0.36, 0.035, 48).rotateZ(Math.PI / 2), new CylinderGeometry(0.07, 0.1, 0.26, 20).rotateZ(Math.PI / 2).translate(0.15, 0, 0)])
  g.add(new Mesh(dish.translate(0.68, c, 0), metal))
  const ribs = merge(linspace(-0.28, 0.28, 8).map((y) => new BoxGeometry(0.012, 0.02, 2 * Math.sqrt(0.34 ** 2 - y * y)).translate(0.655, c + y, 0)))
  g.add(new Mesh(ribs, bin))
  return g
}

const DEG = Math.PI / 180
/**
 * Ruột động cơ, trục x, cùng gốc tọa độ với động cơ. Số tầng theo EASA IM.E.093: 3 tầng nén thấp áp, 8 tầng nén
 * cao áp, 2 tầng tua-bin cao áp, 3 tầng tua-bin thấp áp. Kích thước từng tầng là phỏng dựng.
 */
export function buildCoreInternals(): Group {
  const g = new Group()
  g.userData.part = 'core'
  const cold = m('#b9c0c3', 0.3, 0.9)
  const warm = m('#8f8376', 0.38, 0.85)
  const drum = m('#5b6265', 0.45, 0.7)
  const hot = new MeshStandardMaterial({ color: '#8a4b34', emissive: PALETTE.hotGas, emissiveIntensity: 0.55, roughness: 0.5, metalness: 0.4, side: DoubleSide })
  g.add(new Mesh(revolve([[1.35, 0.001], [1.36, 0.2], [1.5, 0.33], [1.8, 0.34], [1.9, 0.2], [2.7, 0.24], [2.72, 0.13], [3.02, 0.13], [3.04, 0.25], [3.25, 0.25], [3.28, 0.2], [3.72, 0.24], [3.74, 0.001]], 48), drum))
  const ring = (x: number, r0: number, r1: number, count: number, chord: number, material: MeshStandardMaterial, lean: number) => {
    const blade = new BoxGeometry(chord, r1 - r0, 0.008).rotateY(lean * DEG).translate(0, (r0 + r1) / 2, 0)
    const mesh = new InstancedMesh(blade, material, count)
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new Matrix4().makeRotationX((i / count) * Math.PI * 2).setPosition(x, 0, 0))
    mesh.computeBoundingSphere()
    g.add(mesh)
    g.add(new Mesh(revolve([[x - chord * 0.3, r1], [x + chord * 0.3, r1], [x + chord * 0.3, r1 + 0.012], [x - chord * 0.3, r1 + 0.012]], 64), material))
  }
  range(3).forEach((i) => ring(1.5 + i * 0.13, 0.33, 0.5 - i * 0.015, 46, 0.075, cold, 40))
  range(8).forEach((i) => ring(1.98 + i * 0.088, 0.2 + i * 0.005, 0.37 - i * 0.012, 52, 0.05, cold, 35))
  range(2).forEach((i) => ring(3.09 + i * 0.1, 0.25, 0.345, 60, 0.05, warm, -40))
  range(3).forEach((i) => ring(3.36 + i * 0.13, 0.22, 0.42 + i * 0.025, 56, 0.07, warm, -38))
  // Buồng đốt hình vành khuyên, chỗ nóng nhất của động cơ.
  g.add(new Mesh(revolve([[2.72, 0.24], [2.76, 0.33], [2.86, 0.37], [2.98, 0.35], [3.04, 0.31], [3.02, 0.26], [2.9, 0.2], [2.78, 0.2], [2.72, 0.24]], 64), hot))
  const nozzles = new InstancedMesh(new CylinderGeometry(0.014, 0.014, 0.12, 8), cold, 16)
  range(16).forEach((i) => nozzles.setMatrixAt(i, new Matrix4().makeRotationX((i / 16) * Math.PI * 2).multiply(new Matrix4().makeTranslation(2.79, 0.4, 0))))
  nozzles.computeBoundingSphere()
  g.add(nozzles)
  return g
}
