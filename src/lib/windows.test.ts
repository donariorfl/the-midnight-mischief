import { expect, test } from 'vitest'
import { windowLevel } from './windows'

const seeds = Array.from({ length: 200 }, (_, i) => i + 1)

// Outside the slot machine every window stays on.
test('every window is lit at every moment', () => {
  for (const seed of seeds)
    for (let t = 0; t < 60; t += 0.7) {
      expect(windowLevel(t, seed)).toBeGreaterThan(0.65)
      expect(windowLevel(t, seed)).toBeLessThanOrEqual(1)
    }
})
test('lamps differ from each other', () => {
  const levels = seeds.map((seed) => windowLevel(3, seed))
  expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.15)
})
test('candle shiver never snaps between frames', () => {
  for (const seed of seeds.slice(0, 40))
    for (let t = 0; t < 20; t += 0.016) {
      expect(Math.abs(windowLevel(t + 0.016, seed) - windowLevel(t, seed))).toBeLessThan(0.03)
    }
})
