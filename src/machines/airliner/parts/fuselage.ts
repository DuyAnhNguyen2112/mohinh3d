import { BufferGeometry, Float32BufferAttribute, Group, Mesh, SphereGeometry, Vector3 } from 'three'
import type { Point2 } from '../../../core/geometry/airfoil'
import { linspace, monotone, range } from '../../../core/geometry/curve'
import { loft } from '../../../core/geometry/loft'
import { crease, densify, merge, normalOf, offsetSurface, patch, ribbon, rod, roundCorners, type Surface } from '../../../core/geometry/surface'
import { FACTS } from '../spec'
import { doubleSided, MATERIALS } from './materials'

const L = FACTS.length.value
const RW = FACTS.fuselageWidth.value / 2
const RH = FACTS.fuselageHeight.value / 2

// Nội suy theo căn bậc hai của x để mũi tròn chứ không nhọn.
const station = (points: Point2[]) => {
  const f = monotone(points.map(([x, y]) => [Math.sqrt(x), y]))
  return (x: number) => f(Math.sqrt(Math.max(0, x)))
}
const top = station([[0, -0.55], [0.1, -0.13], [0.4, 0.23], [0.9, 0.56], [1.6, 0.89], [2.2, 1.29], [2.9, 1.66], [3.8, 1.92], [5, 2.03], [6.4, RH], [28, RH], [31, 2.02], [34, 1.86], [36, 1.63], [37.2, 1.42], [L, 1.3]])
const bottom = station([[0, -0.55], [0.1, -0.95], [0.4, -1.28], [0.9, -1.56], [1.6, -1.78], [2.2, -1.9], [2.9, -1.98], [3.8, -2.04], [5.2, -RH], [23.6, -RH], [25.6, -1.97], [28, -1.52], [31, -0.7], [34, 0.18], [36, 0.74], [37.2, 1.0], [L, 1.06]])
const half = station([[0, 0], [0.1, 0.44], [0.4, 0.83], [0.9, 1.19], [1.6, 1.51], [2.2, 1.68], [2.9, 1.81], [3.8, 1.91], [5, 1.96], [6.2, RW], [24, RW], [27, 1.88], [30, 1.56], [33, 1.04], [35.5, 0.58], [37, 0.29], [L, 0.13]])

/** Vỏ thân. u = x, v = góc quanh trục: 0 ở đỉnh, dương về phía cánh trái. */
export const skin: Surface = (x, a) => {
  const [t, b] = [top(x), bottom(x)]
  return new Vector3(x, (t + b) / 2 + ((t - b) / 2) * Math.cos(a), half(x) * Math.sin(a))
}
/** Góc ứng với một độ cao cho trước ở trạm x. */
export const angleAt = (x: number, y: number) => {
  const [t, b] = [top(x), bottom(x)]
  return Math.acos(Math.min(1, Math.max(-1, (y - (t + b) / 2) / ((t - b) / 2))))
}
const proud = (by: number) => offsetSurface(skin, by, true)

/** Đường viền chữ nhật bo góc trên vỏ thân, cho theo x và độ cao y. */
const outlineOn = (side: 1 | -1, x0: number, x1: number, y0: number, y1: number, radius: number): Point2[] =>
  roundCorners([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], radius).map(([x, y]) => [x, side * angleAt(x, y)])

/** Một lưới thân duy nhất, chia tam giác thành phần sơn trắng và phần bụng xám để pháp tuyến liền nhau. */
function shell() {
  const xs = linspace(0, 1, 150).map((t) => L * (t < 0.35 ? t * t * 1.6 : 0.196 + (t - 0.35) * 1.23692))
  const rings = xs.map((x) => linspace(-Math.PI, Math.PI, 96).map((a) => skin(Math.min(L, x + 1e-4), a)))
  const g = loft(rings, { end: true })
  // Hai mép ở đáy trùng nhau: cho chúng dùng chung pháp tuyến để không lộ đường nối.
  const normal = g.getAttribute('normal') as Float32BufferAttribute
  for (const i of range(rings.length)) {
    const [a, b] = [i * 97, i * 97 + 96]
    const n = new Vector3().fromBufferAttribute(normal, a).add(new Vector3().fromBufferAttribute(normal, b)).normalize()
    for (const k of [a, b]) normal.setXYZ(k, n.x, n.y, n.z)
  }
  const position = g.getAttribute('position')
  const index = g.getIndex()!
  const upper: number[] = []
  const lower: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    const strip = Math.min(...tri.map((k) => k % 97))
    // Ranh giới màu đi theo một đường lưới dọc thân nên thẳng, không răng cưa.
    const isBelly = tri.every((k) => k < rings.length * 97) && (strip < 18 || strip >= 78) && position.getX(tri[0]!) > 0
    ;(isBelly ? lower : upper).push(...tri)
  }
  const pick = (list: number[]) => {
    const out = new BufferGeometry()
    for (const name of ['position', 'normal', 'uv']) out.setAttribute(name, g.getAttribute(name))
    out.setIndex(list)
    return out
  }
  return { upper: pick(upper), lower: pick(lower) }
}

