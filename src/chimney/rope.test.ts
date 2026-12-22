import { expect, test } from 'vitest'
import { createRopeGeometry, ROPE_PITCH, ROPE_RADIUS, ropePoint, sootAt, updateRope } from './rope'

test('the rope runs from the hands to the hook and sags in the middle', () => {
  const top: [number, number, number] = [0, 9.65, 0.15]
  const eye: [number, number, number] = [0.3, 2, 0.1]
  expect(ropePoint(top, eye, 0.4, [0, 0], 0)).toEqual(top)
  expect(ropePoint(top, eye, 0.4, [0, 0], 1)).toEqual(eye)
  expect(ropePoint(top, eye, 0.4, [0, 0], 0.5)[1]).toBeLessThan((top[1] + eye[1]) / 2)
})
test('the tube has the right thickness and finite, well-formed vertices', () => {
  const geometry = createRopeGeometry()
  const length = updateRope(geometry, [0, 9.6, 0], [0.2, 1, 0.1], 0.1, [0, 0])
  expect(length).toBeGreaterThan(8.5)
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++)
    expect(Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i))).toBe(true)
  // A ring's vertices sit one radius from the ring's centre line.
  const ring = Array.from({ length: 10 }, (_, j) => [
    position.getX(5 * 11 + j),
    position.getY(5 * 11 + j),
    position.getZ(5 * 11 + j),
  ])
  const centre = ring.reduce((a, p) => [a[0] + p[0] / 10, a[1] + p[1] / 10, a[2] + p[2] / 10], [0, 0, 0])
  for (const p of ring)
    expect(Math.hypot(p[0] - centre[0], p[1] - centre[1], p[2] - centre[2])).toBeCloseTo(ROPE_RADIUS, 1)
})
test('v counts twists: metres along the rope over the 12 cm pitch', () => {
  const geometry = createRopeGeometry()
  const length = updateRope(geometry, [0, 9, 0], [0, 1, 0], 0, [0, 0])
  const uv = geometry.getAttribute('uv')
  expect(uv.getY(uv.count - 1)).toBeCloseTo(length / ROPE_PITCH, 3)
  expect(uv.getX(0)).toBe(0)
})
test('high rope is darker than low rope, like the walls', () => {
  expect(sootAt(9)).toBeLessThan(sootAt(1))
  expect(sootAt(0)).toBe(1)
})
test('rebuilding every frame stays stable for a straight vertical rope', () => {
  const geometry = createRopeGeometry()
  for (let i = 0; i < 5; i++) updateRope(geometry, [0, 9, 0], [0, 3, 0], 0, [0, 0])
  expect(Number.isFinite(geometry.boundingSphere!.radius)).toBe(true)
})
