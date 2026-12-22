import { expect, test } from 'vitest'
import { pickQuality } from './quality'

test('laptop gets full effects', () => {
  expect(pickQuality({ width: 1440, coarsePointer: false, cores: 10 })).toEqual({
    snowCount: 7000,
    maxDpr: 2,
    effects: true,
  })
})
test('phone gets lighter effects', () => {
  expect(pickQuality({ width: 390, coarsePointer: true, cores: 8 })).toEqual({
    snowCount: 2500,
    maxDpr: 1.5,
    effects: false,
  })
})
test('weak computer gets lighter effects', () => {
  expect(pickQuality({ width: 1440, coarsePointer: false, cores: 4 })).toEqual({
    snowCount: 2500,
    maxDpr: 1.5,
    effects: false,
  })
})
