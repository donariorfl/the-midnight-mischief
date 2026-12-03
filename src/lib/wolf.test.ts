import { expect, test } from 'vitest'
import { howlTime, LOOP } from './wolf'

const CLIP = 6.04
const times = Array.from({ length: 1080 }, (_, i) => (i / 1080) * LOOP)

test('stands still most of the time', () => {
  expect(howlTime(0, CLIP)).toBe(0)
  expect(times.filter((t) => howlTime(t, CLIP) === 0).length / times.length).toBeGreaterThan(0.5)
})
test('plays the whole howl once per loop, forwards', () => {
  const playing = times.map((t) => howlTime(t, CLIP)).filter((v) => v > 0)
  expect(Math.max(...playing)).toBeGreaterThan(CLIP - 0.1)
  expect(Math.max(...playing)).toBeLessThanOrEqual(CLIP)
  playing.reduce((previous, v) => {
    expect(v).toBeGreaterThan(previous)
    return v
  }, 0)
})
test('repeats every loop', () => {
  for (const t of [3, 11, 15.5]) expect(howlTime(t + LOOP * 3, CLIP)).toBeCloseTo(howlTime(t, CLIP))
})
