/**
 * Everything about the globe that you can see move, as values that never jump. The ritual changes
 * phase in an instant; this turns those changes into one continuous gesture.
 */
import type { Ritual } from './ritual'

/** After letting go: the globe draws in for this long, then swells and melts into its echoes. */
export const GATHER = 0.42
export const MELT = 0.6
/** The release clock is retired after this, once the daze has worn off. */
const RELEASE_ENDS = GATHER + 4.6

export type Motion = {
  /** Seconds since release, or -1. Runs on regardless of what the ritual does next. */
  release: number
  size: number
  /** 1 = the globe is there, 0 = it is gone. */
  solid: number
  energy: number
  dream: number
  /** How strongly snow is drawn to the globe; slightly negative is a gentle push away. */
  pull: number
  /** Size and dream at the moment of release, where the gesture starts from. */
  fromSize: number
  fromDream: number
  fromEnergy: number
  wasStopping: boolean
}

export const idleMotion = (): Motion => ({
  release: -1,
  size: 1,
  solid: 1,
  energy: 0,
  dream: 0,
  pull: 0,
  fromSize: 1,
  fromDream: 0,
  fromEnergy: 0,
  wasStopping: false,
})

const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt)
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

export function stepMotion(motion: Motion, ritual: Ritual, dt: number): Motion {
  const step = Math.min(dt, 0.05)
  const stopping = ritual.phase === 'stopping'
  const next = { ...motion, wasStopping: stopping }

  if (stopping && !motion.wasStopping) {
    next.release = 0
    next.fromSize = motion.size
    next.fromDream = motion.dream
    next.fromEnergy = motion.energy
  } else if (ritual.phase === 'rolling') next.release = -1
  else if (motion.release >= 0) next.release = motion.release + step > RELEASE_ENDS ? -1 : motion.release + step

  const rolling = ritual.phase === 'rolling'
  const charging = rolling || ritual.phase === 'draining'
  const gathering = next.release >= 0 && next.release < GATHER
  const melting = next.release >= GATHER && next.release < GATHER + MELT

  // The gather pushes a little past where the hold got to, in proportion to it.
  const surge = Math.min(1, next.fromEnergy * 1.5)
  // After the release it lingers and settles slowly rather than switching off.
  next.energy = damp(
    motion.energy,
    charging ? ritual.charge : gathering ? surge : 0,
    charging ? 5 : gathering ? 3 : 1.7,
    step,
  )
  next.dream = damp(
    motion.dream,
    rolling ? 0.35 + ritual.charge * 0.65 : gathering ? next.fromDream : 0,
    gathering ? 6 : rolling ? 4 : 2.2,
    step,
  )
  next.pull = damp(
    motion.pull,
    charging ? ritual.charge : gathering ? surge : melting ? -0.35 : 0,
    melting ? 2.1 : 4,
    step,
  )

  if (gathering) {
    // Anticipation: squeezed down, accelerating into the release.
    next.size = next.fromSize + (0.8 - next.fromSize) * (next.release / GATHER) ** 2
    next.solid = 1
  } else if (next.release >= GATHER && (melting || ritual.phase === 'stopping' || ritual.phase === 'locked')) {
    const t = (next.release - GATHER) / MELT
    next.size = 0.8 + 0.95 * (1 - (1 - Math.min(1, t)) ** 2)
    next.solid = 1 - smooth(t)
  } else if (ritual.phase === 'stopping' || ritual.phase === 'locked') {
    next.solid = 0
  } else {
    // Present: breathing with the charge, or fading back in after the village wakes.
    next.solid = damp(motion.solid, 1, 2.6, step)
    // While invisible the size is free to settle to its resting value at once.
    const target = 1 + (rolling ? ritual.charge * 0.09 : 0)
    next.size = motion.solid < 0.02 ? 1 : damp(motion.size, target, 5, step)
  }
  return next
}
