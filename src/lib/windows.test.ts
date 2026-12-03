import { expect, test } from 'vitest'
import { windowLevel } from './windows'

const seeds = Array.from({ length: 200 }, (_, i) => i + 1)

test('stays between off and fully lit', () => {
  for (const seed of seeds)
    for (let t = 0; t < 60; t += 1.3) {
      const level = windowLevel(t, seed)
      expect(level).toBeGreaterThanOrEqual(0)
      expect(level).toBeLessThanOrEqual(1)
    }
})
test('some windows are lit and some are dark at any moment', () => {
  for (const t of [0, 17, 90, 400]) {
    const lit = seeds.filter((seed) => windowLevel(t, seed) > 0.5).length / seeds.length
    expect(lit).toBeGreaterThan(0.3)
    expect(lit).toBeLessThan(0.75)
  }
})
test('lamps switch on and off over time', () => {
  const switched = seeds.filter((seed) => {
    const states = new Set<boolean>()
    for (let t = 0; t < 60; t += 0.5) states.add(windowLevel(t, seed) > 0.5)
    return states.size === 2
  })
  expect(switched.length).toBeGreaterThan(40)
})
test('never snaps between frames', () => {
  for (const seed of seeds.slice(0, 40))
    for (let t = 0; t < 40; t += 0.016) {
      expect(Math.abs(windowLevel(t + 0.016, seed) - windowLevel(t, seed))).toBeLessThan(0.15)
    }
})
