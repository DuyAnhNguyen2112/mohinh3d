import type { Machine } from '../../core/machine'
import { PARTS } from './content'
import { buildAircraft } from './parts/aircraft'
import { fanRpm, shaftRpm, spool, targetN1, tipSpeed, type EngineState } from './physics/spool'
import { FACTS, GROUND, SOURCES } from './spec'

/** Hết ga, quạt thật quay gần 55 vòng mỗi giây, mắt không theo kịp nên hình được làm chậm lại. */
const SLOW_MOTION = 80

export const airliner: Machine<EngineState> = {
  id: 'may-bay',
  name: 'Máy bay chở khách',
  summary: 'Airbus A320neo, sơn theo VN-A514 của Vietnam Airlines',
  params: [
    {
      id: 'throttle', label: 'Tay ga', unit: '%', min: 0, max: 100, step: 1, initial: 40,
      help: 'Đẩy tay ga lên, nhiên liệu vào nhiều hơn và quạt quay nhanh dần.',
      marks: [{ value: 0, label: 'Không tải' }, { value: 100, label: 'Cất cánh' }],
    },
  ],
  readouts: [
    { id: 'shaft', label: 'Trục kéo quạt (N1)', unit: 'vòng/phút', digits: 0, confidence: 'estimated', value: shaftRpm },
    { id: 'fan', label: 'Quạt, sau hộp số', unit: 'vòng/phút', digits: 0, confidence: 'estimated', value: fanRpm },
    { id: 'tip', label: 'Tốc độ đầu cánh quạt', unit: 'm/s', digits: 0, confidence: 'estimated', value: tipSpeed },
  ],
  parts: PARTS,
  facts: FACTS,
  sources: SOURCES,
  caveats: [
    `Quạt quay chậm hơn thật ${SLOW_MOTION} lần để mắt kịp nhìn.`,
    'Kích thước chính theo EASA, chi tiết đo từ ảnh chụp bên trái; bên phải dựng đối xứng.',
    'Mô hình học tập, không liên kết với Airbus hay Vietnam Airlines.',
  ],
  initialState: (p) => ({ n1: targetN1(p.throttle ?? 0) }),
  step: (s, p, dt) => spool(s, p.throttle ?? 0, dt),
  build: () => {
    const { root, scenery, anchors, rotors } = buildAircraft()
    return {
      root,
      scenery,
      anchors,
      update: (s, dt) => {
        const turn = ((fanRpm(s) / 60) * Math.PI * 2 * dt) / SLOW_MOTION
        for (const r of rotors) r.rotation.x += turn
      },
    }
  },
  camera: { position: [-19.5, 6.2, 31], target: [17, 0.7, 0.6], min: 1.6, max: 95, floor: GROUND, slab: 7.5 },
}
