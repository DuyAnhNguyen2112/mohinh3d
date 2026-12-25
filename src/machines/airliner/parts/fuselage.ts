import { BufferGeometry, Float32BufferAttribute, Group, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Point2 } from '../../../core/geometry/airfoil'
import { linspace, monotone, range } from '../../../core/geometry/curve'
import { clip, drape, type Flat, polygon } from '../../../core/geometry/decal'
import { loft } from '../../../core/geometry/loft'
import { crease, densify, merge, normalOf, offsetSurface, patch, ribbon, rod, roundCorners, type Surface } from '../../../core/geometry/surface'
import { FACTS } from '../spec'
import { doubleSided, MATERIALS } from './materials'

const L = FACTS.length.value
const RW = FACTS.fuselageWidth.value / 2
const RH = FACTS.fuselageHeight.value / 2

// Nội suy theo căn bậc hai của x để mũi tròn chứ không nhọn. Biên dạng đo từ hai ảnh chụp thật.
const station = (points: Point2[]) => {
  const f = monotone(points.map(([x, y]) => [Math.sqrt(x), y]))
  return (x: number) => f(Math.sqrt(Math.max(0, x)))
}
const top = station([[0, -0.69], [0.1, -0.47], [0.4, -0.04], [0.9, 0.29], [1.6, 0.55], [2.2, 1.13], [2.9, 1.6], [3.8, 1.9], [5, 2.03], [6.4, RH], [28, RH], [31, 2.02], [34, 1.88], [36, 1.72], [37.2, 1.44], [L, 1.3]])
const bottom = station([[0, -0.69], [0.1, -0.86], [0.4, -1.1], [0.9, -1.35], [1.6, -1.59], [2.2, -1.72], [2.9, -1.81], [3.8, -1.92], [5.2, -RH], [23.6, -RH], [25.6, -1.97], [28, -1.58], [31, -0.97], [34, -0.16], [36, 0.39], [37.2, 0.95], [L, 1.06]])
const half = station([[0, 0], [0.1, 0.23], [0.4, 0.51], [0.9, 0.82], [1.6, 1.12], [2.2, 1.3], [2.9, 1.5], [3.8, 1.74], [5, 1.94], [6.2, RW], [24, RW], [27, 1.88], [30, 1.56], [33, 1.04], [35.5, 0.58], [37, 0.29], [L, 0.13]])

/** Vỏ thân. u = x, v = góc quanh trục: 0 ở đỉnh, dương về phía cánh trái. */
export const skin: Surface = (x, a) => {
  const [t, b] = [top(x), bottom(x)]
  return new Vector3(x, (t + b) / 2 + ((t - b) / 2) * Math.cos(a), half(x) * Math.sin(a))
}
export const skinTop = top
/** Góc ứng với một độ cao cho trước ở trạm x. */
export const angleAt = (x: number, y: number) => {
  const [t, b] = [top(x), bottom(x)]
  return Math.acos(Math.min(1, Math.max(-1, (y - (t + b) / 2) / ((t - b) / 2))))
}
export const proud = (by: number) => offsetSurface(skin, by, true)

/** Hai mép của dải vàng, đo từ ảnh: trên là xanh, dưới là kem. Ngoài hai đầu, đường này chìm xuống dưới bụng. */
const goldTop = monotone([[2.2, -1.73], [3.2, -1.42], [4.15, -1.19], [5.4, -0.97], [6.6, -0.81], [8, -0.69], [10, -0.59], [12.5, -0.52], [19.3, -0.47], [24, -0.455], [27.6, -0.52], [31, -0.6], [32.6, -0.66]])
const goldBottom = monotone([[2.5, -1.78], [4, -1.52], [5.35, -1.33], [6.6, -1.18], [7.9, -1.06], [9, -0.99], [10.1, -0.95], [11.3, -0.92], [20.6, -0.9], [24, -0.91], [27.1, -1.05], [29.8, -1.17], [30.8, -1.22]])
const edges = (x: number) => {
  const a = x < 2.2 || x > 32.6 ? Math.PI : angleAt(x, goldTop(x))
  return [a, x < 2.5 || x > 30.8 ? Math.PI : Math.max(a, angleAt(x, goldBottom(x)))] as const
}

/** Chia một hình trên vỏ thân theo ba màu sơn: xanh, vàng, kem. */
const painted = (flat: Flat, surface: Surface) => {
  const above = (k: 0 | 1) => (x: number, a: number) => edges(x)[k] - Math.abs(a)
  const below = (k: 0 | 1) => (x: number, a: number) => Math.abs(a) - edges(x)[k]
  const cut = [clip(flat, above(0)), clip(clip(flat, below(0)), above(1)), clip(flat, below(1))]
  const materials = [MATERIALS.blue, MATERIALS.gold, MATERIALS.cream]
  return cut.flatMap((f, i) => (f.length ? [new Mesh(drape(f, surface, true), materials[i])] : []))
}

