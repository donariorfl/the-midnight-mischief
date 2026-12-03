import { expect, test } from 'vitest'
import { applySaved, CONTROLS, defaults, snippet } from './tuning'

test('every default sits inside its slider and has a plain explanation', () => {
  const keys = CONTROLS.map((c) => c.key)
  expect(new Set(keys).size).toBe(keys.length)
  for (const c of CONTROLS) {
    expect(c.value).toBeGreaterThanOrEqual(c.min)
    expect(c.value).toBeLessThanOrEqual(c.max)
    expect(c.label.length).toBeGreaterThan(2)
    expect(c.help.length).toBeGreaterThan(10)
  }
})
test('saved settings are restored, junk is ignored and values stay in range', () => {
  const restored = applySaved('{"terang": 2, "lebar": 999, "ngawur": 5, "kabut": "x"}')
  expect(restored.terang).toBe(2)
  expect(restored.lebar).toBe(CONTROLS.find((c) => c.key === 'lebar')!.max)
  expect(restored.kabut).toBe(defaults().kabut)
  expect('ngawur' in restored).toBe(false)
  expect(applySaved('not json')).toEqual(defaults())
  expect(applySaved(null)).toEqual(defaults())
})
test('the copied snippet lists what changed and carries every value', () => {
  const values = { ...defaults(), terang: 1.8 }
  const text = snippet(values)
  expect(text).toContain('terang: 1.15 -> 1.8')
  const json = JSON.parse(text.slice(text.indexOf('{')))
  expect(json).toEqual(values)
})
