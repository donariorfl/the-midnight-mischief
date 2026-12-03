import { expect, test } from 'vitest'
import windowData from '../data/windows.json'
import { BURST_SECONDS, darkHouses, HOLD_SECONDS, idleRitual, lighthouseSpeed, MAX_LIGHTHOUSE_SPEED, shuffledOrder, stepRitual } from './ritual'

const run = (held: boolean, seconds: number, from = idleRitual()) => {
  let state = from
  for (let t = 0; t < seconds - 1e-9; t += 0.02) state = stepRitual(state, held, 0.02)
  return state
}

test('holding charges to full in the hold time and stays full', () => {
  expect(run(true, HOLD_SECONDS / 2).charge).toBeCloseTo(0.5, 1)
  const full = run(true, HOLD_SECONDS + 1)
  expect(full.charge).toBe(1)
  expect(full.phase).toBe('charging')
})
test('letting go early drains back to idle', () => {
  const half = run(true, 1.5)
  const after = run(false, 0.2, half)
  expect(after.phase).toBe('draining')
  expect(after.charge).toBeLessThan(half.charge)
  expect(run(false, 2, half)).toEqual(idleRitual())
})
test('letting go when full bursts, then returns to idle', () => {
  const full = run(true, HOLD_SECONDS + 0.1)
  const burst = stepRitual(full, false, 0.02)
  expect(burst.phase).toBe('burst')
  // pressing during the burst changes nothing
  expect(stepRitual(burst, true, 0.02).phase).toBe('burst')
  expect(run(false, BURST_SECONDS + 0.1, burst)).toEqual(idleRitual())
})
test('a long frame cannot skip the charge', () => {
  expect(stepRitual(idleRitual(), true, 30).charge).toBeLessThan(0.05)
})
test('the lighthouse speeds up with the charge, up to a ceiling', () => {
  expect(lighthouseSpeed(0)).toBe(1)
  expect(lighthouseSpeed(0.5)).toBeGreaterThan(1)
  expect(lighthouseSpeed(1)).toBe(MAX_LIGHTHOUSE_SPEED)
  expect(lighthouseSpeed(7)).toBe(MAX_LIGHTHOUSE_SPEED)
})
test('houses go dark one by one, faster and faster, all of them by full', () => {
  const counts = Array.from({ length: 101 }, (_, i) => darkHouses(i / 100, 12))
  expect(counts[0]).toBe(0)
  expect(counts[100]).toBe(12)
  counts.reduce((previous, n) => {
    expect(n).toBeGreaterThanOrEqual(previous)
    return n
  })
  const when = (n: number) => counts.findIndex((c) => c >= n)
  expect(when(3) - when(2)).toBeGreaterThan(when(11) - when(10))
})
test('the order of houses is a shuffle of all of them', () => {
  let seed = 0.37
  const order = shuffledOrder(12, () => (seed = (seed * 9301 + 0.49297) % 1))
  expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i))
  expect(order).not.toEqual(Array.from({ length: 12 }, (_, i) => i))
})
test('every window knows which house it belongs to', () => {
  const houses = new Set((windowData as number[][]).map((row) => row[8]))
  expect(houses.size).toBeGreaterThanOrEqual(8)
  for (const id of houses) expect(Number.isInteger(id) && id >= 0).toBe(true)
})
