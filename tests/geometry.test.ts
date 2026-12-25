import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { naca4 } from '../src/core/geometry/airfoil'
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
