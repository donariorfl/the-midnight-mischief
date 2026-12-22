import { expect, test } from 'vitest'
import { marchRay, sampleHeight } from './ground'

// 3x3 grid over -2..2: a ramp rising with x, from 0 to 4.
const map = { size: 3, half: 2, heights: [0, 2, 4, 0, 2, 4, 0, 2, 4] }

test('interpolates between grid points', () => {
  expect(sampleHeight(map, -2, 0)).toBe(0)
  expect(sampleHeight(map, 1, 0)).toBeCloseTo(3)
})
test('clamps outside the map', () => {
  expect(sampleHeight(map, 99, -99)).toBe(4)
})
test('finds where a ray meets the ground', () => {
  const hit = marchRay([0, 10, 0], [0, -1, 0], (x, z) => sampleHeight(map, x, z))
  expect(hit![1]).toBeCloseTo(2, 1)
})
test('reports a miss when the ray looks at the sky', () => {
  expect(marchRay([0, 10, 0], [0, 1, 0], () => 0)).toBeNull()
})
