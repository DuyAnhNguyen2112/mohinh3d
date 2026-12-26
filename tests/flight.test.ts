import { Mesh, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { buildAircraft } from '../src/machines/airliner/parts/aircraft'
import { rigAircraft } from '../src/machines/airliner/rig'
import { MOVE_TIME, MOVES, steer } from '../src/machines/airliner/show/story'
import { aloft, type Controls, CONTROLS_START, EMPTY, type Flight, FLIGHT_START, fly, fuelRoom, maxThrust, reach, TANKS } from '../src/machines/airliner/physics/flight'
import { KNOT, standardAir } from '../src/machines/airliner/physics/lift'
import { FACTS } from '../src/machines/airliner/spec'

const run = (c: Partial<Controls>, seconds: number, from: Flight = FLIGHT_START, dt = 0.05) => {
  const controls = { ...CONTROLS_START, ...c }
  let f = from
  for (let t = 0; t < seconds - 1e-9; t += dt) f = fly(f, controls, dt)
  return { f, a: aloft(f, controls) }
}
const near = (value: number, wanted: number, share: number) => expect(Math.abs(value / wanted - 1), `${value} so với ${wanted}`).toBeLessThan(share)

test('lực đẩy tối đa gần với OpenAP 2.6.2', () => {
  // Cặp số của OpenAP: mức cất cánh khi thấp, mức leo khi cao.
  for (const [ft, kt, kN, share] of [[0, 140, 185, 0.06], [10000, 290, 121, 0.08], [35000, 450, 52, 0.12]] as const) {
    const { pressure, temp } = standardAir(ft)
    near(maxThrust((kt * KNOT) / Math.sqrt(1.4 * 287.05 * (temp + 273.15)), pressure, temp) / 1000, kN, share)
  }
})
test('bay bằng ở 35 000 ft: lực cản và mức tốn nhiên liệu cùng cỡ với OpenAP', () => {
  const a = aloft({ speed: 450 * KNOT, altitude: 35000, fuel: 12.7, power: 0.75 }, CONTROLS_START)
  near(a.mass, 72000, 0.001)
  near(a.drag / 1000, 36, 0.05)
  const { burn } = aloft({ speed: 450 * KNOT, altitude: 35000, fuel: 12.7, power: 0.75 }, CONTROLS_START)
  near(burn, 1669, 0.18)
})
test('lúc mới vào thì gần như cân bằng, tốc độ quanh Mach 0,78', () => {
  const { f, a } = run({}, 60)
  expect(Math.abs(a.thrust / a.drag - 1)).toBeLessThan(0.03)
  expect(a.mach).toBeGreaterThan(0.76)
  expect(a.mach).toBeLessThan(0.81)
  expect(a.trouble).toBeNull()
  const { hours, km } = reach(f, a)
  expect(hours).toBeGreaterThan(4)
  expect(km).toBeLessThan(6500)
})
test('đẩy ga thì nhanh lên, kéo ga thì chậm lại', () => {
  expect(run({ throttle: 85 }, 20).f.speed).toBeGreaterThan(run({}, 20).f.speed)
  expect(run({ throttle: 55 }, 20).f.speed).toBeLessThan(run({}, 20).f.speed)
})
test('kéo hết ga thì máy bay hạ dần chứ không rơi vào thất tốc', () => {
  const { f, a } = run({ throttle: 0 }, 40)
  expect(f.altitude).toBeLessThan(30000)
  expect(f.speed).toBeGreaterThan(a.slowest * 0.98)
  expect(a.trouble).toBe('sinking')
})
test('hết ga thì không vượt quá tốc độ tối đa, và vẫn giữ độ cao', () => {
  const { f, a } = run({ throttle: 100, altitude: 10000 }, 90)
  expect(a.cas).toBeLessThan(FACTS.vmo.value + 1)
  expect(a.mach).toBeLessThan(FACTS.mmo.value + 0.002)
  expect(a.trouble).toBe('limited')
  expect(f.altitude).toBeCloseTo(10000, -2)
})
test('quá nặng để ở độ cao lớn nhất thì phải hạ xuống', () => {
  const { a, f } = run({ altitude: 39800, throttle: 100, payload: 21 }, 2, { ...FLIGHT_START, altitude: 39800, fuel: 13 })
  expect(a.trouble).toBe('thin')
  expect(f.altitude).toBeLessThan(39800)
})
test('hết nhiên liệu thì lượn xuống tới gần mặt đất', () => {
  const start = { ...FLIGHT_START, fuel: 0.05 }
  expect(run({}, 15, start).a.trouble).toBe('empty')
  const { f, a } = run({}, 120, start)
  expect(f.fuel).toBe(0)
  expect(a.trouble).toBe('landed')
  expect(f.altitude).toBeCloseTo(1000, 0)
})
test('chở nặng thì tốn nhiên liệu hơn; tổng khối lượng không vượt mức cho phép', () => {
  const at = (payload: number) => aloft(FLIGHT_START, { ...CONTROLS_START, payload }).drag
  expect(at(20)).toBeGreaterThan(at(0))
  expect(fuelRoom(0)).toBe(TANKS)
  for (const p of [0, 10, 21]) expect(EMPTY + p + fuelRoom(p)).toBeLessThanOrEqual(79.0001)
})
test('leo và hạ độ cao tới đúng nơi đã chọn', () => {
  const low = { ...FLIGHT_START, altitude: 5000, speed: 170 }
  expect(run({ throttle: 90, altitude: 30000 }, 120, low).f.altitude).toBeCloseTo(30000, -2)
  expect(run({ throttle: 25, altitude: 8000 }, 90).f.altitude).toBeCloseTo(8000, -2)
})
test('kết quả gần như không phụ thuộc tốc độ khung hình', () => {
  const [a, b] = [0.016, 0.1].map((dt) => run({ throttle: 90 }, 12, FLIGHT_START, dt).f)
  expect(Math.abs(a!.speed - b!.speed)).toBeLessThan(0.5)
})
test('cánh lái: làm máy bay lệch đúng phía rồi trở về', () => {
  const peak = (move: number) => Array.from({ length: 90 }, (_, i) => steer(move, i / 10)).reduce((a, b) => (Math.abs(b.bank + b.nose + b.yaw) > Math.abs(a.bank + a.nose + a.yaw) ? b : a))
  expect(peak(1).bank).toBeGreaterThan(20)
  expect(peak(2).bank).toBeLessThan(-20)
  expect(peak(3).nose).toBeGreaterThan(5)
  expect(peak(4).nose).toBeLessThan(-5)
  expect(peak(5).yaw).toBeGreaterThan(6)
  expect(peak(6).yaw).toBeLessThan(-6)
  // Muốn nghiêng trái thì cánh liệng trái hất lên trước; muốn quay trái thì bánh lái hướng lệch trái.
  expect(steer(1, 2.6).aileron).toBeGreaterThan(10)
  expect(steer(3, 2.6).elevator).toBeGreaterThan(10)
  expect(steer(5, 2.6).rudder).toBeGreaterThan(10)
  for (let m = 0; m < MOVES.length; m++) for (const v of Object.values(steer(m, MOVE_TIME - 0.01))) expect(Math.abs(v)).toBeLessThan(0.5)
})
test('chiều quay thật của cánh lái trên mô hình', () => {
  const craft = buildAircraft()
  const rig = rigAircraft(craft)
  // Tâm mép sau của một mảnh, tính trong hệ của cả máy bay.
  const tail = (id: string) => {
    craft.root.updateMatrixWorld(true)
    const out: Vector3[] = []
    craft.root.traverse((o) => {
      if (!(o instanceof Mesh) || o.parent?.userData.part !== id) return
      const p = o.geometry.getAttribute('position')
      let best = new Vector3(-1e9, 0, 0)
      for (let i = 0; i < p.count; i++) { const v = new Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.x > best.x) best = v }
      out.push(best)
    })
    return out
  }
  const [a0, e0, r0] = ['ailerons', 'elevators', 'rudder'].map(tail) as [Vector3[], Vector3[], Vector3[]]
  rig.ailerons(15); rig.elevator(15); rig.rudder(15)
  const [a1, e1, r1] = ['ailerons', 'elevators', 'rudder'].map(tail) as [Vector3[], Vector3[], Vector3[]]
  expect(a0).toHaveLength(2)
  a0.forEach((p, i) => expect(Math.sign(a1[i]!.y - p.y), 'cánh liệng').toBe(Math.sign(p.z)))
  e0.forEach((p, i) => expect(e1[i]!.y, 'bánh lái độ cao').toBeGreaterThan(p.y + 0.05))
  r0.forEach((p, i) => expect(r1[i]!.z, 'bánh lái hướng').toBeGreaterThan(p.z + 0.05))
})
