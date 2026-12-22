import { expect, test } from 'vitest'
import { hasWebGL } from './webgl'

const canvas = (context: unknown) => () => ({ getContext: () => context }) as unknown as HTMLCanvasElement

test('detects a working context', () => {
  expect(hasWebGL(canvas({}))).toBe(true)
})
test('reports a missing context', () => {
  expect(hasWebGL(canvas(null))).toBe(false)
})
test('treats a throwing browser as unsupported', () => {
  expect(
    hasWebGL(() => {
      throw new Error('blocked')
    }),
  ).toBe(false)
})
