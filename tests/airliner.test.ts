import { Mesh } from 'three'
import { describe, expect, it } from 'vitest'
import { initialParams } from '../src/core/machine'
import { partOf } from '../src/core/viewer'
import { airliner } from '../src/machines/airliner'
import { rpm, spool, tipSpeed } from '../src/machines/airliner/physics/spool'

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
