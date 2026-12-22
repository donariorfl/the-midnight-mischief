import { expect, test } from 'vitest'
import { rampIsMonotone, sceneTimeAt, type TimelineSpec } from './timeline'

const spec = (lastNote: number): TimelineSpec => ({
  wait: 9.52,
  revealAt: 13.1,
  lastNote,
  lastNoteScene: 14.56,
  ramp: 6,
})

test('before the haul scene time is game time; through the body the scene waits; it ends in real time', () => {
  const s = spec(9.52 + 31 * 0.56)
  expect(sceneTimeAt(0, s)).toBe(0)
  expect(sceneTimeAt(8.4, s)).toBe(8.4)
  expect(sceneTimeAt(9.52, s)).toBe(9.52)
  // Through most of the haul it holds at the scene's own waiting time.
  expect(sceneTimeAt(12, s)).toBeCloseTo(9.52, 9)
  // The last pull happens where the scene's own design puts its last pull.
  expect(sceneTimeAt(s.lastNote, s)).toBeCloseTo(14.56, 9)
  // After that it carries on at the same pace.
  expect(sceneTimeAt(s.lastNote + 2, s)).toBeCloseTo(16.56, 9)
})

test('scene time never goes backwards and never jumps, at any frame rate', () => {
  for (const notes of [20, 28, 40]) {
    const s = spec(9.52 + notes * 0.56)
    let last = sceneTimeAt(0, s)
    for (let g = 0.0083; g < s.lastNote + 5; g += 1 / 120) {
      const now = sceneTimeAt(g, s)
      expect(now).toBeGreaterThanOrEqual(last - 1e-9)
      // Never faster than real time, so nothing in the scene is rushed.
      expect(now - last).toBeLessThanOrEqual(1 / 120 + 1e-9)
      last = now
    }
  }
})

test('its speed is continuous too: it eases up to real time instead of snapping to it', () => {
  const s = spec(9.52 + 32 * 0.56)
  const speed = (g: number) => (sceneTimeAt(g + 0.005, s) - sceneTimeAt(g - 0.005, s)) / 0.01
  const gL = s.lastNote - (14.56 - 13.1)
  let worst = 0
  let prev = speed(9.6)
  for (let g = 9.6; g < gL + 1; g += 0.01) {
    const v = speed(g)
    worst = Math.max(worst, Math.abs(v - prev))
    prev = v
  }
  expect(worst).toBeLessThan(0.02)
  expect(speed(gL + 0.5)).toBeCloseTo(1, 3)
  expect(speed(gL - s.ramp - 0.5)).toBeCloseTo(0, 6)
})

test('the scene reaches its reveal motion only near the end of the haul', () => {
  const s = spec(9.52 + 31 * 0.56)
  // Everything before the last couple of seconds is below the scene's reveal start.
  const gL = s.lastNote - (14.56 - 13.1)
  expect(sceneTimeAt(gL - 0.01, s)).toBeLessThan(13.1)
  expect(sceneTimeAt(gL, s)).toBeCloseTo(13.1, 6)
  expect(rampIsMonotone(s)).toBe(true)
  expect(rampIsMonotone({ ...s, ramp: 30 })).toBe(false)
})
