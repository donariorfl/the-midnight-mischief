import { expect, test } from 'vitest'
import { advanceTime, createSnow, stepSnow } from './snow'

const bounds = { halfWidth: 20, top: 14, floor: 0 }
const speed = new Float32Array([1])

test('creates one position triple and one speed per flake', () => {
  const snow = createSnow(100, bounds, () => 0.5)
  expect(snow.positions.length).toBe(300)
  expect(snow.speeds.length).toBe(100)
})
test('flakes fall by speed times dt', () => {
  const p = new Float32Array([0, 10, 0])
  stepSnow(p, speed, 0.02, bounds)
  expect(p[1]).toBeCloseTo(9.98)
})
test('flakes below the floor return to the top', () => {
  const p = new Float32Array([0, 0.01, 0])
  stepSnow(p, speed, 0.05, bounds)
  expect(p[1]).toBeCloseTo(14, 0)
})
test('a long pause does not make flakes jump', () => {
  const p = new Float32Array([0, 10, 0])
  stepSnow(p, speed, 30, bounds)
  expect(p[1]).toBeCloseTo(9.95)
})
test('the sway clock advances normally', () => {
  expect(advanceTime(2, 0.016)).toBeCloseTo(2.016)
})
test('a long pause does not make flakes sway sideways in one jump', () => {
  expect(advanceTime(2, 40)).toBeCloseTo(2.05)
})
