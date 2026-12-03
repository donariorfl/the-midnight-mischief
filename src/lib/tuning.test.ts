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
  expect(text).toContain('terang: 0.25 -> 1.8')
  const json = JSON.parse(text.slice(text.indexOf('{')))
  expect(json).toEqual(values)
})

test('ships the setting the owner approved', () => {
  expect(defaults()).toEqual(
    JSON.parse(
      '{"terang":0.25,"lebar":0.095,"panjang":46,"pudar":0,"pangkal":6,"inti":1.5,"selubung":0.45,"kabut":0.9,"angin":2.7,"hangat":0.5,"putaran":11,"miring":0,"tajam":8,"depan":0.14,"lampu":3,"mekar":1.2,"selaput":3.1,"permukaan":12,"sebar":0.15,"butiran":2.4}',
    ),
  )
})
