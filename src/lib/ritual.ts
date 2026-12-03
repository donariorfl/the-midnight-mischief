/**
 * Hold and release, like a slot machine: holding rolls one lit house around the village, faster the
 * longer it is held; letting go brakes until the light locks on a house.
 */

export const HOLD_SECONDS = 3
/** Shorter than this counts as a tap and cancels. */
export const MIN_HOLD_SECONDS = 0.5
export const LOCK_SECONDS = 5
/** Top speed of the lighthouse: 11 s a turn becomes under 2 s. Faster would strobe. */
export const MAX_LIGHTHOUSE_SPEED = 6
const DRAIN_SECONDS = 0.8
const MAX_STEP = 0.05

export type Ritual = {
  phase: 'idle' | 'rolling' | 'stopping' | 'locked' | 'draining'
  charge: number
  /** Seconds in the current phase. */
  since: number
  /** House currently lit by the roll, or -1. */
  lit: number
  /** Progress toward the next jump, 0..1. */
  tick: number
  /** While braking: current pause between jumps, jumps still to make, and how it was set up. */
  pause: number
  left: number
  growth: number
  duration: number
  peak: number
}

export const idleRitual = (): Ritual => ({ phase: 'idle', charge: 0, since: 0, lit: -1, tick: 0, pause: 0, left: 0, growth: 1, duration: 0, peak: 0 })

/** Jumps per second. */
export function rollRate(charge: number, calm: boolean): number {
  return calm ? 2 + charge : 3.5 + charge * 7
}

export function lighthouseSpeed(charge: number): number {
  return 1 + (MAX_LIGHTHOUSE_SPEED - 1) * Math.min(1, Math.max(0, charge))
}

/** The faster it spins at release, the more jumps it needs to come to rest. */
function brakePlan(charge: number, calm: boolean) {
  const jumps = 3 + Math.round(charge * 16)
  const first = 1 / rollRate(charge, calm)
  // A harder spin also ends on a longer, more agonising last pause.
  const last = 0.5 + charge * 0.2
  const growth = (last / first) ** (1 / (jumps - 1))
  let duration = 0
  for (let i = 0, pause = first; i < jumps; i++, pause *= growth) duration += pause
  return { pause: first, left: jumps, growth, duration, peak: charge }
}

function jump(from: number, houses: number, random: () => number): number {
  if (from < 0) return Math.min(houses - 1, Math.floor(random() * houses))
  return (from + 1 + Math.min(houses - 2, Math.floor(random() * (houses - 1)))) % houses
}

export function stepRitual(
  state: Ritual,
  held: boolean,
  dt: number,
  { houses, random, calm }: { houses: number; random: () => number; calm: boolean },
): Ritual {
  const step = Math.min(dt, MAX_STEP)
  const since = state.since + step

  switch (state.phase) {
    case 'idle':
      return held ? { ...idleRitual(), phase: 'rolling', charge: step / HOLD_SECONDS, lit: jump(-1, houses, random) } : state
    case 'rolling': {
      if (!held) {
        if (state.since < MIN_HOLD_SECONDS) return { ...idleRitual(), phase: 'draining', charge: state.charge }
        return { ...state, phase: 'stopping', since: 0, tick: 0, ...brakePlan(state.charge, calm) }
      }
      const charge = Math.min(1, state.charge + step / HOLD_SECONDS)
      let { lit } = state
      let tick = state.tick + step * rollRate(charge, calm)
      if (tick >= 1) {
        tick -= 1
        lit = jump(lit, houses, random)
      }
      return { ...state, since, charge, lit, tick }
    }
    case 'stopping': {
      const remaining = Math.max(0, 1 - since / state.duration)
      const charge = Math.min(state.charge, 0.1 + (state.peak - 0.1) * remaining ** 1.3)
      const tick = state.tick + step / state.pause
      if (tick < 1) return { ...state, since, charge, tick }
      const lit = jump(state.lit, houses, random)
      const left = state.left - 1
      return left > 0
        ? { ...state, since, charge, lit, tick: 0, left, pause: state.pause * state.growth }
        : { ...idleRitual(), phase: 'locked', charge: 0.1, lit }
    }
    case 'locked':
      return since >= LOCK_SECONDS ? idleRitual() : { ...state, since, charge: Math.max(0, state.charge - step * 0.2) }
    case 'draining': {
      const charge = state.charge - step / DRAIN_SECONDS
      return charge <= 0 ? idleRitual() : { ...state, since, charge }
    }
  }
}

/** The state right after releasing a full spin, for previewing what happens on release. */
export function demoRelease(houses: number, random: () => number, calm: boolean): Ritual {
  const spinning: Ritual = { ...idleRitual(), phase: 'rolling', charge: 1, since: HOLD_SECONDS, lit: jump(-1, houses, random) }
  return stepRitual(spinning, false, 0, { houses, random, calm })
}
