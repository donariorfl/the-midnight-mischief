import { expect, test } from 'vitest'
import { pickQuality } from './quality'

test('laptop gets full effects', () => {
  expect(pickQuality({ width: 1440, coarsePointer: false, cores: 10 })).toEqual({ snowCount: 6000, maxDpr: 2 })
})
test('phone gets lighter effects', () => {
  expect(pickQuality({ width: 390, coarsePointer: true, cores: 8 })).toEqual({ snowCount: 2000, maxDpr: 1.5 })
})
test('weak computer gets lighter effects', () => {
  expect(pickQuality({ width: 1440, coarsePointer: false, cores: 4 })).toEqual({ snowCount: 2000, maxDpr: 1.5 })
})
