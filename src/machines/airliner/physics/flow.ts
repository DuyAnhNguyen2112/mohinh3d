import { CatmullRomCurve3, Vector3 } from 'three'
import { lerp, linspace } from '../../../core/geometry/curve'
import { bottom, half, mid, skinTop } from '../parts/fuselage'
import { FIN, STAB } from '../parts/tail'
import { chordAt, onWing, shapeAt, SHARKLET, SHARKLET_BACK, SHARKLET_FRONT } from '../parts/wing'
import { FACTS } from '../spec'

/**
 * Luồng khí quanh máy bay, tính bằng dòng thế (potential flow): cánh là một mạng xoáy, thân là chuỗi nguồn và
 * lưỡng cực. Cách này bắt đúng chuyện gió rẽ quanh thân, bẻ xuống sau cánh và cuộn ở đầu cánh, nhưng bỏ qua
 * ma sát nên không thấy được thất tốc. Trục theo thân máy bay; tốc độ gió ở xa lấy bằng 1.
 */

const DEG = Math.PI / 180
const FOUR_PI = 4 * Math.PI

/** Một dải cánh trái: hai mép trước, hai mép sau và phần dây cung của cánh tà. */
interface Strip { a: Vector3; b: Vector3; ta: Vector3; tb: Vector3; flap: number; thick: number }

/** Cánh tà mở hết thì mặt cắt cánh như ngóc thêm bấy nhiêu độ. Giả định, lấy theo cỡ thường gặp. */
const FLAP_GAIN = 16
/** Góc cho lực nâng bằng 0 của mặt cắt cong 1,7%. */
const CAMBER = 1.8

function strips(): Strip[] {
  const zs = [0, 1.1, 2.1, 3, 3.9, 4.8, 5.6, 6.4, 7.4, 8.4, 9.4, 10.4, 11.4, 12.4, 13.2, 14, 14.8, 15.5, SHARKLET]
  const list = zs.slice(1).map((z1, i): Strip => {
    const z0 = zs[i]!
    const m = (z0 + z1) / 2
    return { a: onWing(z0, [0, 0]), b: onWing(z1, [0, 0]), ta: onWing(z0, [1, 0]), tb: onWing(z1, [1, 0]), flap: m > 2.2 && m < 13.2 ? 1 : 0, thick: shapeAt(m).up(0.35) - shapeAt(m).lo(0.35) }
  })
  const [front, back] = [new CatmullRomCurve3(SHARKLET_FRONT), new CatmullRomCurve3(SHARKLET_BACK)]
  const ks = [1, 2, 3, 4, 5, 6, 7].map((k) => k / (SHARKLET_FRONT.length - 1))
  for (let i = 0; i < ks.length - 1; i++) {
    list.push({ a: front.getPoint(ks[i]!), b: front.getPoint(ks[i + 1]!), ta: back.getPoint(ks[i]!), tb: back.getPoint(ks[i + 1]!), flap: 0, thick: 0.09 })
  }
  return list
}

const STRIPS = strips()
const at = (s: Strip, k: number, x: number) => s.a.clone().lerp(s.ta, x).lerp(s.b.clone().lerp(s.tb, x), k)

/** Vận tốc do một đoạn xoáy a→b (cường độ 1) và một đoạn nguồn trên cùng đoạn đó gây ra tại p. */
function segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, px: number, py: number, pz: number, gamma: number, sigma: number, core2: number, out: Float64Array) {
  // Hàm này chạy hàng trăm triệu lần khi tính sẵn đường gió nên viết thẳng từng số, không gom vào mảng.
  const ex0 = bx - ax, ey0 = by - ay, ez0 = bz - az
  const l = Math.sqrt(ex0 * ex0 + ey0 * ey0 + ez0 * ez0)
  const ex = ex0 / l, ey = ey0 / l, ez = ez0 / l
  const rx = px - ax, ry = py - ay, rz = pz - az
  const s = rx * ex + ry * ey + rz * ez
  const dx = rx - s * ex, dy = ry - s * ey, dz = rz - s * ez
  const h2 = dx * dx + dy * dy + dz * dz + core2
  const ra = Math.sqrt(s * s + h2), rb = Math.sqrt((s - l) * (s - l) + h2)
  const k = (s / ra - (s - l) / rb) / (h2 * FOUR_PI)
  const g = gamma * k
  out[0]! += g * (ey * dz - ez * dy)
  out[1]! += g * (ez * dx - ex * dz)
  out[2]! += g * (ex * dy - ey * dx)
  if (sigma) {
    const q = sigma * k, along = (sigma * (1 / rb - 1 / ra)) / FOUR_PI
    out[0]! += q * dx + along * ex
    out[1]! += q * dy + along * ey
    out[2]! += q * dz + along * ez
  }
}
/** Sợi xoáy chạy từ a ra vô cùng về phía sau. */
function trail(ax: number, ay: number, az: number, px: number, py: number, pz: number, gamma: number, core2: number, out: Float64Array) {
  const rx = px - ax, ry = py - ay, rz = pz - az
  const h2 = ry * ry + rz * rz + core2
  const k = (gamma * (rx / Math.sqrt(rx * rx + h2) + 1)) / (h2 * FOUR_PI)
  out[1]! -= k * rz
  out[2]! += k * ry
}

