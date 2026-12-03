import { expect, test } from 'vitest'
import { echoPulse } from './echo'
import { GATHER, idleMotion, type Motion, stepMotion } from './motion'
import { HOLD_SECONDS, idleRitual, type Ritual, stepRitual } from './ritual'

const FRAME = 1 / 60
let seed = 0.37
const random = () => (seed = (seed * 9301 + 0.49297) % 1)

/** Hold, release and let everything come back, recording every frame. */
function play(holdSeconds: number) {
  let ritual: Ritual = idleRitual()
  let motion: Motion = idleMotion()
  const frames: (Motion & { phase: string; t: number })[] = []
  let releasedAt = 0
  for (let t = 0; t < holdSeconds + 18; t += FRAME) {
    const held = t < holdSeconds
    ritual = stepRitual(ritual, held, FRAME, { houses: 11, random, calm: false })
    motion = stepMotion(motion, ritual, FRAME)
    if (ritual.phase === 'stopping' && !releasedAt) releasedAt = t
    frames.push({ ...motion, phase: ritual.phase, t })
  }
  return { frames, releasedAt }
}

const limits = { size: 0.06, solid: 0.05, energy: 0.03, dream: 0.05, pull: 0.05 } as const

test('nothing jumps between frames, through hold, release, lock and return', () => {
  for (const hold of [0.2, 0.8, 1.7, HOLD_SECONDS + 1]) {
    const { frames } = play(hold)
    for (const [key, limit] of Object.entries(limits) as [keyof typeof limits, number][]) {
      for (let i = 1; i < frames.length; i++) {
        // Size changes of a fully invisible globe cannot be seen.
        if (key === 'size' && frames[i - 1].solid < 0.02) continue
        const jump = Math.abs(frames[i][key] - frames[i - 1][key])
        expect(jump, `${key} at ${frames[i].t.toFixed(2)}s (${frames[i].phase}), hold ${hold}`).toBeLessThan(limit)
      }
    }
  }
})
test('on release the globe first draws in, then swells while it melts away', () => {
  const { frames, releasedAt } = play(HOLD_SECONDS + 1)
  const at = (seconds: number) => frames.find((f) => f.t >= releasedAt + seconds)!
  expect(at(GATHER * 0.5).solid).toBe(1)
  expect(at(GATHER).size).toBeLessThan(at(0).size - 0.15)
  expect(at(GATHER + 0.35).size).toBeGreaterThan(at(GATHER).size + 0.3)
  expect(at(GATHER + 0.7).solid).toBeLessThan(0.05)
})
test('the echo clock keeps running after the house locks', () => {
  const { frames } = play(0.8)
  const locked = frames.find((f) => f.phase === 'locked')!
  expect(locked.release).toBeGreaterThan(0)
  const later = frames.find((f) => f.t >= locked.t + 0.5)!
  expect(later.release).toBeGreaterThan(locked.release)
})
test('the globe fades back once the village wakes', () => {
  const { frames } = play(HOLD_SECONDS)
  const end = frames.at(-1)!
  expect(end.phase).toBe('idle')
  expect(end.solid).toBeGreaterThan(0.98)
  expect(end.size).toBeCloseTo(1, 1)
  expect(end.release).toBe(-1)
})
test('the thump of each echo swells in rather than snapping', () => {
  for (let t = -0.1; t < 3; t += FRAME) expect(Math.abs(echoPulse(t + FRAME) - echoPulse(t))).toBeLessThan(0.3)
  expect(echoPulse(0.08)).toBeGreaterThan(0.35)
})
