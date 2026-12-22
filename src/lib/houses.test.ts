import { expect, test } from 'vitest'
import { diveCamera, houseCentre, HOUSES } from './houses'
import { houseLook, PRESETS } from '../chimney/presets'

test('every house has a centre and a dive camera closer to it than the usual view', () => {
  expect(HOUSES.length).toBeGreaterThanOrEqual(10)
  for (const house of HOUSES) {
    const centre = houseCentre(house)
    const camera = diveCamera(house)
    expect([...centre, ...camera].every(Number.isFinite)).toBe(true)
    expect(Math.hypot(camera[0] - centre[0], camera[1] - centre[1], camera[2] - centre[2])).toBeLessThan(4)
  }
})
test('every house maps to one of the five presets with a placeholder difficulty in range', () => {
  for (let i = -3; i < 30; i++) {
    const { preset, difficulty } = houseLook(i)
    expect(PRESETS).toContain(preset)
    expect(difficulty).toBeGreaterThanOrEqual(0.85)
    expect(difficulty).toBeLessThanOrEqual(1.16)
  }
})