const DOORS = [{ x: 5.02, y0: -0.52, w: 0.82, h: 1.85 }, { x: 29.35, y0: -0.4, w: 0.82, h: 1.78 }]
const EXITS = [15.75, 16.62].map((x) => ({ x, y0: 0.02, w: 0.51, h: 1.02 }))
const CARGO = [{ x: 8.35, w: 1.82, y0: -1.72, h: 1.15 }, { x: 22.35, w: 1.82, y0: -1.72, h: 1.15 }]
const WINDOW_Y = 0.44
/** Bước chia mép cửa. Thưa hơn thì đoạn thẳng võng vào sâu hơn độ nhô của tấm cửa và vỏ thân lòi ra. */
const LEAF_STEP = 0.05

/** Kính buồng lái, nửa bên trái, theo (x, góc). */
const COCKPIT: Point2[][] = [
  [[1.6, 0.035], [1.93, 0.72], [2.55, 0.61], [2.42, 0.035]],
  [[2.03, 0.79], [2.9, 1.03], [2.98, 0.72], [2.65, 0.655]],
  [[3.0, 1.045], [3.62, 1.1], [3.66, 0.93], [3.42, 0.8], [3.07, 0.74]],
]

export function buildFuselage(): Group[] {
  const part = (id: string, ...meshes: Mesh[]) => {
    const g = new Group()
    g.userData.part = id
    g.add(...meshes)
    return g
  }
  const { upper, lower } = shell()
  const sides = [1, -1] as const
  const seam = proud(0.004)
  const seamMaterial = doubleSided(MATERIALS.seam)

  const joints = [4.1, 7.3, 11.6, 19.9, 24.6, 30.9, 34.6].map((x) =>
    ribbon(seam, linspace(-Math.PI, Math.PI, 72).map((a): Point2 => [x, a]), 0.014, false, true))
  const stringers = sides.map((s) => ribbon(seam, densify([[4.1, s * 1.02], [30.9, s * 1.02]], 0.5), 0.01, false, true))
  const fuselage = part('fuselage', new Mesh(upper, MATERIALS.paint), new Mesh(lower, MATERIALS.belly),
    new Mesh(merge([...joints, ...stringers]), seamMaterial))

  const frames = COCKPIT.flatMap((poly) => sides.map((s) => {
    const grown = poly.map(([x, a]): Point2 => {
      const cx = poly.reduce((t, p) => t + p[0], 0) / poly.length
      const ca = poly.reduce((t, p) => t + p[1], 0) / poly.length
      return [cx + (x - cx) * 1.09, Math.max(0.012, ca + (a - ca) * 1.09)]
    })
    return patch(proud(0.003), densify(roundCorners(grown.map(([x, a]): Point2 => [x, s * a]), 0.06), 0.08, true), true, 6)
  }))
  const panes = COCKPIT.flatMap((poly) => sides.map((s) =>
    patch(proud(0.008), densify(roundCorners(poly.map(([x, a]): Point2 => [x, s * a]), 0.06), 0.08, true), true, 6)))
  const cockpit = part('cockpit', new Mesh(merge(frames), MATERIALS.dark), new Mesh(merge(panes), MATERIALS.glass))

  const blocked = [...DOORS, ...EXITS]
  const pitch = 0.533
  const windowXs = range(43).map((i) => 6.35 + i * pitch).filter((x) => blocked.every((d) => Math.abs(d.x - x) > d.w / 2 + 0.17) && x < 28.7)
  const windowAt = (surface: Surface, s: 1 | -1, x: number, w: number, h: number, y = WINDOW_Y) =>
    patch(surface, outlineOn(s, x - w / 2, x + w / 2, y - h / 2, y + h / 2, w * 0.42), true, 2)
  const all = sides.flatMap((s) => [
    ...windowXs.map((x) => [s, x, WINDOW_Y] as const),
    ...EXITS.map((e) => [s, e.x, WINDOW_Y + 0.12] as const),
  ])
  const windows = part('windows',
    new Mesh(merge(all.map(([s, x, y]) => windowAt(proud(0.003), s, x, 0.29, 0.4, y))), MATERIALS.control),
    new Mesh(merge(all.map(([s, x, y]) => windowAt(proud(0.006), s, x, 0.225, 0.33, y))), MATERIALS.glass))

  const loop = (s: 1 | -1, d: { x: number; w: number; y0: number; h: number }, r: number, width: number) =>
    ribbon(seam, densify(outlineOn(s, d.x - d.w / 2, d.x + d.w / 2, d.y0, d.y0 + d.h, r), 0.06, true), width, true, true)
  const handles = sides.flatMap((s) => DOORS.map((d) =>
    patch(proud(0.007), outlineOn(s, d.x + 0.12, d.x + 0.3, d.y0 + 0.86, d.y0 + 0.93, 0.03), true, 1)))
  const portholes = sides.flatMap((s) => DOORS.map((d) => windowAt(proud(0.007), s, d.x, 0.16, 0.22, d.y0 + 1.35)))
  // Tấm phủ trong suốt về mặt hình ảnh nhưng bấm được, để chọn trúng cả cánh cửa chứ không chỉ khe cửa.
  const leaves = sides.flatMap((s) => [...DOORS, ...EXITS].map((d) =>
    patch(proud(0.0025), densify(outlineOn(s, d.x - d.w / 2, d.x + d.w / 2, d.y0, d.y0 + d.h, 0.14), LEAF_STEP, true), true, 10)))
  const doors = part('doors', new Mesh(merge(leaves), MATERIALS.paint),
    new Mesh(merge(sides.flatMap((s) => [...DOORS.map((d) => loop(s, d, 0.16, 0.022)), ...EXITS.map((d) => loop(s, d, 0.12, 0.018))])), seamMaterial),
    new Mesh(merge([...handles, ...portholes]), MATERIALS.dark))

  // Cửa khoang hàng nằm bên phải thân.
  const cargo = part('cargo',
    new Mesh(merge(CARGO.map((d) => patch(proud(0.0025), densify(outlineOn(-1, d.x - d.w / 2, d.x + d.w / 2, d.y0, d.y0 + d.h, 0.12), LEAF_STEP, true), true, 8))), MATERIALS.belly),
    new Mesh(merge(CARGO.map((d) => loop(-1, d, 0.12, 0.022))), seamMaterial))

  const fairingRing = (x: number) => {
    const t = (x - 10.6) / 11.2
    const swell = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.55
    const [w, h] = [1.2 + 1.02 * swell, 0.55 + 0.62 * swell]
    return linspace(-Math.PI, Math.PI, 56).map((a) => {
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const e = 0.72
      return new Vector3(x, -1.3 + h * Math.sign(c) * Math.abs(c) ** e, w * Math.sign(s) * Math.abs(s) ** e)
    })
  }
  const fairing = part('fairing', new Mesh(loft(linspace(10.6, 21.8, 44).map(fairingRing), { start: true, end: true }), MATERIALS.belly))

  const apuRing = (r: number, x: number) => linspace(0, Math.PI * 2, 24).map((a) => {
    const c = (top(L) + bottom(L)) / 2
    return new Vector3(x, c + r * Math.cos(a), r * Math.sin(a) * 1.05)
  })
  const apu = part('apu',
    new Mesh(loft([apuRing(0.135, L - 0.16), apuRing(0.118, L + 0.0)]), doubleSided(MATERIALS.steel)),
    new Mesh(loft([apuRing(0.09, L - 0.02), apuRing(0.085, L + 0.004)], { start: true, end: true }), MATERIALS.dark))

  const blade = (x: number, a: number, height: number, chord: number) => {
    const root = skin(x, a)
    const n = normalOf(skin, x, a, true)
    const ring = (h: number, c: number, sweep: number) => linspace(0, Math.PI * 2, 16).map((k) =>
      root.clone().addScaledVector(n, h).add(new Vector3((c / 2) * Math.cos(k) + sweep, 0, 0.018 * Math.sin(k))))
    return crease(loft([ring(-0.03, chord, 0), ring(height, chord * 0.55, chord * 0.42)], { end: true }))
  }
  const antenna = part('antenna', new Mesh(merge([blade(8.6, 0, 0.32, 0.34), blade(13.4, 0, 0.12, 0.5), blade(21.6, 0, 0.32, 0.34), blade(9.7, Math.PI, 0.3, 0.32)]), MATERIALS.control))

  const probe = (x: number, a: number) => {
    const p = skin(x, a)
    const n = normalOf(skin, x, a, true)
    const knee = p.clone().addScaledVector(n, 0.13)
    return [rod(p, knee, 0.016, 0.012, 10), rod(knee, knee.clone().add(new Vector3(-0.17, 0, 0)), 0.013, 0.01, 10)]
  }
  const pitot = part('pitot', new Mesh(merge(sides.flatMap((s) => [...probe(1.75, s * 1.62), ...(s === 1 ? probe(1.95, 1.86) : [])])), MATERIALS.chrome))

  const beacons = [new Vector3(15.2, RH + 0.02, 0), new Vector3(13.2, -2.46, 0)].map((p) => {
    const m = new Mesh(new SphereGeometry(0.08, 20, 12), MATERIALS.port)
    m.position.copy(p)
    m.scale.y = 0.8
    return m
  })
  const lights = part('lights', ...beacons)
  return [fuselage, cockpit, windows, doors, cargo, fairing, apu, antenna, pitot, lights]
}