function solve(m: number[][], rhs: number[][]) {
  const n = m.length
  const a = m.map((row, i) => [...row, ...rhs.map((r) => r[i]!)])
  for (let i = 0; i < n; i++) {
    let p = i
    for (let j = i + 1; j < n; j++) if (Math.abs(a[j]![i]!) > Math.abs(a[p]![i]!)) p = j
    ;[a[i], a[p]] = [a[p]!, a[i]!]
    for (let j = 0; j < n; j++) {
      if (j === i) continue
      const f = a[j]![i]! / a[i]![i]!
      for (let k = i; k < a[i]!.length; k++) a[j]![k]! -= f * a[i]![k]!
    }
  }
  return rhs.map((_, r) => a.map((row, i) => row[n + r]! / row[i]!))
}

/** Lưu lượng xoáy trên từng dải cánh, tách thành ba nghiệm cộng được với nhau: hình dáng cánh, góc tấn, cánh tà. */
const CIRCULATION = (() => {
  const v = new Float64Array(3)
  const rows: number[][] = []
  const [base, alpha, flap]: number[][] = [[], [], []]
  for (const c of STRIPS) {
    const p = at(c, 0.5, 0.75)
    const n = at(c, 1, 0.5).sub(at(c, 0, 0.5)).cross(at(c, 0.5, 1).sub(at(c, 0.5, 0))).normalize()
    rows.push(STRIPS.map((s) => {
      v.fill(0)
      const [a, b] = [at(s, 0, 0.25), at(s, 1, 0.25)]
      for (const side of [1, -1]) {
        // Cánh phải là ảnh gương: đảo z của điểm đang xét rồi đảo lại vận tốc.
        const w = new Float64Array(3)
        const z = p.z * side
        segment(a.x, a.y, a.z, b.x, b.y, b.z, p.x, p.y, z, 1, 0, 1e-6, w)
        trail(b.x, b.y, b.z, p.x, p.y, z, 1, 1e-6, w)
        trail(a.x, a.y, a.z, p.x, p.y, z, -1, 1e-6, w)
        v[0]! += w[0]!; v[1]! += w[1]!; v[2]! += side * w[2]!
      }
      return v[0]! * n.x + v[1]! * n.y + v[2]! * n.z
    }))
    base!.push(-(n.x + (c.b.z < SHARKLET + 0.01 ? CAMBER * DEG : 0)))
    alpha!.push(-n.y)
    flap!.push(-c.flap * FLAP_GAIN * DEG)
  }
  const [g0, ga, gf] = solve(rows, [base!, alpha!, flap!])
  return { base: g0!, alpha: ga!, flap: gf! }
})()

/** `alpha` là góc tấn (độ), `flap` là độ mở cánh tà từ 0 tới 1. */
export interface Attitude { alpha: number; flap: number; /** Phần lực nâng còn giữ được sau khi thất tốc, 1 là gió bám hẳn vào cánh. */ grip?: number }

const strength = (i: number, { alpha, flap, grip = 1 }: Attitude) =>
  grip * (CIRCULATION.base[i]! + CIRCULATION.alpha[i]! * alpha * DEG + CIRCULATION.flap[i]! * flap)

