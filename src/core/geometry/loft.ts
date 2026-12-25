import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Shape, ShapeGeometry, Vector2, Vector3 } from 'three'

/**
 * Căng một mặt qua các vòng điểm. Mọi vòng phải cùng số điểm và cùng thứ tự.
 * Điểm đầu và điểm cuối của vòng không dùng chung pháp tuyến, nên mép sau cánh luôn sắc.
 */
export function loft(rings: Vector3[][], caps: { start?: boolean; end?: boolean } = {}): BufferGeometry {
  const n = rings[0]?.length ?? 0
  if (rings.length < 2 || n < 3 || rings.some((r) => r.length !== n)) {
    throw new Error('loft: cần ít nhất 2 vòng, mỗi vòng ít nhất 3 điểm và bằng nhau')
  }
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  rings.forEach((ring, i) =>
    ring.forEach((p, j) => {
      position.push(p.x, p.y, p.z)
      uv.push(j / (n - 1), i / (rings.length - 1))
    }),
  )
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
    }
  }
  const cap = (ring: Vector3[], flip: boolean) => {
    const base = position.length / 3
    const centre = ring.reduce((s, p) => s.add(p), new Vector3()).divideScalar(n)
    for (const p of [centre, ...ring]) {
      position.push(p.x, p.y, p.z)
      uv.push(0.5, 0.5)
    }
    for (let j = 1; j < n; j++) index.push(base, base + (flip ? j + 1 : j), base + (flip ? j : j + 1))
  }
  if (caps.start) cap(rings[0]!, false)
  if (caps.end) cap(rings.at(-1)!, true)

  // Thể tích có dấu âm nghĩa là các mặt đang quay vào trong: đảo lại.
  if (signedVolume(position, index) < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!]
  }

  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Khối tròn xoay quanh trục x. Biên dạng là các cặp [x, bán kính]. */
export function revolve(profile: [number, number][], segments = 96, start = 0, sweep = Math.PI * 2): BufferGeometry {
  const g = new LatheGeometry(profile.map(([x, r]) => new Vector2(r, x)), segments, start, sweep)
  g.rotateZ(-Math.PI / 2)
  return g
}

/** Làm mượt một biên dạng thưa bằng đường Catmull–Rom, giữ nguyên các điểm đã cho. */
export function smoothProfile(points: [number, number][], perSpan = 8): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[Math.min(points.length - 1, i + 2)]!
    for (let k = 0; k < perSpan; k++) {
      const t = k / perSpan
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(points.at(-1)!)
  return out
}

/** Mặt cắt phẳng của một khối tròn xoay tại góc phi. Biên dạng phải khép kín. */
export function sectionFace(profile: [number, number][], phi: number) {
  const g = new ShapeGeometry(new Shape(profile.map(([x, r]) => new Vector2(x, r))))
  return g.rotateX(Math.atan2(Math.cos(phi), -Math.sin(phi)))
}

export function signedVolume(position: ArrayLike<number>, index: ArrayLike<number>): number {
  const at = (i: number) => new Vector3(position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!)
  let six = 0
  for (let i = 0; i < index.length; i += 3) six += at(index[i]!).dot(at(index[i + 1]!).cross(at(index[i + 2]!)))
  return six / 6
}
