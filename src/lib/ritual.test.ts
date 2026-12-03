import { expect, test } from 'vitest'
import windowData from '../data/windows.json'
import { HOLD_SECONDS, idleRitual, lighthouseSpeed, LOCK_SECONDS, MAX_LIGHTHOUSE_SPEED, MIN_HOLD_SECONDS, type Ritual, rollRate, stepRitual } from './ritual'

let seed = 0.21
const random = () => (seed = (seed * 9301 + 0.49297) % 1)

/** Runs the ritual and returns the final state plus every time the lit house changed. */
function run(held: boolean, seconds: number, from: Ritual = idleRitual(), calm = false) {
  let state = from
  const jumps: number[] = []
  for (let t = 0; t < seconds - 1e-9; t += 0.02) {
    const next = stepRitual(state, held, 0.02, { houses: 11, random, calm })
    if (next.lit !== state.lit && next.lit >= 0) jumps.push(t)
    state = next
  }
  return { state, jumps }
}

test('holding rolls the light from house to house, faster and faster', () => {
  const { state, jumps } = run(true, HOLD_SECONDS + 2)
  expect(state.phase).toBe('rolling')
  expect(state.charge).toBe(1)
  const early = jumps.filter((t) => t < 1).length
  const late = jumps.filter((t) => t >= HOLD_SECONDS + 1).length
  expect(late).toBeGreaterThan(early * 1.8)
})
test('a rolling light never stays put on a step', () => {
  let state = run(true, 0.1).state
  for (let i = 0; i < 400; i++) {
    const next = stepRitual(state, true, 0.05, { houses: 11, random, calm: false })
    if (next.tick < state.tick) expect(next.lit).not.toBe(state.lit)
    state = next
  }
})
test('letting go slows the light down until it locks on one house', () => {
  const rolling = run(true, 2.5).state
  const { state, jumps } = run(false, 4, rolling)
  expect(state.phase).toBe('locked')
  expect(state.lit).toBeGreaterThanOrEqual(0)
  expect(jumps.length).toBeGreaterThanOrEqual(5)
  const gaps = jumps.slice(1).map((t, i) => t - jumps[i])
  expect(gaps.at(-1)!).toBeGreaterThan(gaps[0] * 2)
  expect(state.charge).toBeLessThan(0.2)
})
test('the locked house stays, ignores more holding, then the village wakes again', () => {
  const locked = run(false, 4, run(true, 2).state).state
  const still = run(true, 1, locked).state
  expect(still.phase).toBe('locked')
  expect(still.lit).toBe(locked.lit)
  expect(run(false, LOCK_SECONDS + 0.5, locked).state).toEqual(idleRitual())
})
test('a quick tap cancels instead of spinning', () => {
  const tapped = run(true, MIN_HOLD_SECONDS / 2).state
  const after = run(false, 0.05, tapped).state
  expect(after.phase).toBe('draining')
  expect(run(false, 2, tapped).state).toEqual(idleRitual())
})
test('a long frame cannot skip ahead', () => {
  expect(stepRitual(idleRitual(), true, 30, { houses: 11, random, calm: false }).charge).toBeLessThan(0.05)
})
test('rolling stays slow for people who ask for reduced motion', () => {
  expect(rollRate(1, true)).toBeLessThanOrEqual(3)
  expect(rollRate(1, false)).toBeGreaterThan(rollRate(0, false) * 2)
  expect(rollRate(1, false)).toBeLessThanOrEqual(11)
})
test('the lighthouse speeds up evenly with the charge, up to a ceiling', () => {
  expect(lighthouseSpeed(0)).toBe(1)
  expect(lighthouseSpeed(0.5)).toBeCloseTo((1 + MAX_LIGHTHOUSE_SPEED) / 2)
  expect(lighthouseSpeed(7)).toBe(MAX_LIGHTHOUSE_SPEED)
})
test('every window knows which house it belongs to', () => {
  const houses = new Set((windowData as number[][]).map((row) => row[8]))
  expect(houses.size).toBeGreaterThanOrEqual(8)
  for (const id of houses) expect(Number.isInteger(id) && id >= 0).toBe(true)
})
