import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Quaternion, Vector3 } from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Point2 } from './airfoil'

/** Mặt cong tham số: (u, v) → điểm. */
export type Surface = (u: number, v: number) => Vector3

/** Mặt song song → mặt gốc. Hai mặt có cùng pháp tuyến nên chỉ cần dò trên mặt gốc, đỡ tính lặp nhiều lần. */
const baseOf = new WeakMap<Surface, Surface>()

/** Pháp tuyến tính bằng sai phân. `flip` đảo chiều nếu nó quay vào trong. */
export function normalOf(surface: Surface, u: number, v: number, flip = false, e = 1e-3): Vector3 {
  const s = baseOf.get(surface) ?? surface
  const du = s(u + e, v).sub(s(u - e, v))
  const dv = s(u, v + e).sub(s(u, v - e))
  return (flip ? dv.cross(du) : du.cross(dv)).normalize()
}

/** Mặt song song, nhô ra ngoài một khoảng `by`. */
export function offsetSurface(surface: Surface, by: number, flip = false): Surface {
  const raised: Surface = (u, v) => surface(u, v).addScaledVector(normalOf(surface, u, v, flip), by)
  baseOf.set(raised, baseOf.get(surface) ?? surface)
  return raised
}

function build(position: number[], index: number[], normal?: number[]) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new Float32BufferAttribute(Array.from({ length: (position.length / 3) * 2 }, () => 0), 2))
  g.setIndex(index)
  if (normal) g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  else g.computeVertexNormals()
  return g
}

/** Miếng phủ ôm theo mặt cong, ví dụ ô cửa sổ. Đường viền phải lồi, tính theo (u, v). */
export function patch(surface: Surface, outline: Point2[], flip = false, rings = 4): BufferGeometry {
  const n = outline.length
  const cu = outline.reduce((s, p) => s + p[0], 0) / n
  const cv = outline.reduce((s, p) => s + p[1], 0) / n
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  // Pháp tuyến lấy từ chính mặt cong, nên miếng nhỏ cũng phản chiếu liền với xung quanh.
  const add = (u: number, v: number) => {
    position.push(...surface(u, v).toArray())
    normal.push(...normalOf(surface, u, v, flip).toArray())
  }
  add(cu, cv)
  for (let k = 1; k <= rings; k++) for (const [u, v] of outline) add(cu + ((u - cu) * k) / rings, cv + ((v - cv) * k) / rings)
  const at = (k: number, i: number) => 1 + (k - 1) * n + (i % n)
  for (let i = 0; i < n; i++) {
    index.push(0, at(1, i), at(1, i + 1))
    for (let k = 1; k < rings; k++) index.push(at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i), at(k + 1, i + 1), at(k, i + 1))
  }
  // Tam giác đầu tiên phải cùng chiều với pháp tuyến, không thì cả miếng bị lật mặt.
  const corner = (i: number) => new Vector3().fromArray(position, i * 3)
  const first = corner(index[1]!).sub(corner(0)).cross(corner(index[2]!).sub(corner(0)))
  if (first.dot(new Vector3().fromArray(normal)) < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!]
  }
  return build(position, index, normal)
}

/** Dải mảnh chạy trên mặt cong, dùng cho khe cửa và đường ghép tấm vỏ. */
export function ribbon(surface: Surface, path: Point2[], width: number, closed = false, flip = false): BufferGeometry {
  const points = path.map(([u, v]) => surface(u, v))
  const n = points.length
  const position: number[] = []
  const index: number[] = []
  points.forEach((p, i) => {
    const before = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]!
    const after = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!
    const side = normalOf(surface, ...path[i]!, flip).cross(after.clone().sub(before)).normalize().multiplyScalar(width / 2)
    position.push(...p.clone().add(side).toArray(), ...p.clone().sub(side).toArray())
  })
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b] = [2 * i, 2 * ((i + 1) % n)]
    index.push(a, a + 1, b, b, a + 1, b + 1)
  }
  return build(position, index)
}

/** Bo tròn góc của một đa giác lồi. */
export function roundCorners(polygon: Point2[], radius: number, steps = 4): Point2[] {
  const n = polygon.length
  return polygon.flatMap((p, i) => {
    const toward = (q: Point2): Point2 => {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1])
      const k = Math.min(0.45, radius / d)
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]
    }
    const a = toward(polygon[(i - 1 + n) % n]!)
    const b = toward(polygon[(i + 1) % n]!)
    return Array.from({ length: steps + 1 }, (_, k): Point2 => {
      const t = k / steps
      const w = [(1 - t) ** 2, 2 * t * (1 - t), t * t] as const
      return [w[0] * a[0] + w[1] * p[0] + w[2] * b[0], w[0] * a[1] + w[1] * p[1] + w[2] * b[1]]
    })
  })
}

/** Chèn thêm điểm để đường dài bám được mặt cong. */
export function densify(path: Point2[], step: number, closed = false): Point2[] {
  const out: Point2[] = []
  const last = closed ? path.length : path.length - 1
  for (let i = 0; i < last; i++) {
    const a = path[i]!
    const b = path[(i + 1) % path.length]!
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  if (!closed) out.push(path.at(-1)!)
  return out
}

/** Thanh tròn nối hai điểm. */
export function rod(a: Vector3, b: Vector3, r0: number, r1 = r0, segments = 20): BufferGeometry {
  const axis = b.clone().sub(a)
  const g = new CylinderGeometry(r1, r0, axis.length(), segments)
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize()))
  const mid = a.clone().add(b).multiplyScalar(0.5)
  return g.translate(mid.x, mid.y, mid.z)
}

/** Giữ cạnh sắc ở chỗ gãy, làm mượt chỗ cong. */
export const crease = (g: BufferGeometry, degrees = 35) => toCreasedNormals(g, (degrees * Math.PI) / 180)

/** Gộp nhiều khối thành một lần vẽ. */
export function merge(geometries: BufferGeometry[]): BufferGeometry {
  const flat = geometries.map((g) => (g.index ? g.toNonIndexed() : g))
  const merged = mergeGeometries(flat)
  if (!merged) throw new Error('merge: các khối không cùng thuộc tính')
  return merged
}
