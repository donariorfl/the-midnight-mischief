import { expect, test } from 'vitest'
import { ECHO_LIFE, ECHOES, echoPulse, echoRadius } from './echo'

test('each echo comes later and weaker than the one before, with a widening gap', () => {
  ECHOES.slice(1).forEach((echo, i) => {
    expect(echo.at).toBeGreaterThan(ECHOES[i].at)
    expect(echo.strength).toBeLessThan(ECHOES[i].strength)
  })
  const gaps = ECHOES.slice(1).map((e, i) => e.at - ECHOES[i].at)
  gaps.slice(1).forEach((gap, i) => expect(gap).toBeGreaterThan(gaps[i]))
})
test('everything has rung out before the quickest stop ends', () => {
  expect(ECHOES.at(-1)!.at + ECHO_LIFE).toBeLessThanOrEqual(2.6)
})
test('the pulse kicks on every echo and dies away', () => {
  expect(echoPulse(-1)).toBe(0)
  for (const echo of ECHOES) expect(echoPulse(echo.at + 0.001)).toBeGreaterThan(echoPulse(echo.at - 0.02))
  expect(echoPulse(4)).toBeLessThan(0.01)
})

test('echoes keep the size of the globe even though the globe itself is gone', () => {
  // Radius is in screen heights; the globe has size 0 the moment it is released.
  expect(echoRadius(0.12, 0)).toBeCloseTo(0.12)
  expect(echoRadius(0.12, 0.4)).toBeGreaterThan(0.4)
  expect(echoRadius(0.12, 1.4)).toBeLessThan(1.2)
})
