import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { naca4 } from '../src/core/geometry/airfoil'
import { clip, drape, flatten, parsePath, polygon, type Flat } from '../src/core/geometry/decal'
import { loft, revolve, signedVolume, smoothProfile } from '../src/core/geometry/loft'

const volume = (g: ReturnType<typeof loft>) => signedVolume(g.attributes.position!.array, g.index!.array)

describe('biên dạng cánh', () => {
  it('NACA 0012 dày đúng 12% dây cung, ở khoảng 30% dây cung', () => {
    const upper = naca4(0, 0, 0.12, 200).slice(0, 201)
    const [x, y] = upper.reduce((m, p) => (p[1] > m[1] ? p : m))
    expect(2 * y).toBeCloseTo(0.12, 3)
    expect(x).toBeCloseTo(0.3, 1)
  })
})

describe('căng mặt', () => {
  const square = (z: number) => [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(([x, y]) => new Vector3(x, y, z))
  it('cho thể tích dương dù vòng điểm chạy chiều nào', () => {
    const caps = { start: true, end: true }
    expect(volume(loft([square(0), square(2)], caps))).toBeCloseTo(2, 6)
    expect(volume(loft([square(2), square(0)], caps))).toBeCloseTo(2, 6)
  })
  it('từ chối các vòng không cùng số điểm', () => {
    expect(() => loft([square(0), square(1).slice(1)])).toThrow()
  })
})

describe('khối tròn xoay', () => {
  it('nằm dọc trục x và có pháp tuyến hướng ra ngoài', () => {
    const g = revolve([[0, 1], [3, 1]], 24)
    g.computeBoundingBox()
    expect(g.boundingBox!.min.x).toBeCloseTo(0)
    expect(g.boundingBox!.max.x).toBeCloseTo(3)
    const [p, n] = [g.attributes.position!, g.attributes.normal!]
    for (let i = 0; i < p.count; i++) expect(p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i)).toBeGreaterThan(0.99)
  })
  it('làm mượt vẫn đi qua các điểm đã cho', () => {
    const points: [number, number][] = [[0, 1], [1, 3], [2, 2]]
    const smooth = smoothProfile(points, 4)
    for (const p of points) expect(smooth).toContainEqual(p)
  })
})

describe('hình dán lên mặt cong', () => {
  const area = (f: Flat) => {
    let sum = 0
    for (let i = 0; i < f.length; i += 3) {
      const [a, b, c] = [f[i]!, f[i + 1]!, f[i + 2]!]
      sum += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
    }
    return sum
  }
  const square = 'M0 0L4 0L4 4L0 4Z'
  const hole = 'M1 1L3 1L3 3L1 3Z'
  it('đọc đúng hình có lỗ, dù lỗ vẽ cùng chiều với viền ngoài', () => {
    const shapes = parsePath(square + hole)
    expect(shapes).toHaveLength(1)
    expect(area(flatten(shapes, (p) => p, 0.5))).toBeCloseTo(12, 6)
  })
  it('cắt theo ranh giới giữ đúng phần diện tích', () => {
    const flat = polygon([[0, 0], [4, 0], [4, 4], [0, 4]], 0.5)
    expect(area(clip(flat, (x) => 1.3 - x))).toBeCloseTo(5.2, 6)
    expect(area(clip(flat, (x) => 1.3 - x)) + area(clip(flat, (x) => x - 1.3))).toBeCloseTo(16, 6)
  })
  it('mọi tam giác quay mặt ra ngoài, kể cả khi hình bị lật', () => {
    const tube = (u: number, a: number) => new Vector3(u, Math.cos(a), Math.sin(a))
    for (const s of [1, -1]) {
      const g = drape(polygon([[0, 0.2 * s], [1, 0.2 * s], [1, 0.9 * s], [0, 0.9 * s]], 0.2), tube, true)
      const [p, n, index] = [g.attributes.position!, g.attributes.normal!, g.index!]
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, index.getX(i + k))) as [Vector3, Vector3, Vector3]
        const face = b.sub(a).cross(c.sub(a))
        expect(face.dot(new Vector3().fromBufferAttribute(n, index.getX(i)))).toBeGreaterThan(0)
        expect(new Vector3(0, a.y, a.z).dot(face)).toBeGreaterThan(0)
      }
    }
  })
})
