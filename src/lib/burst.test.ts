import { expect, test } from 'vitest'
import { burstClock, HIT_STOP } from './burst'

test('the moment of impact is nearly frozen, then time runs on', () => {
  expect(burstClock(0)).toBe(0)
  expect(burstClock(HIT_STOP)).toBeLessThan(HIT_STOP * 0.3)
  expect(burstClock(HIT_STOP + 1) - burstClock(HIT_STOP)).toBeCloseTo(1)
})
test('burst time only moves forward', () => {
  let previous = 0
  for (let t = 0; t < 2; t += 0.01) {
    expect(burstClock(t)).toBeGreaterThanOrEqual(previous)
    previous = burstClock(t)
  }
})
