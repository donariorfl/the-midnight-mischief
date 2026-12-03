import { expect, test } from 'vitest'
import { nearBlur } from './focus'

test('the front rocks are fully out of focus', () => {
  expect(nearBlur(4)).toBe(1)
  expect(nearBlur(6)).toBe(1)
})
test('the middle, where the globe will stand, stays sharp', () => {
  expect(nearBlur(9.5)).toBe(0)
  expect(nearBlur(12.5)).toBe(0)
  expect(nearBlur(40)).toBe(0)
})
test('focus falls off gradually in between', () => {
  expect(nearBlur(7.75)).toBeCloseTo(0.5)
  expect(nearBlur(7)).toBeGreaterThan(nearBlur(8.5))
})
