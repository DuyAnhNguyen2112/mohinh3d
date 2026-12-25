import { FACTS, N1_RATED_RPM } from '../spec'

export interface EngineState {
  /** Vòng quay trục quạt, % so với 5 000 vòng/phút. */
  n1: number
}

export const targetN1 = (throttle: number) =>
  FACTS.idleN1.value + (100 - FACTS.idleN1.value) * Math.min(1, Math.max(0, throttle / 100))

/** Trục quạt nặng nên đuổi theo tay ga với độ trễ bậc nhất. Nghiệm đúng với mọi dt. */
export const spool = (state: EngineState, throttle: number, dt: number): EngineState => {
  const target = targetN1(throttle)
  return { n1: target + (state.n1 - target) * Math.exp(-dt / FACTS.spoolTime.value) }
}

export const rpm = (state: EngineState) => (state.n1 / 100) * N1_RATED_RPM
export const tipSpeed = (state: EngineState) => (Math.PI * FACTS.fanDiameter.value * rpm(state)) / 60
