import { expect, test } from 'vitest'
import { fraction, filesFraction, initialReadiness, isReady, percent, SHADER_FRAMES, update } from './readiness'

const file = (received: number, total: number | null, done = false) => ({ url: 'x', received, total, done })

test('file progress is weighted by bytes, not by count', () => {
  expect(filesFraction([file(500, 1000), file(0, 1000)])).toBeCloseTo(0.25)
  expect(filesFraction([file(10, 10, true), file(0, 990)])).toBeCloseTo(0.01)
})
test('a file of unknown size counts as an average file until it finishes', () => {
  expect(filesFraction([file(100, 100, true), file(0, null)])).toBeCloseTo(0.5)
  expect(filesFraction([file(100, 100, true), file(5, null, true)])).toBe(1)
})
test('received bytes never count past the announced size', () => {
  expect(filesFraction([file(5000, 1000)])).toBe(1)
})
test('nothing is ready, or part way done, before anything happened', () => {
  const r = initialReadiness()
  expect(isReady(r)).toBe(false)
  expect(percent(r)).toBe(0)
})
test('downloads alone never reach 100%', () => {
  const r = update(initialReadiness(), { files: [file(10, 10, true)], assetsDone: true })
  expect(fraction(r)).toBeCloseTo(0.6)
  expect(percent(r)).toBe(60)
  expect(isReady(r)).toBe(false)
})
test('ready needs downloads, the scene, the compile and the warm-up frames', () => {
  let r = update(initialReadiness(), { assetsDone: true, sceneMounted: true })
  expect(isReady(r)).toBe(false)
  r = update(r, { compiled: true })
  expect(isReady(r)).toBe(false)
  r = update(r, { frames: SHADER_FRAMES - 1 })
  expect(isReady(r)).toBe(false)
  expect(percent(r)).toBeLessThan(100)
  r = update(r, { frames: SHADER_FRAMES })
  expect(isReady(r)).toBe(true)
  expect(percent(r)).toBe(100)
})
test('the bar never goes backwards when totals become known', () => {
  let r = update(initialReadiness(), { files: [file(90, 100), file(0, null)] })
  const before = r.shown
  r = update(r, { files: [file(90, 100), file(0, 10000)] })
  expect(r.shown).toBeGreaterThanOrEqual(before)
})
test('a failure is never ready', () => {
  const r = update(initialReadiness(), {
    assetsDone: true,
    sceneMounted: true,
    compiled: true,
    frames: SHADER_FRAMES,
    failure: 'x',
  })
  expect(isReady(r)).toBe(false)
})

test('with the rooftop in play, ready also waits for the rooftop scene', () => {
  let r = update(initialReadiness(), {
    rooftop: 'pending',
    assetsDone: true,
    sceneMounted: true,
    compiled: true,
    frames: SHADER_FRAMES,
  })
  expect(isReady(r)).toBe(false)
  expect(percent(r)).toBeLessThan(100)
  r = update(r, { rooftop: 'ready' })
  expect(isReady(r)).toBe(true)
  expect(percent(r)).toBe(100)
})
test('the rooftop adds its own share of the bar and a failure still blocks ready', () => {
  const pending = update(initialReadiness(), { rooftop: 'pending', files: [file(5, 10, false)] })
  expect(fraction(pending)).toBeCloseTo(0.5 * 0.5)
  const failed = update(pending, {
    assetsDone: true,
    sceneMounted: true,
    compiled: true,
    frames: SHADER_FRAMES,
    rooftop: 'ready',
    failure: 'x',
  })
  expect(isReady(failed)).toBe(false)
})
