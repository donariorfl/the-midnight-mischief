import { expect, test } from 'vitest'
import { MAX_DISPLAY_RATE, nextDisplayed } from './readiness'

test('the shown number never passes the real progress', () => {
  let shown = 0
  for (let i = 0; i < 600; i++) {
    shown = nextDisplayed(shown, 37, 1 / 60)
    expect(shown).toBeLessThanOrEqual(37)
  }
  expect(shown).toBe(37)
})
test('it starts from zero and climbs no faster than the cap, even when the work is already done', () => {
  let shown = 0
  shown = nextDisplayed(shown, 100, 1 / 60)
  expect(shown).toBeGreaterThan(0)
  expect(shown).toBeLessThanOrEqual(MAX_DISPLAY_RATE / 60 + 1e-9)
})
test('it follows when the real progress arrives in jumps, without going backwards', () => {
  let shown = 0
  let last = 0
  const goals = [0, 0, 60, 60, 60, 85, 85, 100]
  for (const goal of goals) {
    for (let i = 0; i < 30; i++) {
      shown = nextDisplayed(shown, goal, 1 / 60)
      expect(shown).toBeGreaterThanOrEqual(last)
      last = shown
    }
  }
})
test('a loader that is already at 100 still takes about a second to say so', () => {
  let t = 0
  let shown = 0
  while (shown < 100 && t < 10) {
    shown = nextDisplayed(shown, 100, 1 / 60)
    t += 1 / 60
  }
  expect(t).toBeGreaterThan(1)
  expect(t).toBeLessThan(3)
})
test('a zero or negative time step never moves the number, least of all backwards', () => {
  expect(nextDisplayed(10, 80, 0)).toBe(10)
  expect(nextDisplayed(10, 80, -0.02)).toBe(10)
})
