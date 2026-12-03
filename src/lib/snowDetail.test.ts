import { expect, test } from 'vitest'
import { snowDetail } from './snowDetail'

const SIZE = 128
const data = snowDetail(SIZE)
const at = (x: number, y: number, channel: number) => data[(y * SIZE + x) * 4 + channel]
const tilts = Array.from({ length: SIZE * SIZE }, (_, i) => Math.hypot(data[i * 4] - 127.5, data[i * 4 + 1] - 127.5))
const rms = Math.sqrt(tilts.reduce((sum, t) => sum + t * t, 0) / tilts.length)

test('is the same every time', () => {
  expect(snowDetail(SIZE)).toEqual(data)
})
test('tiles without a seam', () => {
  const step = (a: number, b: number) => {
    let sum = 0
    for (let y = 0; y < SIZE; y++) sum += Math.abs(at(a, y, 0) - at(b, y, 0)) + Math.abs(at(y, a, 1) - at(y, b, 1))
    return sum
  }
  // Against the average neighbouring step: any single column pair is too noisy to judge by.
  let interior = 0
  for (let x = 0; x < SIZE - 1; x++) interior += step(x, x + 1)
  expect(step(SIZE - 1, 0)).toBeLessThan((interior / (SIZE - 1)) * 1.3)
})
test('is flat on average, so it never tips the lighting one way', () => {
  for (const channel of [0, 1]) {
    let sum = 0
    for (let i = 0; i < SIZE * SIZE; i++) sum += data[i * 4 + channel]
    expect(Math.abs(sum / (SIZE * SIZE) - 127.5)).toBeLessThan(2)
  }
})
test('has grain but no stand-out marks that would repeat visibly', () => {
  expect(rms).toBeGreaterThan(8)
  expect(Math.max(...tilts)).toBeLessThan(rms * 4)
})
