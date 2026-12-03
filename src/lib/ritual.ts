/** Holding the globe: charge up, let go early and it settles, let go when full and it bursts. */

export const HOLD_SECONDS = 3
export const DRAIN_SECONDS = 0.8
export const BURST_SECONDS = 3.5
/** Top speed of the lighthouse: 11 s a turn becomes 2.2 s. Faster would strobe. */
export const MAX_LIGHTHOUSE_SPEED = 5
const MAX_STEP = 0.05

export type Ritual = { phase: 'idle' | 'charging' | 'draining' | 'burst'; charge: number; since: number }

export const idleRitual = (): Ritual => ({ phase: 'idle', charge: 0, since: 0 })

export function stepRitual(state: Ritual, held: boolean, dt: number): Ritual {
  const step = Math.min(dt, MAX_STEP)
  if (state.phase === 'burst') {
    const since = state.since + step
    return since >= BURST_SECONDS ? idleRitual() : { phase: 'burst', charge: 1, since }
  }
  if (held) return { phase: 'charging', charge: Math.min(1, state.charge + step / HOLD_SECONDS), since: 0 }
  if (state.charge >= 1) return { phase: 'burst', charge: 1, since: 0 }
  const charge = state.charge - step / DRAIN_SECONDS
  return charge <= 0 ? idleRitual() : { phase: 'draining', charge, since: 0 }
}

export function lighthouseSpeed(charge: number): number {
  const c = Math.min(1, Math.max(0, charge))
  return 1 + (MAX_LIGHTHOUSE_SPEED - 1) * c * c
}

/** How many houses are dark at this charge. The gaps shrink as it fills. */
export function darkHouses(charge: number, total: number): number {
  let dark = 0
  for (let k = 0; k < total; k++) {
    const at = 0.1 + 0.85 * (total === 1 ? 0 : k / (total - 1)) ** 0.55
    if (charge >= at) dark++
  }
  return dark
}

export function shuffledOrder(total: number, random: () => number): number[] {
  const order = Array.from({ length: total }, (_, i) => i)
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}
