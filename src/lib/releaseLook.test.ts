import { expect, test } from 'vitest'
import { flashAmount, LOOKS, readLook } from './releaseLook'

test('two looks to compare', () => {
  expect(LOOKS).toEqual(['Warp', 'Flash'])
  expect(readLook('1')).toBe(1)
  for (const junk of [null, '', '2', '-1', 'x']) expect(readLook(junk)).toBe(0)
})
test('the flash rises fast, blinds briefly and lets the eyes recover', () => {
  expect(flashAmount(-0.2, 0)).toBe(0)
  expect(flashAmount(0.16, 0)).toBeGreaterThan(0.9)
  expect(flashAmount(1, 0)).toBeLessThan(0.45)
  expect(flashAmount(2.6, 0)).toBeLessThan(0.06)
})
test('the edges of sight clear before the middle', () => {
  expect(flashAmount(0.8, 0.9)).toBeLessThan(flashAmount(0.8, 0) * 0.6)
})
test('the flash never snaps between frames', () => {
  for (let t = -0.3; t < 3; t += 1 / 60) expect(Math.abs(flashAmount(t + 1 / 60, 0) - flashAmount(t, 0))).toBeLessThan(0.17)
})