/** Hệ số lực nâng, tính theo diện tích cánh trong bảng số liệu. */
export function liftCoefficient(a: Attitude) {
  // Lực nâng mỗi dải bằng mật độ × tốc độ × lưu lượng xoáy × bề ngang dải; dấu âm vì xoáy nâng quay ngược trục z.
  return STRIPS.reduce((sum, s, i) => sum - 4 * strength(i, a) * (s.b.z - s.a.z), 0) / FACTS.wingArea.value
}

/** Phân bố xoáy theo dây cung: dày ở mép trước như tấm phẳng, thêm một phần ở giữa do cánh cong. */
const CHORDWISE = [[0.03, 0.27], [0.12, 0.22], [0.26, 0.17], [0.42, 0.13], [0.6, 0.11], [0.8, 0.1]] as const
const CENTROID = CHORDWISE.reduce((s, [x, w]) => s + x * w, 0)
/** Bề dày cánh giữa hai mốc liên tiếp: phần tăng là nguồn, phần giảm là hút. */
const SHAPE_X = [0, 0.07, 0.19, 0.34, 0.51, 0.7, 1]
const thicknessAt = (x: number) => { const s = shapeAt(8); return (s.up(x) - s.lo(x)) / (s.up(0.35) - s.lo(0.35)) }
const SOURCES = CHORDWISE.map((_, i) => thicknessAt(SHAPE_X[i + 1]!) - thicknessAt(SHAPE_X[i]!))

/** `wake`: các đoạn xoáy sau cánh đã cuộn theo gió, mỗi đoạn 7 số. Chưa có thì xoáy chạy thẳng về phía sau. */
interface Lattice { bound: Float64Array; trails: Float64Array; links: Float64Array; wake?: Float64Array }
/** Bán kính lõi xoáy bình phương: trong lõi gió quay như một khối đặc chứ không nhanh tới vô cùng. */
const WAKE_CORE = 0.3 ** 2
function lattice(a: Attitude): Lattice {
  const bound: number[] = []
  const trails: number[] = []
  const links: number[] = []
  let last = 0
  STRIPS.forEach((s, i) => {
    const g = strength(i, a)
    const chord = s.a.distanceTo(s.ta) / 2 + s.b.distanceTo(s.tb) / 2
    CHORDWISE.forEach(([x, w], k) => {
      const [p, q] = [at(s, 0, x), at(s, 1, x)]
      bound.push(...p.toArray(), ...q.toArray(), g * w, SOURCES[k]! * s.thick * chord)
    })
    // Sợi xoáy ở mép trong của dải mang phần chênh so với dải trước. Dải đầu ở giữa thân nối với cánh bên kia.
    if (i > 0) {
      trails.push(...s.ta.toArray(), last - g)
      links.push(...at(s, 0, CENTROID).toArray(), ...s.ta.toArray(), last - g)
    }
    last = g
    if (i === STRIPS.length - 1) {
      trails.push(...s.tb.toArray(), g)
      links.push(...at(s, 1, CENTROID).toArray(), ...s.tb.toArray(), g)
    }
  })
  return { bound: Float64Array.from(bound), trails: Float64Array.from(trails), links: Float64Array.from(links) }
}

const BODY = (() => {
  const xs = [...linspace(0, 1, 12).map((t) => 6 * t * t), ...linspace(6, 24, 12).slice(1), ...linspace(24, FACTS.length.value, 16).slice(1)]
  const area = (x: number) => (Math.PI * half(x) * (skinTop(x) - bottom(x))) / 2
  return Float64Array.from(xs.slice(1).flatMap((x1, i) => {
    const x0 = xs[i]!
    const m = (x0 + x1) / 2
    return [m, mid(m), area(x1) - area(x0), 2 * area(m) * (x1 - x0), Math.max(0.05, (0.35 * half(m)) ** 2)]
  }))
})()

export type Velocity = (x: number, y: number, z: number, out: Float64Array) => Float64Array

const WAKE_END = 70
const WAKE_STEP = 0.7

/**
 * Cho các sợi xoáy trôi theo chính luồng gió chúng tạo ra. Sau vài vòng lặp, mép ngoài của tấm xoáy tự cuộn
 * lại thành xoáy đầu cánh, giống vệt khói vẫn thấy sau máy bay thật.
 */