/** Đoạn chóp đuôi bằng kim loại trần quanh ống xả động cơ phụ. */
const TAIL_METAL = 37.22

/** Đường viền chữ nhật bo góc trên vỏ thân, cho theo x và độ cao y. */
const outlineOn = (side: 1 | -1, x0: number, x1: number, y0: number, y1: number, radius: number): Point2[] =>
  roundCorners([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], radius).map(([x, y]) => [x, side * angleAt(x, y)])

/**
 * Lưới thân. Mỗi vòng chia làm ba đoạn đúng theo ranh giới xanh, vàng, kem, nên mép sơn trùng cạnh lưới và
 * không răng cưa. Pháp tuyến lấy từ mặt cong gốc để ba màu liền nhau như một tấm vỏ.
 */
function shell() {
  const xs = [
    ...linspace(0, 1, 26).map((t) => 1.4 * t * t), ...linspace(1.4, 3.2, 40).slice(1), ...linspace(3.2, 7, 22).slice(1),
    ...linspace(7, 24, 34).slice(1), ...linspace(24, TAIL_METAL, 44).slice(1), ...linspace(TAIL_METAL, L, 5).slice(1),
  ]
  const N = [40, 6, 18] as const
  const total = N[0] + N[1] + N[2]
  const half = (x: number) => {
    const [a, b] = edges(x)
    return [...linspace(0, a, N[0]), ...linspace(a, b, N[1]).slice(1), ...linspace(b, Math.PI, N[2]).slice(1)]
  }
  const position: number[] = []
  const normal: number[] = []
  for (const x of xs) {
    const h = half(x)
    for (const a of [...h.toReversed().map((v) => -v), ...h.slice(1)]) {
      position.push(...skin(x, a).toArray())
      const n = x < 1e-6 ? new Vector3(-1, 0, 0) : normalOf(skin, Math.max(x, 2e-3), a, true)
      normal.push(...n.toArray())
    }
  }
  const row = 2 * total + 1
  const lists: number[][] = [[], [], [], []]
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < row - 1; j++) {
      const k = Math.abs(j + 0.5 - total)
      const which = xs[i]! >= TAIL_METAL - 1e-6 ? 3 : k < N[0] ? 0 : k < N[0] + N[1] ? 1 : 2
      const a = i * row + j
      lists[which]!.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  }
  const points = new Float32BufferAttribute(position, 3)
  const normals = new Float32BufferAttribute(normal, 3)
  const uv = new Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2)
  return lists.map((list) => {
    const g = new BufferGeometry()
    g.setAttribute('position', points)
    g.setAttribute('normal', normals)
    g.setAttribute('uv', uv)
    return g.setIndex(list)
  })
}

export const DOORS = [{ x: 5.07, y0: -0.3, w: 0.94, h: 1.88 }, { x: 29.6, y0: -0.26, w: 0.94, h: 1.88 }]
const EXITS = [14.47, 15.31].map((x) => ({ x, y0: 0.03, w: 0.52, h: 1.0 }))
const CARGO = [{ x: 8.35, w: 1.82, y0: -1.72, h: 1.15 }, { x: 22.35, w: 1.82, y0: -1.72, h: 1.15 }]
const WINDOW_Y = 0.64
const WINDOW_STEP = 0.533
/** 15 ô trước cửa thoát hiểm, 24 ô sau, đếm và đo trên ảnh. */
const WINDOWS = [...range(15).map((i) => 6.17 + i * WINDOW_STEP), ...range(24).map((i) => 15.93 + i * WINDOW_STEP)].filter((x) =>
  DOORS.every((d) => Math.abs(d.x - x) > d.w / 2 + 0.17))
/** Bước chia mép cửa. Thưa hơn thì đoạn thẳng võng vào sâu hơn độ nhô của tấm cửa và vỏ thân lòi ra. */
const LEAF_STEP = 0.05

/** Kính buồng lái, nửa bên trái, theo (x, độ cao); điểm đầu và cuối của kính trước nằm sát sống giữa. */
const COCKPIT: Point2[][] = [
  [[1.98, 0.57], [2.31, 0.95]],
  [[2.03, 0.52], [2.37, 0.95], [2.65, 0.96], [2.65, 0.42], [2.33, 0.42]],
  [[2.74, 0.95], [3.13, 0.955], [3.23, 0.86], [3.2, 0.49], [3.15, 0.41], [2.74, 0.42]],
]

