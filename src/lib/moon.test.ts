import { PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { cameraFov } from './camera'
import { moonPosition } from './moon'
import heightData from '../data/height.json'
import { sampleHeight } from './ground'
import { WOLF_SPOT } from './wolf'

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

test('the wolf has one place in the world, on screen at every wide shape', () => {
  for (const aspect of [1.2, 1.6, 1.9, 2.4]) {
    const camera = new PerspectiveCamera(cameraFov(aspect), aspect, 0.1, 200)
    camera.position.set(...eye)
    camera.lookAt(...target)
    camera.updateMatrixWorld()
    const [x, z] = WOLF_SPOT
    const ndc = new Vector3(x, 3.6, z).project(camera).x
    expect(ndc).toBeGreaterThan(-0.95)
    expect(ndc).toBeLessThan(-0.25)
  }
})
test('the wolf stands on open snow, not on a rock', () => {
  const [x, z] = WOLF_SPOT
  const surface = sampleHeight(heightData, x, z)
  const bare = sampleHeight({ ...heightData, heights: heightData.ground }, x, z)
  expect(surface).toBeCloseTo(bare, 1)
})
