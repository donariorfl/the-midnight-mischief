import { expect, test } from 'vitest'
import { ECHO_STYLES, readStyle } from './echoStyles'
import { demoRelease, stepRitual } from './ritual'

test('five named styles', () => {
  expect(ECHO_STYLES.length).toBe(5)
  expect(new Set(ECHO_STYLES.map((s) => s.name)).size).toBe(5)
})
test('a saved choice is restored, anything else falls back to the first', () => {
  expect(readStyle('3')).toBe(3)
  for (const junk of [null, '', '9', '-1', '1.5', 'abc']) expect(readStyle(junk)).toBe(0)
})
test('replay jumps straight to the moment of release at full spin', () => {
  const state = demoRelease(11, () => 0.4, false)
  expect(state.phase).toBe('stopping')
  expect(state.since).toBe(0)
  expect(state.charge).toBeCloseTo(1)
  expect(state.lit).toBeGreaterThanOrEqual(0)
  expect(stepRitual(state, false, 0.02, { houses: 11, random: () => 0.4, calm: false }).phase).toBe('stopping')
})
