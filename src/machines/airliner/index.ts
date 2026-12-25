import { Vector3 } from 'three'
import type { Machine } from '../../core/machine'
import { PARTS } from './content'
import { buildEngine } from './parts/engine'
import { rpm, spool, targetN1, tipSpeed, type EngineState } from './physics/spool'
import { FACTS, SOURCES } from './spec'

/** Quạt thật quay hơn 80 vòng mỗi giây, mắt không theo kịp nên hình được làm chậm lại. */
const SLOW_MOTION = 100

export const airliner: Machine<EngineState> = {
  id: 'may-bay',
  name: 'Máy bay chở khách',
  summary: 'Hai động cơ phản lực, cỡ A320',
  params: [
    {
      id: 'throttle', label: 'Tay ga', unit: '%', min: 0, max: 100, step: 1, initial: 40,
      help: 'Đẩy tay ga lên, nhiên liệu vào nhiều hơn và quạt quay nhanh dần.',
      marks: [{ value: 0, label: 'Không tải' }, { value: 100, label: 'Cất cánh' }],
    },
  ],
  readouts: [
    { id: 'n1', label: 'Vòng quay quạt (N1)', unit: '%', digits: 0, confidence: 'estimated', value: (s) => s.n1 },
    { id: 'rpm', label: 'Tốc độ quay', unit: 'vòng/phút', digits: 0, confidence: 'estimated', value: rpm },
    { id: 'tip', label: 'Tốc độ đầu cánh quạt', unit: 'm/s', digits: 0, confidence: 'estimated', value: tipSpeed },
  ],
  parts: PARTS,
  facts: FACTS,
  sources: SOURCES,
  caveats: [`Hình quay chậm hơn thật ${SLOW_MOTION} lần để mắt kịp nhìn.`],
  initialState: (p) => ({ n1: targetN1(p.throttle ?? 0) }),
  step: (s, p, dt) => spool(s, p.throttle ?? 0, dt),
  build: () => {
    const engine = buildEngine({ open: true })
    return {
      root: engine.root,
      anchors: engine.anchors satisfies Record<string, Vector3>,
      update: (s, dt) => {
        engine.rotor.rotation.x += ((rpm(s) / 60) * Math.PI * 2 * dt) / SLOW_MOTION
      },
    }
  },
  camera: { position: [-4.6, 1.9, 5.4], target: [1.75, -0.05, 0], min: 2.6, max: 14, floor: -1.5 },
}
