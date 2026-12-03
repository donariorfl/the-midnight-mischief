import { expect, test } from 'vitest'
import { isDetailed, nextDpr, shouldRefreshShadow } from './budget'

test('big rocks near the camera keep the detailed mesh', () => {
  expect(isDetailed(2, 0, 5)).toBe(true)
})
test('small or distant rocks use the light mesh', () => {
  expect(isDetailed(0.4, 0, 5)).toBe(false)
  expect(isDetailed(2, 0, -16)).toBe(false)
})
test('a resting lantern does not redraw its shadows', () => {
  expect(shouldRefreshShadow(0.001, 100)).toBe(false)
})
test('a moving lantern redraws at most every other frame', () => {
  expect(shouldRefreshShadow(0.2, 1)).toBe(false)
  expect(shouldRefreshShadow(0.2, 2)).toBe(true)
})
test('resolution steps down and back up within bounds', () => {
  expect(nextDpr(1.5, 'down', 1.5)).toBe(1.25)
  expect(nextDpr(1, 'down', 1.5)).toBe(1)
  expect(nextDpr(1.25, 'up', 1.5)).toBe(1.5)
  expect(nextDpr(1.5, 'up', 1.5)).toBe(1.5)
})
