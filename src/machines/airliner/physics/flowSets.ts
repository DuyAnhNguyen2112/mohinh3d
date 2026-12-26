import { FACTS, GROUND } from '../spec'
import type { Attitude, Nacelle } from './flow'
import { CONFIGS, liftAt } from './lift'

export const FLOW_ALPHA = [-15, -6, 3, 12, 21, 30]
/** Các tư thế đã tính sẵn: sáu góc tấn, mỗi góc hai trạng thái cánh tà (thu, mở hết). Qua góc thất tốc thì xoáy yếu đi. */
export const FLOW_SETS: Attitude[] = FLOW_ALPHA.flatMap((alpha) => [CONFIGS[0]!, CONFIGS[4]!].map(({ flap, clMax }) => {
  const { cl, linear } = liftAt(alpha, flap, clMax)
  return { alpha, flap: flap ? 1 : 0, grip: cl / linear }
}))
export const NACELLE: Nacelle = {
  x: FACTS.nacelleX.value, y: GROUND + FACTS.nacelleClearance.value + FACTS.nacelleWidth.value / 2 + 0.05, z: FACTS.engineSpacing.value / 2,
  length: FACTS.nacelleLength.value, inner: 0.96, outer: FACTS.nacelleWidth.value / 2, tilt: (-2 * Math.PI) / 180,
}
