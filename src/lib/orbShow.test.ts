import { expect, test } from 'vitest'
import { ENTRANCE_SECONDS, entrance, NOT_ENTERED } from './orbShow'

const at = (t: number, calm = false) => entrance(true, t, calm)
const keys = ['reveal', 'light', 'body', 'lights', 'pull', 'dolly'] as const

test('nothing has happened before Enter', () => {
  expect(entrance(false, 9, false)).toEqual(NOT_ENTERED)
})
test('the valley is unlit on the landing and its light returns after Enter, behind the colour', () => {
  expect(at(0).lights).toBe(0)
  expect(at(0.7).lights).toBe(0)
  expect(at(2.5).lights).toBeLessThan(at(2.5).reveal + 0.2)
  expect(at(6).lights).toBe(1)
})
test('the light leads the glass, and the colour is still spreading after both', () => {
  const t = 1.9
  expect(at(t).light).toBeGreaterThan(at(t).body)
  expect(at(3.5).reveal).toBeLessThan(1)
  expect(at(3.5).body).toBeGreaterThan(0.5)
})
test('everything ends settled: shown, spread, and no leftover pull or dolly', () => {
  const end = at(ENTRANCE_SECONDS + 1)
  expect(end.reveal).toBe(1)
  expect(end.light).toBe(1)
  expect(end.body).toBe(1)
  expect(end.lights).toBe(1)
  expect(end.pull).toBeCloseTo(0, 9)
  expect(end.dolly).toBeCloseTo(0, 9)
})
test('no value jumps between frames, and nothing starts or ends with a step', () => {
  let last = at(0)
  for (let t = 1 / 60; t <= 7; t += 1 / 60) {
    const now = at(t)
    for (const key of keys) expect(Math.abs(now[key] - last[key])).toBeLessThan(0.03)
    last = now
  }
})
test('reveal, light and body only ever grow', () => {
  let last = at(0)
  for (let t = 1 / 60; t <= 7; t += 1 / 60) {
    const now = at(t)
    for (const key of ['reveal', 'light', 'body', 'lights'] as const) expect(now[key]).toBeGreaterThanOrEqual(last[key])
    last = now
  }
})
test('reduced motion is a short ease with no snow pull and no camera move', () => {
  expect(at(0.25, true).reveal).toBeCloseTo(0.5)
  expect(at(0.5, true)).toEqual({ reveal: 1, light: 1, body: 1, lights: 1, pull: 0, dolly: 0 })
})
