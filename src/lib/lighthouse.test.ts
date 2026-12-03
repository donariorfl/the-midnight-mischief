import { PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import heightData from '../data/height.json'
import { cameraFov } from './camera'
import { sampleHeight } from './ground'
import { beamAngle, beamAxis, beamFlare, LAMP_HEIGHT, LIGHTHOUSE_HEIGHT, LIGHTHOUSE_SPOT, TOWER_SINK, TURN_SECONDS } from './lighthouse'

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

test('front and back beams are mirror images', () => {
  for (const angle of [0, 1, 2.5, 4]) {
    const front = beamAxis(angle, 1)
    const back = beamAxis(angle, -1)
    expect(Math.hypot(...front)).toBeCloseTo(1)
    expect(back[0]).toBeCloseTo(-front[0])
    expect(back[1]).toBeCloseTo(front[1])
    expect(back[2]).toBeCloseTo(-front[2])
  }
})
test('when it points our way the beam really passes over the camera', () => {
  const [x, z] = LIGHTHOUSE_SPOT
  const lamp = new Vector3(x, sampleHeight(heightData, x, z) - TOWER_SINK + LAMP_HEIGHT, z)
  const camera = new Vector3(0, 4.1, 12)
  const toward = Math.atan2(-(camera.z - lamp.z), camera.x - lamp.x)
  const axis = new Vector3(...beamAxis(toward, 1))
  const to = camera.clone().sub(lamp)
  // inside the cone: angle between axis and camera is smaller than the beam's half angle
  expect(axis.angleTo(to)).toBeLessThan(0.05)
})