export function rolledWake(a: Attitude, rounds = 10): Lattice {
  const lat = lattice(a)
  const n = lat.trails.length / 4
  const starts = Array.from({ length: n }, (_, i) => lat.trails.subarray(i * 4, i * 4 + 4))
  const steps = Math.ceil((WAKE_END - 17) / WAKE_STEP)
  let lines = starts.map(([x, y, z]) => Float64Array.from({ length: (steps + 1) * 3 }, (_, k) => (k % 3 === 0 ? x! + Math.floor(k / 3) * WAKE_STEP : k % 3 === 1 ? y! : z!)))
  const pack = () => {
    const wake: number[] = []
    lines.forEach((l, i) => { for (let k = 0; k < steps; k++) wake.push(...l.subarray(k * 3, k * 3 + 6), starts[i]![3]!) })
    return { ...lat, trails: Float64Array.from(lines.flatMap((l, i) => [...l.subarray(steps * 3), starts[i]![3]!])), wake: Float64Array.from(wake) }
  }
  const v = new Float64Array(3)
  for (let r = 0; r < rounds; r++) {
    const field = velocityField(a, pack())
    lines = lines.map((l) => {
      const next = l.slice()
      for (let k = 0; k < steps; k++) {
        field((l[k * 3]! + l[k * 3 + 3]!) / 2, (l[k * 3 + 1]! + l[k * 3 + 4]!) / 2, (l[k * 3 + 2]! + l[k * 3 + 5]!) / 2, v)
        const s = Math.hypot(v[0]!, v[1]!, v[2]!)
        for (let j = 0; j < 3; j++) next[k * 3 + 3 + j] = next[k * 3 + j]! + (v[j]! / s) * WAKE_STEP
      }
      return next.map((x, i) => 0.5 * (x + l[i]!))
    })
  }
  return pack()
}

/** Tâm xoáy đầu cánh trái ở mốc x: chỗ các sợi xoáy dồn lại dày nhất. */
export function vortexCentre({ wake = new Float64Array() }: Lattice, x: number): [number, number] {
  const near: number[][] = []
  for (let i = 0; i < wake.length; i += 7) if (wake[i]! <= x && wake[i + 3]! > x && wake[i + 2]! > 9) near.push([wake[i + 1]!, wake[i + 2]!, Math.abs(wake[i + 6]!)])
  const weigh = (y: number, z: number, r: number) => near.map(([a, b, g]) => g! * Math.exp(-((a! - y) ** 2 + (b! - z) ** 2) / (r * r)))
  let best = near.map(([y, z]) => ({ y: y!, z: z!, w: weigh(y!, z!, 0.9).reduce((s, v) => s + v, 0) })).sort((a, b) => b.w - a.w)[0]!
  for (let k = 0; k < 20; k++) {
    const w = weigh(best.y, best.z, 0.9)
    const sum = w.reduce((s, v) => s + v, 0)
    best = { y: near.reduce((s, n, i) => s + n[0]! * w[i]!, 0) / sum, z: near.reduce((s, n, i) => s + n[1]! * w[i]!, 0) / sum, w: sum }
  }
  return [best.y, best.z]
}

/** Vận tốc gió tại một điểm, theo bội số của tốc độ gió ở xa. */
export function velocityField(a: Attitude, { bound, trails, links, wake }: Lattice = lattice(a)): Velocity {
  const [ux, uy] = [Math.cos(a.alpha * DEG), Math.sin(a.alpha * DEG)]
  const w = new Float64Array(3)
  return (x: number, y: number, z: number, out: Float64Array) => {
    out[0] = ux; out[1] = uy; out[2] = 0
    for (let i = 0; i < BODY.length; i += 5) {
      const dx = x - BODY[i]!, dy = y - BODY[i + 1]!
      const r2 = dx * dx + dy * dy + z * z + BODY[i + 4]!
      const r3 = FOUR_PI * r2 * Math.sqrt(r2)
      const q = BODY[i + 2]! / r3
      // Lưỡng cực: gió thổi chếch từ bụng lên phải vòng qua thân.
      const m = (BODY[i + 3]! * uy) / r3
      const along = (3 * m * dy) / r2
      out[0]! += q * dx + along * dx
      out[1]! += q * dy + along * dy - m
      out[2] += q * z + along * z
    }
    for (let side = 1; side >= -1; side -= 2) {
      const pz = z * side
      w.fill(0)
      for (let i = 0; i < bound.length; i += 8) segment(bound[i]!, bound[i + 1]!, bound[i + 2]!, bound[i + 3]!, bound[i + 4]!, bound[i + 5]!, x, y, pz, bound[i + 6]!, bound[i + 7]!, 0.03, w)
      for (let i = 0; i < links.length; i += 7) segment(links[i]!, links[i + 1]!, links[i + 2]!, links[i + 3]!, links[i + 4]!, links[i + 5]!, x, y, pz, links[i + 6]!, 0, 0.12, w)
      if (wake) for (let i = 0; i < wake.length; i += 7) segment(wake[i]!, wake[i + 1]!, wake[i + 2]!, wake[i + 3]!, wake[i + 4]!, wake[i + 5]!, x, y, pz, wake[i + 6]!, 0, WAKE_CORE, w)
      for (let i = 0; i < trails.length; i += 4) trail(trails[i]!, trails[i + 1]!, trails[i + 2]!, x, y, pz, trails[i + 3]!, wake ? WAKE_CORE : 0.12, w)
      out[0]! += w[0]!; out[1]! += w[1]!; out[2] += side * w[2]!
    }
    return out
  }
}

