import { expect, test } from 'vitest'
import { cameraFov } from './camera'

test('wide screens use the base fov', () => {
  expect(cameraFov(1.6)).toBe(40)
})
test('square screens widen to keep horizontal coverage', () => {
  expect(cameraFov(1.0)).toBeCloseTo(47.2, 0)
})
test('tall phones are capped', () => {
  expect(cameraFov(0.46)).toBe(70)
})
