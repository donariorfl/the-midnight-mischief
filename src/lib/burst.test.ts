import { expect, test } from 'vitest'
import { burstPush } from './burst'
import { GATHER } from './motion'

const FRAME = 1 / 60

test('the lens pulls in while the globe gathers, then kicks out, then rests', () => {
  expect(burstPush(-10)).toBe(0)
  expect(burstPush(-GATHER * 0.35)).toBeLessThan(-0.2)
  expect(burstPush(0.1)).toBeGreaterThan(0.6)
  expect(Math.abs(burstPush(2.5))).toBeLessThan(0.02)
})
test('the push never snaps between frames', () => {
  for (let t = -GATHER - 0.1; t < 3; t += FRAME) expect(Math.abs(burstPush(t + FRAME) - burstPush(t))).toBeLessThan(0.32)
})
