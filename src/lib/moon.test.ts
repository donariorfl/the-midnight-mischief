import { PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { cameraFov } from './camera'
import { moonPosition } from './moon'
import { ridgeSpot } from './wolf'

const eye: [number, number, number] = [0, 4.1, 12]
const target: [number, number, number] = [0, 3, 0]

function onScreen(aspect: number) {
  const camera = new PerspectiveCamera(cameraFov(aspect), aspect, 0.1, 200)
  camera.position.set(...eye)
  camera.lookAt(...target)
  camera.updateMatrixWorld()
  return new Vector3(...moonPosition(aspect, eye, target, 60)).project(camera)
}

test('the moon centre sits on the top edge, so half of it is out of frame', () => {
  for (const aspect of [0.46, 1, 1.9, 2.4]) expect(onScreen(aspect).y).toBeCloseTo(1, 2)
})
test('the moon hangs upper left, inside the frame sideways', () => {
  for (const aspect of [0.46, 1, 1.9, 2.4]) {
    expect(onScreen(aspect).x).toBeLessThan(-0.3)
    expect(onScreen(aspect).x).toBeGreaterThan(-0.8)
  }
})

test('the wolf stays inside the frame, left of the moon side village', () => {
  for (const aspect of [1.2, 1.6, 1.9, 2.4]) {
    const camera = new PerspectiveCamera(cameraFov(aspect), aspect, 0.1, 200)
    camera.position.set(...eye)
    camera.lookAt(...target)
    camera.updateMatrixWorld()
    const spot = ridgeSpot(aspect, eye, () => 3)
    const x = new Vector3(...spot.position).project(camera).x
    expect(x).toBeGreaterThan(-0.95)
    expect(x).toBeLessThan(-0.7)
  }
})
test('the wolf stands on the highest ridge in its direction', () => {
  const ridge = (_x: number, z: number) => (Math.abs(z + 4) < 1 ? 7 : 2)
  expect(ridgeSpot(1.9, eye, ridge).position[1]).toBe(7)
})