/** Động cơ trái: tâm miệng hút và độ chếch, khớp với aircraft.ts. */
export interface Nacelle { x: number; y: number; z: number; length: number; inner: number; outer: number; tilt: number }

/**
 * Đẩy một điểm ra khỏi vỏ máy bay. Dòng thế tính gần đúng nên đường gió sát vỏ có thể lấn vào vài centimet;
 * bước này giữ nó trượt trên mặt vỏ. `margin` là khoảng hở.
 */
export function clear(p: Float64Array, a: Attitude, nacelle: Nacelle, margin: number, above: boolean) {
  const side = p[2]! < 0 ? -1 : 1
  const x = p[0]!
  let z = p[2]! * side
  // Cánh chính.
  if (z > 1.6 && z < SHARKLET) {
    const s = shapeAt(z)
    const c = chordAt(z)
    const k = (x - onWing(z, [0, 0]).x) / c
    if (k > -0.02 && k < 1.12) {
      const t = Math.min(1, Math.max(0, k))
      const drop = z > 2.2 && z < 13.2 ? a.flap * Math.max(0, k - 0.72) * c * 0.62 : 0
      const up = onWing(z, [t, s.up(t)]).y - drop + margin
      const lo = onWing(z, [t, s.lo(t)]).y - drop - margin
      if (p[1]! < up && p[1]! > lo) p[1] = above ? up : lo
    }
  }
  // Cánh đuôi ngang và cánh đuôi đứng.
  if (z > 0.6 && z < STAB.reach) {
    const [lead, c] = [STAB.x + z * STAB.sweepTan, lerp(STAB.root, STAB.tip, z / STAB.reach)]
    const k = (x - lead) / c
    if (k > 0 && k < 1) {
      const y = STAB.y + z * Math.tan(STAB.dihedral)
      const h = 0.05 * c * Math.sqrt(4 * k * (1 - k)) + margin
      if (Math.abs(p[1]! - y) < h) p[1] = p[1]! > y ? y + h : y - h
    }
  }
  const f = (p[1]! - FIN.y) / FIN.reach
  if (f > 0.03 && f < 1) {
    const [lead, c] = [FIN.x + f * FIN.reach * FIN.sweepTan, lerp(FIN.root, FIN.tip, f)]
    const k = (x - lead) / c
    if (k > 0 && k < 1) z = Math.max(z, 0.055 * c * Math.sqrt(4 * k * (1 - k)) + margin)
  }
  // Vỏ động cơ: ngoài thì đẩy ra, trong thì giữ trong lòng ống và tránh lõi.
  const nx = x - nacelle.x
  if (nx > -0.05 && nx < nacelle.length) {
    const [cy, cz] = [nacelle.y + Math.sin(nacelle.tilt) * nx, nacelle.z]
    const [dy, dz] = [p[1]! - cy, z - cz]
    const r = Math.hypot(dy, dz) || 1e-6
    const [lo, hi] = [nacelle.inner - margin, nacelle.outer * (nx < 0.4 ? 0.86 + 0.35 * nx : nx > 2 ? 1 - 0.13 * (nx - 2) : 1) + margin]
    const core = nx < 1.4 ? 0 : (nx < 2.6 ? 0.68 : lerp(0.68, 0.1, (nx - 2.6) / 2.5)) + margin / 2
    const want = r > (nacelle.inner + nacelle.outer) / 2 ? Math.max(r, hi) : Math.max(core, Math.min(r, lo))
    p[1] = cy + (dy / r) * want
    z = cz + (dz / r) * want
  }
  // Thân và vỏ bụng.
  if (x > 0 && x < FACTS.length.value) {
    const m = mid(x)
    const push = (cy: number, hy: number, hz: number) => {
      const r = Math.hypot((p[1]! - cy) / hy, z / hz)
      if (r < 1 && r > 1e-6) { p[1] = cy + (p[1]! - cy) / r; z /= r }
    }
    if (x > 10.4 && x < 22.3) { const e = Math.sqrt(Math.max(0, 1 - ((x - 16.35) / 5.95) ** 4)); push(-1.5, 0.82 * e + margin, 2.3 * e + margin) }
    push(m, (p[1]! > m ? skinTop(x) - m : m - bottom(x)) + margin, half(x) + margin)
  }
  p[2] = z * side
}

