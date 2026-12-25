import { Box3, Mesh } from 'three'
import { describe, expect, it } from 'vitest'
import { initialParams } from '../src/core/machine'
import { partOf } from '../src/core/viewer'
import { airliner } from '../src/machines/airliner'
import { FIN, STAB, trapezoid } from '../src/machines/airliner/parts/tail'
import { chordAt, leadingEdge, WING } from '../src/machines/airliner/parts/wing'
import { rpm, spool, tipSpeed } from '../src/machines/airliner/physics/spool'
import { FACTS, GROUND } from '../src/machines/airliner/spec'

describe('nội dung và nguồn', () => {
  it('số nào ghi "đã xác minh" cũng có nguồn, và mọi nguồn được dẫn đều tồn tại', () => {
    for (const [id, fact] of Object.entries(airliner.facts)) {
      if (fact.confidence === 'verified') expect(fact.source, id).toBeTruthy()
      if (fact.source) expect(airliner.sources[fact.source], id).toBeTruthy()
      expect(fact.note, id).toBeTruthy()
    }
  })
  it('mỗi bộ phận trong mô hình có giải thích và nhãn, và ngược lại', () => {
    const view = airliner.build()
    const built = new Set<string>()
    view.root.traverse((o) => { if (o instanceof Mesh) built.add(partOf(o) ?? 'không thuộc bộ phận nào') })
    const described = airliner.parts.map((p) => p.id).sort()
    expect([...built].sort()).toEqual(described)
    expect(Object.keys(view.anchors).sort()).toEqual(described)
  })
  it('câu giải thích dưới tên đủ ngắn để đọc trong một cái liếc', () => {
    for (const p of airliner.parts) {
      expect(p.hint.length, p.id).toBeGreaterThan(10)
      expect(p.hint.length, p.id).toBeLessThanOrEqual(50)
    }
  })
})

describe('trục quạt', () => {
  const run = (n1: number, throttle: number, seconds: number, dt: number) => {
    let s = { n1 }
    for (let t = 0; t < seconds - 1e-9; t += dt) s = spool(s, throttle, dt)
    return s
  }
  it('đạt 5 000 vòng/phút khi đẩy hết ga', () => {
    expect(rpm(run(20, 100, 30, 0.1))).toBeCloseTo(5000, 0)
  })
  it('đầu cánh quạt vượt tốc độ âm thanh (340 m/s) khi hết ga', () => {
    expect(tipSpeed({ n1: 100 })).toBeCloseTo(454.2, 0)
  })
  it('kết quả không phụ thuộc tốc độ khung hình', () => {
    expect(run(20, 80, 3, 1 / 120).n1).toBeCloseTo(run(20, 80, 3, 0.1).n1, 6)
  })
  it('bắt đầu ở trạng thái đã ổn định', () => {
    const p = initialParams(airliner.params)
    const s = airliner.initialState(p)
    expect(airliner.step(s, p, 1)).toEqual(s)
  })
})

describe('hình dáng khớp số liệu công bố', () => {
  const box = new Box3().setFromObject(airliner.build().root)
  it('dài, rộng, cao đúng trong vòng 3 cm', () => {
    expect(box.max.x - box.min.x).toBeCloseTo(FACTS.length.value, 1)
    expect(Math.abs(box.max.z - box.min.z - FACTS.wingSpan.value)).toBeLessThan(0.1)
    expect(Math.abs(box.max.y - box.min.y - FACTS.height.value)).toBeLessThan(0.03)
  })
  it('bánh xe chạm đất, không lún', () => {
    expect(Math.abs(box.min.y - GROUND)).toBeLessThan(0.01)
  })
  it('diện tích cánh 122,4 m² và góc cụp 25° ở đường 1/4 dây cung', () => {
    const n = 4000
    let half = 0
    for (let i = 0; i < n; i++) half += (chordAt(((i + 0.5) / n) * WING.semi) * WING.semi) / n
    expect(Math.abs(2 * half - FACTS.wingArea.value)).toBeLessThan(0.5)
    const quarter = (z: number) => leadingEdge(z) + chordAt(z) / 4
    const sweep = (Math.atan((quarter(WING.semi) - quarter(WING.kink)) / (WING.semi - WING.kink)) * 180) / Math.PI
    expect(Math.abs(sweep - FACTS.wingSweep.value)).toBeLessThan(0.6)
  })
  it('cánh đuôi có đúng diện tích và đỉnh nằm ở chiều cao máy bay', () => {
    const area = (t: ReturnType<typeof trapezoid>) => ((t.root + t.tip) / 2) * t.reach
    expect(area(FIN)).toBeCloseTo(FACTS.finArea.value, 6)
    expect(2 * area(STAB)).toBeCloseTo(FACTS.tailArea.value, 6)
    expect(FIN.y + FIN.reach - GROUND).toBeCloseTo(FACTS.height.value, 6)
  })
})
