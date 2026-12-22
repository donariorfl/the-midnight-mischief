import { PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { cameraFov } from './camera'
import { beamAxis, beamFlare, LIGHTHOUSE_HEIGHT, LIGHTHOUSE_SPOT } from './lighthouse'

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

test('front and back beams form one straight line through the lamp', () => {
  for (const tilt of [0, -0.1, 0.08])
    for (const angle of [0, 1, 2.5, 4]) {
      const front = beamAxis(angle, 1, tilt)
      const back = beamAxis(angle, -1, tilt)
      expect(Math.hypot(...front)).toBeCloseTo(1)
      for (const i of [0, 1, 2]) expect(back[i]).toBeCloseTo(-front[i])
    }
})
test('level by default', () => {
  expect(beamAxis(1.2, 1)[1]).toBe(0)
})
