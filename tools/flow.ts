// Chạy bằng `npm run flow` sau khi đổi hình dáng thân, cánh, đuôi hay các tư thế trong flowSets.ts.
// Tính sẵn các đường gió quanh máy bay cho vài tư thế mẫu. Trang web chỉ nội suy giữa các tư thế này.
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { linspace } from '../src/core/geometry/curve'
import { rolledWake, STATIONS, traceLine, velocityField, vortexCentre, type Seed } from '../src/machines/airliner/physics/flow'
import { FLOW_SETS, NACELLE } from '../src/machines/airliner/physics/flowSets'
import { angleAt, half, mid, skinTop, bottom } from '../src/machines/airliner/parts/fuselage'
import { onWing, shapeAt, SHARKLET_BACK } from '../src/machines/airliner/parts/wing'
import { FIN, STAB } from '../src/machines/airliner/parts/tail'

/** 10 là đường chạy sát mặt trên cánh: khi thất tốc, chính những đường này rối tung. */
type Kind = 0 | 1 | 2 | 3 | 10
const seeds: (Seed & { kind: Kind; from: number; ring?: [number, number] })[] = []
const add = (kind: Kind, x: number, y: number, z: number, margin: number, more: { jet?: number; from?: number } = {}) => seeds.push({ kind, x, y, z, margin, from: -99, ...more })
// Quanh thân: ba lớp, đặt ở thân trước để gió ôm từ mũi ra sau.
for (const [i, a] of linspace(0.06, Math.PI - 0.06, 15).entries()) for (const gap of i % 2 ? [0.13, 0.75] : [0.32]) {
  const x = 8.5
  const h = Math.cos(a) > 0 ? skinTop(x) - mid(x) : mid(x) - bottom(x)
  add(0, x, mid(x) + (h + gap) * Math.cos(a), (half(x) + gap) * Math.sin(a), Math.min(gap, 0.12))
}
// Trên và dưới cánh.
linspace(2.5, 17.2, 34).forEach((z, i) => {
  const s = shapeAt(Math.min(z, 16.2))
  const w = Math.min(z, 16.1)
  const top = onWing(w, [0.35, s.up(0.35)])
  const low = onWing(w, [0.35, s.lo(0.35)])
  add(10, top.x, top.y + 0.1, z, 0.07)
  if (i % 2) add(10, top.x, top.y + 0.55, z, 0.1)
  if (i % 4 === 0) add(0, top.x, top.y + 1.6, z, 0.1)
  if (i % 2 === 0) add(0, low.x, low.y - 0.13, z, 0.08)
  else if (i % 4 === 1) add(0, low.x, low.y - 0.7, z, 0.1)
})
// Vòng nhỏ quanh đỉnh cánh cong: những đường này sẽ cuộn thành xoáy.
const tip = SHARKLET_BACK.at(-1)!
for (const [r, n] of [[0.16, 4], [0.42, 6]] as const) for (let i = 0; i < n; i++) {
  const a = ((i + r) / n) * Math.PI * 2
  add(1, tip.x + 0.5, tip.y - 0.12 + r * Math.cos(a), tip.z - 0.05 + r * Math.sin(a), 0.05)
}
// Các đường quấn quanh lõi xoáy phía sau: vị trí đặt lại theo từng tư thế, ở dưới.
const CORE_X = 46
for (const [r, n] of [[0.22, 3], [0.5, 5], [0.95, 6]] as const) for (let i = 0; i < n; i++) seeds.push({ kind: 1, x: CORE_X, y: 0, z: 0, margin: 0.05, from: -99, ring: [r, ((i + r) / n) * Math.PI * 2] })
for (const [r, n] of [[0.25, 3], [0.6, 4]] as const) for (let i = 0; i < n; i++) {
  const p = onWing(13.2, [1.12, 0])
  const a = ((i + r) / n) * Math.PI * 2
  add(1, p.x, p.y + r * Math.cos(a), p.z + r * Math.sin(a), 0.05)
}
// Đuôi.
for (const t of linspace(0.18, 0.96, 6)) add(0, FIN.x + t * FIN.reach * FIN.sweepTan + 0.6, FIN.y + t * FIN.reach, 0.32, 0.1)
for (const z of linspace(1.6, 6.1, 6)) for (const d of [0.22, -0.22]) add(0, STAB.x + z * STAB.sweepTan + 0.6, STAB.y + z * Math.tan(STAB.dihedral) + d, z, 0.08)
// Ngoài vỏ động cơ, qua quạt, và dòng nóng phụt ra từ lõi.
for (let i = 0; i < 10; i++) {
  const a = ((i + 0.5) / 10) * Math.PI * 2
  add(0, NACELLE.x + 1.6, NACELLE.y - 0.05 + (NACELLE.outer + 0.12) * Math.cos(a), NACELLE.z + (NACELLE.outer + 0.12) * Math.sin(a), 0.08)
}
for (const [r, n] of [[0.86, 12], [0.55, 6]] as const) for (let i = 0; i < n; i++) {
  const a = ((i + r) / n) * Math.PI * 2
  add(2, NACELLE.x + 0.3, NACELLE.y + r * Math.cos(a), NACELLE.z + r * Math.sin(a), 0.05, { jet: 2 })
}
for (let i = 0; i < 9; i++) {
  const a = ((i + 0.3) / 9) * Math.PI * 2
  const r = i % 3 ? 0.36 : 0.2
  add(3, NACELLE.x + 5.1, NACELLE.y - 0.17 + r * Math.cos(a), NACELLE.z + r * Math.sin(a), 0, { jet: 2.6, from: NACELLE.x + (i % 3 ? 4.35 : 5) })
}
void angleAt

