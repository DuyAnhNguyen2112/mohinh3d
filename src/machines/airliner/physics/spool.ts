import { FACTS } from '../spec'

export interface EngineState {
  /** Vòng quay trục hạ áp, % so với giới hạn 10 047 vòng/phút của EASA. */
  n1: number
}

const IDLE = (100 * FACTS.n1Idle.value) / FACTS.n1Max.value

export const targetN1 = (throttle: number) => IDLE + (100 - IDLE) * Math.min(1, Math.max(0, throttle / 100))

/** Trục nặng nên đuổi theo tay ga với độ trễ bậc nhất. Nghiệm đúng với mọi dt. */
export const spool = (state: EngineState, throttle: number, dt: number): EngineState => {
  const target = targetN1(throttle)
  return { n1: target + (state.n1 - target) * Math.exp(-dt / FACTS.spoolTime.value) }
}

export const shaftRpm = (state: EngineState) => (state.n1 / 100) * FACTS.n1Max.value
/** Quạt nối với trục hạ áp qua hộp số giảm tốc nên quay chậm hơn trục. */
export const fanRpm = (state: EngineState) => shaftRpm(state) / FACTS.gearRatio.value
export const tipSpeed = (state: EngineState) => (Math.PI * FACTS.fanDiameter.value * fanRpm(state)) / 60
