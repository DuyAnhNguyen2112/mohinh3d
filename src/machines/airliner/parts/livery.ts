import { Group, Mesh, type MeshStandardMaterial, Vector3 } from 'three'
import type { Point2 } from '../../../core/geometry/airfoil'
import { linspace } from '../../../core/geometry/curve'
import { clip, drape, type Flat, flatten, parsePath, polygon, refine } from '../../../core/geometry/decal'
import { densify, merge, offsetSurface, patch, type Surface } from '../../../core/geometry/surface'
import { FLEET_NUMBER, LOTUS, MARK_LOTUS, MARK_WORDS, REGISTRATION, SKYTEAM, TYPE_NAME } from '../livery/shapes'
import { angleAt, proud, skinTop } from './fuselage'
import { MATERIALS } from './materials'
import { finEdges, finHalf, RUDDER_Y } from './tail'

const part = (id: string, ...meshes: Mesh[]) => {
  const g = new Group()
  g.userData.part = id
  g.add(...meshes)
  return g
}

/** Bán kính trung bình của thân, dùng để đổi bề cao trên giấy thành góc trên vỏ. */
const BEND = 2.02

/**
 * Dán một hình lên hông thân. `x`, `y` là điểm gốc của hình trên thân; `k` là số mét ứng với một đơn vị.
 * Hai bên đều đọc xuôi từ trái sang phải, nên bên phải thân hình chạy từ đuôi về mũi.
 */
function onSide(side: 1 | -1, path: string, x: number, y: number, k: number, material: MeshStandardMaterial, bend = BEND) {
  const flat = flatten(parsePath(path), ([px, py]) => [x + side * px * k, py * k], 0.14)
  const placed = flat.map(([u, h]): Point2 => [u, side * (angleAt(u, y) - h / bend)])
  return new Mesh(drape(placed, proud(0.0045), true), material)
}

/** Chữ và biểu tượng trên thân, vị trí đo từ ảnh. */
export function buildTitles(): Group {
  const meshes = ([1, -1] as const).flatMap((s) => {
    /** Điểm bắt đầu đọc: mép gần mũi ở bên trái, mép gần đuôi ở bên phải. */
    const start = (x0: number, x1: number) => (s === 1 ? x0 : x1)
    return [
      onSide(s, MARK_LOTUS, start(6.1, 16.22), 1.04, 10.12e-4, MATERIALS.goldMark),
      onSide(s, MARK_WORDS, start(6.1, 16.22), 1.04, 10.12e-4, MATERIALS.whiteMark),
      onSide(s, SKYTEAM, 3.85, 0.68, 0.39e-3, MATERIALS.whiteMark, 1.8),
      onSide(s, REGISTRATION.path, start(26.72, 26.72 + REGISTRATION.width * 2.55e-4), 1.05, 2.55e-4, MATERIALS.whiteMark),
      onSide(s, TYPE_NAME.path, start(26.36, 26.36 + TYPE_NAME.width * 1.58e-4), 0.02, 1.58e-4, MATERIALS.whiteMark),
    ]
  })
  // Khung chấm trắng quanh tấm xám ở hai bên mũi.
  const [cx, cy, w, h] = [1.74, -0.605, 0.43, 0.41]
  const plates = ([1, -1] as const).map((s) => patch(proud(0.005),
    densify([[-0.09, 0.095], [0.09, 0.095], [0.09, -0.095], [-0.09, -0.095]], 0.05, true).map(([u, v]): Point2 => [cx + u, s * angleAt(cx + u, cy + v)]), true, 2))
  const dots = ([1, -1] as const).flatMap((s) => linspace(0, 1, 20).slice(0, -1).map((t) => {
    const q = t * 4
    const [u, v] = q < 1 ? [q - 0.5, 0.5] : q < 2 ? [0.5, 1.5 - q] : q < 3 ? [2.5 - q, -0.5] : [-0.5, q - 3.5]
    const x = cx + u * w
    return patch(proud(0.005), linspace(0, Math.PI * 2, 8).slice(0, -1).map((a): Point2 => [x + 0.016 * Math.cos(a), s * (angleAt(x, cy + v * h) + 0.016 * Math.sin(a))]), true, 1)
  }))
  return part('fuselage', ...meshes, new Mesh(merge(dots), MATERIALS.whiteMark), new Mesh(merge(plates), MATERIALS.grayMark))
}