const [out] = process.argv.slice(2)
if (isMainThread) {
  const n = STATIONS.length
  const sets = await Promise.all(FLOW_SETS.map((_, set) => new Promise<Float32Array>((ok, no) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { set } })
    w.once('message', ok); w.once('error', no)
  })))
  // Mỗi điểm giữ y, z và thời gian; x là mốc chung. Làm tròn tới 2 mm (y, z) và 2 cm (thời gian).
  const data = new Int16Array(sets.length * seeds.length * n * 3)
  let k = 0
  let wild = 0
  for (const s of sets) for (let i = 0; i < s.length; i += 4) {
    const q = [s[i + 1]! * 500, s[i + 2]! * 500, s[i + 3]! * 50]
    if (q.some((v) => !(Math.abs(v) < 32700))) wild++
    for (const v of q) data[k++] = Math.round(Math.max(-32700, Math.min(32700, v)))
  }
  const head = Int16Array.from([sets.length, seeds.length, n, 0, ...seeds.flatMap((s) => [s.kind, Math.round(s.from * 100)])])
  // Ghi hiệu số giữa hai điểm liền nhau trên một đường: số nhỏ nên nén được nhiều hơn.
  const line = n * 3
  for (let i = data.length - 1; i >= 0; i--) if (i % line > 2) data[i] = data[i]! - data[i - 3]!
  const packed = gzipSync(Buffer.concat([Buffer.from(head.buffer), Buffer.from(data.buffer)]), { level: 9 })
  writeFileSync(out!, `// Tính sẵn bằng tools/flow.ts, đừng sửa tay.\nexport default '${packed.toString('base64')}'\n`)
  console.log({ sets: sets.length, lines: seeds.length, stations: n, bytes: packed.length, wild })
} else {
  const a = FLOW_SETS[workerData.set as number]!
  const wake = rolledWake(a)
  const v = velocityField(a, wake)
  const [cy, cz] = vortexCentre(wake, CORE_X)
  for (const s of seeds) if (s.ring) { s.y = cy + s.ring[0] * Math.cos(s.ring[1]); s.z = cz + s.ring[0] * Math.sin(s.ring[1]) }
  console.log(workerData.set, 'tâm xoáy', cy.toFixed(2), cz.toFixed(2))
  const all = new Float32Array(seeds.length * STATIONS.length * 4)
  seeds.forEach((s, i) => all.set(traceLine(s, a, NACELLE, v), i * STATIONS.length * 4))
  parentPort!.postMessage(all)
}
