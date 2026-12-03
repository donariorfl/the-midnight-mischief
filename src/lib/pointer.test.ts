import { expect, test } from 'vitest'
import { pointerToLight } from './pointer'

test('rests at the centre before any pointer event', () => {
  expect(pointerToLight(null)).toEqual({ x: 0, y: 2.5, z: 0 })
})
test('maps screen corners to the valley floor', () => {
  expect(pointerToLight({ x: 1, y: 1 })).toEqual({ x: 8, y: 2.5, z: -6 })
  expect(pointerToLight({ x: -1, y: -1 })).toEqual({ x: -8, y: 2.5, z: 6 })
})
test('clamps pointers outside the screen', () => {
  expect(pointerToLight({ x: 5, y: 0 }).x).toBe(8)
})