/** Mặt trái của cánh đuôi đứng nhìn từ bên hông: (x, y) → điểm trên cánh đuôi. */
const finSide: Surface = (x, y) => new Vector3(x, y, finHalf(x, y))

/** Bông sen lớn và quốc kỳ trên đuôi. Bông sen tràn qua bánh lái hướng và xuống cả lưng thân, đúng như máy bay thật. */
export function buildTailArt(): Group[] {
  // Phép biến đổi khớp bản vẽ bông sen với sáu điểm đo trên hai ảnh.
  const lotus = flatten(parsePath(LOTUS), ([px, py]) => [33.684 + 0.001857 * px + 0.000598 * py, 1.987 - 0.00013 * px + 0.002345 * py], 0.16)
  const trimmed = clip(lotus, (x, y) => (y > 3.3 ? Math.min(finEdges(y).trail - x, x - finEdges(y).metal) : finEdges(Math.max(y, RUDDER_Y)).trail - x))
  const onRudder = clip(trimmed, (x, y) => Math.min(x - finEdges(y).hinge - 0.02, y - RUDDER_Y))
  // Chân cánh đuôi chìm trong lưng thân, nên cắt sâu hơn mặt thân một chút để không hở.
  const onFin = clip(trimmed, (x, y) => Math.min(finEdges(y).hinge - x, y - skinTop(x) + 0.06))
  // Lưng thân gần nằm ngang nên trải theo góc quanh thân; phần cao hơn lưng thì cắt bỏ, chỗ đó nằm dưới chân cánh đuôi.
  const wrapped = refine(clip(lotus, (_, y) => 2.3 - y), 0.08).map(([x, y]): Point2 => [x, y < skinTop(x) ? angleAt(x, y) : (skinTop(x) - y) * 3])
  const onBack = clip(refine(wrapped, 0.12), (_, a) => a)

  const surface = offsetSurface(finSide, 0.006)
  /** Mặt phải là ảnh gương của mặt trái. */
  const both = (id: string, pieces: [Flat, MeshStandardMaterial, Surface?, boolean?][]) => {
    const left = part(id, ...pieces.map(([f, m, on = surface, flip]) => new Mesh(drape(f, on, flip), m)))
    const right = left.clone()
    right.scale.z = -1
    return [left, right]
  }

  const flag: Point2[] = [[34.95, 7.035], [35.71, 7.035], [35.83, 7.54], [35.08, 7.54]]
  const [cx, cy] = [35.3925, 7.2875]
  const star = Array.from({ length: 10 }, (_, i): Point2 => {
    const [r, a] = [i % 2 ? 0.0573 : 0.15, (i * Math.PI) / 5]
    return [cx + r * Math.sin(a) + r * Math.cos(a) * 0.25, cy + r * Math.cos(a)]
  })
  const raised = offsetSurface(finSide, 0.01)
  // Tấm xám trên hông thân, chỗ gốc cánh đuôi ngang trượt lên xuống khi cân bằng.
  const plate: Point2[] = [[32.13, 1.07], [33.05, 1.29], [34.59, 0.74], [33.16, 0.18], [32.17, 0.39]]
  const plates = ([1, -1] as const).map((s) => new Mesh(drape(polygon(plate.map(([x, y]): Point2 => [x, s * angleAt(x, y)]), 0.1), proud(0.004), true), MATERIALS.grayMark))
  return [
    part('stabilizer', ...plates),
    ...both('fin', [[onFin, MATERIALS.goldMark], [polygon(flag, 0.15), MATERIALS.redMark], [polygon(star, 0.1), MATERIALS.yellowMark, raised]]),
    ...both('rudder', [[onRudder, MATERIALS.goldMark]]),
    ...both('fuselage', [[onBack, MATERIALS.goldMark, proud(0.005), true]]),
  ]
}

/** Số hiệu "514" trên một tấm phẳng, đọc được từ phía +z; `width` là bề rộng chữ. */
export function fleetNumber(width: number) {
  const k = width / FLEET_NUMBER.width
  return drape(flatten(parsePath(FLEET_NUMBER.path), ([x, y]) => [x * k - width / 2, y * k], 1), (u, v) => new Vector3(u, v, 0))
}
