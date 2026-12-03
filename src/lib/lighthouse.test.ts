import { PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { cameraFov } from './camera'
import { beamAngle, beamFlare, LIGHTHOUSE_HEIGHT, LIGHTHOUSE_SPOT, TURN_SECONDS } from './lighthouse'

test('the beam turns once per period without jumping', () => {
  expect(beamAngle(TURN_SECONDS) - beamAngle(0)).toBeCloseTo(Math.PI * 2)
  expect(beamAngle(1 / 60) - beamAngle(0)).toBeLessThan(0.03)
})
test('flares only when the beam points at the viewer', () => {
  expect(beamFlare([0, 0, 1], [0, 0, 20])).toBeCloseTo(1)
  expect(beamFlare([1, 0, 0], [0, 0, 20])).toBe(0)
  expect(beamFlare([0, 0, -1], [0, 0, 20])).toBe(0)
})
test('the whole tower is on screen on landscape and squarish windows', () => {
  for (const aspect of [1.25, 1.6, 1.9, 2.4]) {
    const camera = new PerspectiveCamera(cameraFov(aspect), aspect, 0.1, 200)
    camera.position.set(0, 4.1, 12)
    camera.lookAt(0, 3, 0)
    camera.updateMatrixWorld()
    const [x, z] = LIGHTHOUSE_SPOT
    const top = new Vector3(x, 4 + LIGHTHOUSE_HEIGHT, z).project(camera)
    expect(Math.abs(top.x)).toBeLessThan(0.93)
    expect(top.y).toBeLessThan(0.97)
  }
})
