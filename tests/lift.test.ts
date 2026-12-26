import { expect, test } from 'vitest'
import { brakeBlock, calibrated, CONFIGS, configAt, density, dumped, liftAt, liftForce, KNOT, pressureAltitude, slowCut, soundSpeed, spoilerAngles, stallSpeed, standardAir } from '../src/machines/airliner/physics/lift'

test('không khí theo khí quyển chuẩn ISA', () => {
  expect(density(1013.25, 15)).toBeCloseTo(1.225, 3)
  expect(pressureAltitude(1013.25)).toBeCloseTo(0, 0)
  expect(Math.abs(pressureAltitude(238.42) - 10668)).toBeLessThan(10)
  expect(calibrated(200, 1013.25, 15)).toBeCloseTo(200, 1)
  expect(Math.abs(calibrated(450, 238.42, -54.34) - 266)).toBeLessThan(4)
})
test('độ cao tính bằng feet ra đúng áp suất và nhiệt độ', () => {
  expect(standardAir(0).pressure).toBeCloseTo(1013.25, 2)
  expect(Math.abs(standardAir(35000).pressure - 238.42)).toBeLessThan(0.1)
  expect(standardAir(35000).temp).toBeCloseTo(-54.34, 1)
  expect(standardAir(39800).temp).toBeCloseTo(-56.5, 5)
  for (const ft of [1000, 20000, 39000]) expect(pressureAltitude(standardAir(ft).pressure) / 0.3048).toBeCloseTo(ft, -1)
})
test('mở thêm cánh tà thì lực nâng và góc thất tốc hợp lý', () => {
  const rows = CONFIGS.map((c) => ({ c: c.name, max: c.clMax, at5: liftAt(5, c.flap, c.clMax).cl, stall: liftAt(5, c.flap, c.clMax).stall }))
  for (let i = 1; i < rows.length; i++) { expect(rows[i]!.max).toBeGreaterThan(rows[i - 1]!.max); expect(rows[i]!.at5).toBeGreaterThan(rows[i - 1]!.at5) }
  for (const c of CONFIGS) {
    const s = liftAt(0, c.flap, c.clMax).stall
    expect(liftAt(s, c.flap, c.clMax).cl).toBeCloseTo(c.clMax, 5)
    expect(liftAt(s + 4, c.flap, c.clMax).cl).toBeLessThan(c.clMax)
    expect(liftAt(s - 4.01, c.flap, c.clMax).cl).toBeCloseTo(liftAt(s - 3.99, c.flap, c.clMax).cl, 2)
  }
  expect(configAt(1, 200).flap).toBe(10)
  expect(configAt(1, 220).flap).toBe(0)
})
test('các tình huống mẫu', () => {
  const show = (n: string, kt: number, p: number, t: number, k: number, tonnes: number) => {
    const c = CONFIGS[k]!, rho = density(p, t), mach = kt * KNOT / soundSpeed(t)
    for (let a = -3; a < 18; a += 0.1) if (liftForce(rho, kt * KNOT, liftAt(a, c.flap, c.clMax, mach).cl) >= tonnes * 9810) { process.stderr.write(`${n} alpha ${a.toFixed(1)} stall ${liftAt(a, c.flap, c.clMax, mach).stall.toFixed(1)} mach ${mach.toFixed(2)} cas ${calibrated(kt, p, t).toFixed(0)}\n`); return }
    process.stderr.write(`${n} khong du\n`)
  }
  show('cat canh', 155, 1013, 15, 1, 79); show('cat canh 2', 155, 1013, 15, 2, 79); show('bay bang', 450, 238, -54, 0, 72); show('ha canh', 138, 1013, 15, 4, 66)
})
test('tấm cản và giới hạn góc mũi', () => {
  expect(brakeBlock(2, 4, 3)).toBe('flaps')
  expect(brakeBlock(2, 0, 10)).toBe('alpha')
  expect(brakeBlock(3, 4, 3)).toBe(null)
  expect(spoilerAngles(2, null)).toEqual([0, 20, 40, 40, 0])
  expect(spoilerAngles(2, 'flaps')).toEqual([0, 0, 0, 0, 0])
  expect(dumped(spoilerAngles(3, null))).toBeCloseTo(1)
  const cl = [0, 1, 2, 3].map((b) => liftAt(3, 0, CONFIGS[0]!.clMax, 0, dumped(spoilerAngles(b, null))).cl)
  for (let i = 1; i < 4; i++) expect(cl[i]!).toBeLessThan(cl[i - 1]!)
  expect(stallSpeed(78, CONFIGS[4]!.clMax)).toBeCloseTo(120, 5)
  expect(slowCut(300, 120)).toBe(0)
  expect(slowCut(110, 120)).toBe(5)
})
