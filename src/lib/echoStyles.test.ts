import { expect, test } from 'vitest'
import { ECHO_STYLES, readStyle } from './echoStyles'

test('five named styles', () => {
  expect(ECHO_STYLES.length).toBe(5)
  expect(new Set(ECHO_STYLES.map((s) => s.name)).size).toBe(5)
})
test('a saved choice is restored, anything else falls back to the first', () => {
  expect(readStyle('3')).toBe(3)
  for (const junk of [null, '', '9', '-1', '1.5', 'abc']) expect(readStyle(junk)).toBe(0)
})