/** Một đường gió: các điểm tại những mốc x chung cho mọi đường, kèm thời gian gió đi tới đó. */
export const STATIONS = Float64Array.from([...linspace(-18, -2, 14), ...linspace(-2, 40, 118).slice(1), ...linspace(40, 66, 27).slice(1)])

export interface Seed { x: number; y: number; z: number; margin: number; /** Đường gió đi qua động cơ thì phụt ra nhanh hơn bấy nhiêu lần. */ jet?: number }

export function traceLine(seed: Seed, a: Attitude, nacelle: Nacelle, velocity: Velocity = velocityField(a)): Float32Array {
  const above = seed.y > onWing(Math.min(16, Math.abs(seed.z)), [0, 0]).y
  const v = new Float64Array(3)
  const half2 = new Float64Array(3)
  const n = STATIONS.length
  const out = new Float32Array(n * 4)
  const run = (dir: 1 | -1) => {
    const p = Float64Array.from([seed.x, seed.y, seed.z])
    const q = new Float64Array(3)
    let time = 0
    let i = dir === 1 ? STATIONS.findIndex((x) => x >= seed.x) : n - 1 - STATIONS.toReversed().findIndex((x) => x < seed.x)
    for (let guard = 0; guard < 900 && i >= 0 && i < n; guard++) {
      const near = p[0]! > -3 && p[0]! < 39
      const fine = near || (p[2]! > 10 && p[0]! < 67)
      const ds = (fine ? 0.26 : 0.8) * dir
      velocity(p[0]!, p[1]!, p[2]!, v)
      const s1 = Math.hypot(v[0]!, v[1]!, v[2]!)
      for (let k = 0; k < 3; k++) half2[k] = p[k]! + (v[k]! / s1) * ds * 0.5
      velocity(half2[0]!, half2[1]!, half2[2]!, v)
      const s2 = Math.max(0.12, Math.hypot(v[0]!, v[1]!, v[2]!))
      // Sát điểm dừng gió gần như đứng yên; giữ tối thiểu một chút tiến lên để đường gió không kẹt ở đó.
      const vx = Math.max(v[0]! / s2, 0.25)
      q.set(p)
      p[0]! += vx * ds; p[1]! += (v[1]! / s2) * ds; p[2]! += (v[2]! / s2) * ds
      if (near) clear(p, a, nacelle, seed.margin, above)
      const step = Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!)
      const dt = (step / s2 / (seed.jet && p[0]! > nacelle.x + 1.2 ? seed.jet : 1)) * dir
      while (i >= 0 && i < n && (dir === 1 ? STATIONS[i]! <= p[0]! : STATIONS[i]! >= p[0]!)) {
        const t = (STATIONS[i]! - q[0]!) / (p[0]! - q[0]! || 1e-9)
        out.set([lerp(q[0]!, p[0]!, t), lerp(q[1]!, p[1]!, t), lerp(q[2]!, p[2]!, t), time + dt * t], i * 4)
        i += dir
      }
      time += dt
    }
  }
  run(-1)
  run(1)
  return out
}
