import { expect, test } from 'vitest'
import { cameraFov } from './camera'
import { moonX, skylineSlope } from './skyline'

// A wall 10 high at z <= -20, flat ground elsewhere.
const wall = (_x: number, z: number) => (z <= -20 ? 10 : 0)

test('finds the slope to the highest ridge along a direction', () => {
  expect(skylineSlope([0, 4, 0], 0, -1, wall, 40)).toBeCloseTo(6 / 20, 1)
})
test('looks down when everything ahead is lower than the eye', () => {
  expect(skylineSlope([0, 4, 0], 0, -1, () => 0, 40)).toBeCloseTo(-4 / 40, 2)
})
test('follows the direction it is given', () => {
  expect(skylineSlope([0, 4, 0], 0, 1, wall, 40)).toBeLessThan(0)
})

const azimuth = (x: number) => (Math.atan(-x / 60) * 180) / Math.PI
const halfWidth = (aspect: number) => Math.tan((cameraFov(aspect) * Math.PI) / 360) * aspect

test('the moon stays left of the village on every screen shape', () => {
  for (const aspect of [0.46, 0.75, 1, 1.6, 1.9, 2.4]) expect(azimuth(moonX(aspect, 60))).toBeGreaterThanOrEqual(15.9)
})
test('the moon centre stays on screen on every screen shape', () => {
  for (const aspect of [0.46, 0.75, 1, 1.6, 1.9, 2.4]) expect(-moonX(aspect, 60) / 60).toBeLessThan(halfWidth(aspect))
})
