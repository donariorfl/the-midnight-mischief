import { expect, test } from 'vitest'
import { parallaxOffset } from './parallax'

test('is still before any pointer event', () => {
  expect(parallaxOffset(null, false)).toEqual({ x: 0, y: 0 })
})
test('tilts softly toward the pointer and clamps', () => {
  expect(parallaxOffset({ x: 1, y: 1 }, false)).toEqual({ x: 0.55, y: 0.25 })
  expect(parallaxOffset({ x: -4, y: 0 }, false).x).toBe(-0.55)
})
test('stays still for people who ask for reduced motion', () => {
  expect(parallaxOffset({ x: 1, y: 1 }, true)).toEqual({ x: 0, y: 0 })
})
