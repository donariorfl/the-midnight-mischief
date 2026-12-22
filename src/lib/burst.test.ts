import { expect, test } from 'vitest'
import { burstPush, DAZE_ENDS, dazeAmount, flashAmount } from './burst'
import { GATHER, idleMotion, stepMotion } from './motion'
import { idleRitual, type Ritual } from './ritual'

const FRAME = 1 / 60

test('the lens pulls in while the globe gathers, then kicks out, then rests', () => {
  expect(burstPush(-10)).toBe(0)
  expect(burstPush(-GATHER * 0.35)).toBeLessThan(-0.2)
  expect(burstPush(0.1)).toBeGreaterThan(0.6)
  expect(Math.abs(burstPush(2.5))).toBeLessThan(0.02)
})
test('the flash rises fast, blinds briefly and lets the eyes recover', () => {
  expect(flashAmount(-0.2, 0)).toBe(0)
  expect(flashAmount(0.16, 0)).toBeGreaterThan(0.9)
  expect(flashAmount(1, 0)).toBeLessThan(0.45)
  expect(flashAmount(2.6, 0)).toBeLessThan(0.06)
  expect(flashAmount(0.8, 0.9)).toBeLessThan(flashAmount(0.8, 0) * 0.6)
})
test('the daze takes over as the flash fades and wears off slowly', () => {
  expect(dazeAmount(0.1)).toBe(0)
  expect(dazeAmount(0.9)).toBeGreaterThan(0.9)
  expect(dazeAmount(2.2)).toBeGreaterThan(0.35)
  expect(dazeAmount(DAZE_ENDS)).toBe(0)
})
test('push, flash and daze never snap between frames', () => {
  for (let t = -GATHER - 0.1; t < DAZE_ENDS + 0.5; t += FRAME) {
    expect(Math.abs(burstPush(t + FRAME) - burstPush(t))).toBeLessThan(0.32)
    expect(Math.abs(flashAmount(t + FRAME, 0) - flashAmount(t, 0))).toBeLessThan(0.17)
    expect(Math.abs(dazeAmount(t + FRAME) - dazeAmount(t))).toBeLessThan(0.06)
  }
})
test('the release clock runs long enough for the daze to finish', () => {
  const stopping: Ritual = { ...idleRitual(), phase: 'stopping', charge: 1 }
  let motion = stepMotion(idleMotion(), stopping, FRAME)
  let longest = 0
  for (let i = 0; i < 600; i++) {
    motion = stepMotion(motion, stopping, FRAME)
    longest = Math.max(longest, motion.release)
  }
  expect(longest - GATHER).toBeGreaterThanOrEqual(DAZE_ENDS)
})