export function buildFuselage(): Group[] {
  const part = (id: string, ...meshes: Mesh[]) => {
    const g = new Group()
    g.userData.part = id
    g.add(...meshes)
    return g
  }
  const [blue, gold, cream, metal] = shell()
  const sides = [1, -1] as const
  const seam = proud(0.004)
  const seamMaterial = doubleSided(MATERIALS.seam)

  const joints = [4.1, 7.3, 11.6, 19.9, 24.6, 30.9, 34.6].map((x) =>
    ribbon(seam, linspace(-1, 1, 72).map((t): Point2 => [x, t * edges(x)[0]]), 0.012, false, true))
  const fuselage = part('fuselage', new Mesh(blue, MATERIALS.blue), new Mesh(gold, MATERIALS.gold), new Mesh(cream, MATERIALS.cream),
    new Mesh(merge(joints), seamMaterial))

  const panesOn = COCKPIT.map((poly, i): Point2[] => {
    const at = poly.map(([x, y]): Point2 => [x, angleAt(x, y)])
    return i === 0 ? [[1.6, 0.045], ...at, [2.06, 0.045]] : at
  })
  const grow = (poly: Point2[], by: number): Point2[] => {
    const n = poly.length
    const [cx, ca] = [poly.reduce((t, p) => t + p[0], 0) / n, poly.reduce((t, p) => t + p[1], 0) / n]
    return poly.map(([x, a]) => {
      const d = Math.hypot(x - cx, (a - ca) * 1.2)
      return [x + ((x - cx) / d) * by, Math.max(0.008, a + ((a - ca) / d) * by)]
    })
  }
  const windshield = (lift: number, by: number) => merge(panesOn.flatMap((poly) => sides.map((s) =>
    patch(proud(lift), densify(roundCorners(grow(poly, by).map(([x, a]): Point2 => [x, s * a]), 0.05), 0.06, true), true, 8))))
  const cockpit = part('cockpit', new Mesh(windshield(0.004, 0.045), MATERIALS.dark), new Mesh(windshield(0.009, 0), MATERIALS.glass))

  const windowAt = (surface: Surface, s: 1 | -1, x: number, w: number, h: number, y = WINDOW_Y) =>
    patch(surface, outlineOn(s, x - w / 2, x + w / 2, y - h / 2, y + h / 2, w * 0.42), true, 2)
  const all = sides.flatMap((s) => [...WINDOWS, ...EXITS.map((e) => e.x)].map((x) => [s, x] as const))
  const windows = part('windows',
    new Mesh(merge(all.map(([s, x]) => windowAt(proud(0.004), s, x, 0.3, 0.42))), MATERIALS.frame),
    new Mesh(merge(all.map(([s, x]) => windowAt(proud(0.007), s, x, 0.23, 0.34))), MATERIALS.glass))

  type Opening = { x: number; w: number; y0: number; h: number }
  const loop = (s: 1 | -1, d: Opening, r: number, width: number, lift = seam) =>
    ribbon(lift, densify(outlineOn(s, d.x - d.w / 2, d.x + d.w / 2, d.y0, d.y0 + d.h, r), 0.06, true), width, true, true)
  const leaf = (s: 1 | -1, d: Opening, r: number) => densify(outlineOn(s, d.x - d.w / 2, d.x + d.w / 2, d.y0, d.y0 + d.h, r), LEAF_STEP, true)
  const handles = sides.flatMap((s) => DOORS.map((d) =>
    patch(proud(0.007), outlineOn(s, d.x + 0.12, d.x + 0.3, d.y0 + 0.62, d.y0 + 0.69, 0.03), true, 1)))
  const portholes = sides.flatMap((s) => DOORS.map((d) => windowAt(proud(0.008), s, d.x + 0.2, 0.15, 0.2, d.y0 + 1.02)))
  const rims = sides.flatMap((s) => DOORS.map((d) => windowAt(proud(0.006), s, d.x + 0.2, 0.2, 0.26, d.y0 + 1.02)))
  const sills = sides.flatMap((s) => DOORS.map((d) =>
    patch(proud(0.006), densify(outlineOn(s, d.x - 0.56, d.x + 0.56, d.y0 - 0.13, d.y0 - 0.045, 0.02), LEAF_STEP, true), true, 2)))
  // Cánh cửa là tấm phủ cùng màu thân nhưng bấm được, để chọn trúng cả cửa chứ không chỉ viền trắng.
  const leaves = sides.flatMap((s) => [...DOORS, ...EXITS].map((d) => patch(proud(0.0025), leaf(s, d, 0.14), true, 10)))
  const doors = part('doors', new Mesh(merge(leaves), MATERIALS.blue),
    new Mesh(merge(sides.flatMap((s) => [...DOORS.map((d) => loop(s, d, 0.18, 0.05)), ...EXITS.map((d) => loop(s, d, 0.14, 0.04))])), doubleSided(MATERIALS.whiteMark)),
    new Mesh(merge([...sills, ...rims]), MATERIALS.frame),
    new Mesh(merge([...handles, ...portholes]), MATERIALS.dark))

  // Cửa khoang hàng nằm bên phải thân, sơn liền với ba dải màu của thân.
  const cargo = part('cargo',
    ...CARGO.flatMap((d) => painted(polygon(leaf(-1, d, 0.12), 0.12), proud(0.0025))),
    new Mesh(merge(CARGO.map((d) => loop(-1, d, 0.12, 0.022))), doubleSided(MATERIALS.wingSeam)))

  const fairingWidth = monotone([[10.4, 0.9], [11.4, 1.42], [13, 1.95], [15, 2.2], [19, 2.2], [20.5, 1.98], [21.4, 1.66], [22, 1.34], [22.3, 1]])
  const fairingHeight = monotone([[10.4, 0.28], [11.4, 0.52], [12.5, 0.67], [14, 0.74], [19, 0.74], [20.5, 0.7], [21.4, 0.62], [22, 0.46], [22.3, 0.3]])
  const fairingRing = (x: number) => linspace(-Math.PI, Math.PI, 56).map((a) => {
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const e = 0.74
    return new Vector3(x, -1.5 + fairingHeight(x) * Math.sign(c) * Math.abs(c) ** e, fairingWidth(x) * Math.sign(s) * Math.abs(s) ** e)
  })
  const fairing = part('fairing', new Mesh(loft(linspace(10.4, 22.3, 50).map(fairingRing), { start: true, end: true }), MATERIALS.cream))

  const apuRing = (r: number, x: number) => linspace(0, Math.PI * 2, 24).map((a) => {
    const c = (top(L) + bottom(L)) / 2
    return new Vector3(x, c + r * Math.cos(a), r * Math.sin(a) * 1.05)
  })
  const apu = part('apu', new Mesh(metal, MATERIALS.steel),
    new Mesh(loft([apuRing(0.135, L - 0.16), apuRing(0.118, L)]), doubleSided(MATERIALS.steel)),
    new Mesh(loft([apuRing(0.13, L - 0.09), apuRing(0.13, L - 0.08)], { start: true, end: true }), MATERIALS.dark))

  const blade = (x: number, a: number, height: number, chord: number) => {
    const root = skin(x, a)
    const n = normalOf(skin, x, a, true)
    const ring = (h: number, c: number, sweep: number) => linspace(0, Math.PI * 2, 16).map((k) =>
      root.clone().addScaledVector(n, h).add(new Vector3((c / 2) * Math.cos(k) + sweep, 0, 0.018 * Math.sin(k))))
    return crease(loft([ring(-0.03, chord, 0), ring(height, chord * 0.55, chord * 0.42)], { end: true }))
  }
  // Vòm vệ tinh thấp trên lưng, ngay sau cánh.
  const dome = new SphereGeometry(1, 28, 14).scale(0.75, 0.075, 0.3).translate(17.6, RH, 0)
  const antenna = part('antenna', new Mesh(merge([blade(5.4, 0, 0.36, 0.34), blade(9.9, 0, 0.1, 0.4), dome, blade(21.75, 0, 0.36, 0.34), blade(28.3, 0, 0.16, 0.26), blade(21.3, Math.PI, 0.32, 0.34)]), MATERIALS.control))

  const probe = (x: number, a: number) => {
    const p = skin(x, a)
    const n = normalOf(skin, x, a, true)
    const knee = p.clone().addScaledVector(n, 0.13)
    return [rod(p, knee, 0.016, 0.012, 10), rod(knee, knee.clone().add(new Vector3(-0.17, 0, 0)), 0.013, 0.01, 10)]
  }
  const pitot = part('pitot', new Mesh(merge(sides.flatMap((s) => [...probe(1.75, s * 1.62), ...(s === 1 ? probe(1.95, 1.86) : [])])), MATERIALS.chrome))

  const beacons = [new Vector3(14.6, RH + 0.02, 0), new Vector3(14.57, -2.25, 0)].map((p) => {
    const m = new Mesh(new SphereGeometry(0.08, 20, 12), MATERIALS.port)
    m.position.copy(p)
    m.scale.y = 0.8
    return m
  })
  const lights = part('lights', ...beacons)
  return [fuselage, cockpit, windows, doors, cargo, fairing, apu, antenna, pitot, lights]
}
