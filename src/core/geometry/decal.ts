import { BufferGeometry, Float32BufferAttribute, Shape, ShapeGeometry, ShapePath, Vector2, Vector3 } from 'three'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import type { Point2 } from './airfoil'
import { normalOf, type Surface } from './surface'

/** Hình phẳng đã chia tam giác: cứ ba điểm là một tam giác. */
export type Flat = Point2[]

/** Đọc đường dẫn SVG gồm các lệnh tuyệt đối M, L, Q, C, Z. */
export function parsePath(d: string): Shape[] {
  const path = new ShapePath()
  for (const [, op, args] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = args!.trim().split(/\s+/).map(Number)
    if (op === 'M') path.moveTo(n[0]!, n[1]!)
    else if (op === 'L') path.lineTo(n[0]!, n[1]!)
    else if (op === 'Q') path.quadraticCurveTo(n[0]!, n[1]!, n[2]!, n[3]!)
    else if (op === 'C') for (let i = 0; i < n.length; i += 6) path.bezierCurveTo(n[i]!, n[i + 1]!, n[i + 2]!, n[i + 3]!, n[i + 4]!, n[i + 5]!)
  }
  // Xếp nét viền và lỗ theo quan hệ nằm trong nhau, không dựa vào chiều vẽ vì mỗi nguồn vẽ một kiểu.
  const loops = path.subPaths.map((p) => p.getPoints(8)).filter((p) => p.length > 3)
  const inside = (p: Vector2, loop: Vector2[]) => loop.reduce((hit, a, i) => {
    const b = loop[(i + 1) % loop.length]!
    return (a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !hit : hit
  }, false)
  const parents = loops.map((loop, i) => loops.flatMap((other, k) => (k !== i && inside(loop[0]!, other) ? [k] : [])))
  return loops.flatMap((loop, i) => {
    if (parents[i]!.length % 2) return []
    const shape = new Shape(loop)
    shape.holes.push(...loops.filter((_, k) => parents[k]!.length === parents[i]!.length + 1 && parents[k]!.includes(i)).map((h) => new Shape(h)))
    return [shape]
  })
}

const points = (g: BufferGeometry): Flat => {
  const position = g.getAttribute('position')
  return Array.from({ length: position.count }, (_, i): Point2 => [position.getX(i), position.getY(i)])
}

/** Chia nhỏ tới khi không cạnh nào dài quá `step`. */
export function refine(flat: Flat, step: number): Flat {
  if (!flat.length) return flat
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(flat.flatMap(([u, v]) => [u, v, 0]), 3))
  return points(new TessellateModifier(step, 12).modify(g))
}

/** Chia hình phẳng thành tam giác có cạnh không quá `step`, để khi dán lên mặt cong nó không bị phồng. */
export const flatten = (shapes: Shape | Shape[], place: (p: Point2) => Point2, step: number): Flat =>
  refine(points(new ShapeGeometry(shapes, 1).toNonIndexed()).map(place), step)

export const polygon = (points: Point2[], step: number): Flat =>
  flatten(new Shape(points.map(([x, y]) => new Vector2(x, y))), (p) => p, step)

/** Giữ lại phần có `keep(u, v)` ≥ 0, cắt ngang tam giác nằm vắt qua ranh giới. */
export function clip(flat: Flat, keep: (u: number, v: number) => number): Flat {
  const out: Flat = []
  for (let i = 0; i < flat.length; i += 3) {
    const tri = [flat[i]!, flat[i + 1]!, flat[i + 2]!]
    const f = tri.map(([u, v]) => keep(u, v))
    const cut: Point2[] = []
    for (let k = 0; k < 3; k++) {
      const [a, b, fa, fb] = [tri[k]!, tri[(k + 1) % 3]!, f[k]!, f[(k + 1) % 3]!]
      if (fa >= 0) cut.push(a)
      if (fa >= 0 !== fb >= 0) {
        const t = fa / (fa - fb)
        cut.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
    }
    for (let k = 1; k < cut.length - 1; k++) out.push(cut[0]!, cut[k]!, cut[k + 1]!)
  }
  return out
}

/** Dán hình phẳng lên mặt cong. Tọa độ của hình là (u, v) của mặt; pháp tuyến lấy từ chính mặt đó. */
export function drape(flat: Flat, surface: Surface, flip = false): BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  // Đỉnh chung của các tam giác chỉ tính một lần, vì mỗi lần dò mặt cong khá tốn.
  const seen = new Map<string, number>()
  const vertex = ([u, v]: Point2) => {
    const key = `${u.toFixed(5)},${v.toFixed(5)}`
    let i = seen.get(key)
    if (i === undefined) {
      i = position.length / 3
      seen.set(key, i)
      position.push(...surface(u, v).toArray())
      normal.push(...normalOf(surface, u, v, flip).toArray())
    }
    return i
  }
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  for (let i = 0; i < flat.length; i += 3) {
    const [ia, ib, ic] = [vertex(flat[i]!), vertex(flat[i + 1]!), vertex(flat[i + 2]!)]
    if (ia === ib || ib === ic || ia === ic) continue
    a.fromArray(position, ia * 3)
    b.fromArray(position, ib * 3).sub(a)
    c.fromArray(position, ic * 3).sub(a)
    if (b.cross(c).dot(n.fromArray(normal, ia * 3)) < 0) index.push(ia, ic, ib)
    else index.push(ia, ib, ic)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2))
  return g.setIndex(index)
}
