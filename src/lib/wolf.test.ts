import { expect, test } from 'vitest'
import { howlTime, idlePose, LOOP } from './wolf'

const CLIP = 6.04
const times = Array.from({ length: 1080 }, (_, i) => (i / 1080) * LOOP)

test('stands still most of the time', () => {
  expect(howlTime(0, CLIP)).toBe(0)
  expect(times.filter((t) => howlTime(t, CLIP) === 0).length / times.length).toBeGreaterThan(0.5)
})
test('plays the whole howl once per loop, forwards', () => {
  const playing = times.map((t) => howlTime(t, CLIP)).filter((v) => v > 0)
  expect(Math.max(...playing)).toBeGreaterThan(CLIP - 0.1)
  expect(Math.max(...playing)).toBeLessThanOrEqual(CLIP)
  playing.reduce((previous, v) => {
    expect(v).toBeGreaterThan(previous)
    return v
  }, 0)
})
test('repeats every loop', () => {
  for (const t of [3, 11, 15.5]) expect(howlTime(t + LOOP * 3, CLIP)).toBeCloseTo(howlTime(t, CLIP))
})

const idle = times.map((t) => idlePose(t, CLIP))
const range = (values: number[]) => Math.max(...values) - Math.min(...values)

// The first version moved 1%: under a pixel at this distance, so the wolf looked frozen.
test('idle motion is big enough to see from the camera', () => {
  expect(range(idle.map((p) => p.nod))).toBeGreaterThan(0.25)
  expect(range(idle.map((p) => p.look))).toBeGreaterThan(0.35)
  expect(range(idle.map((p) => p.tail))).toBeGreaterThan(0.3)
  expect(range(idle.map((p) => p.breath))).toBeGreaterThan(0.05)
})
test('idle motion stays calm and never snaps', () => {
  for (const t of times) {
    const a = idlePose(t, CLIP)
    const b = idlePose(t + 1 / 60, CLIP)
    for (const key of ['nod', 'look', 'tail', 'breath'] as const) {
      expect(Math.abs(a[key])).toBeLessThan(0.45)
      expect(Math.abs(b[key] - a[key])).toBeLessThan(0.02)
    }
  }
})
test('head and tail hand over to the howl clip while it plays', () => {
  for (const t of times.filter((time) => howlTime(time, CLIP) > 0)) {
    const pose = idlePose(t, CLIP)
    expect([pose.nod, pose.look, pose.tail].map(Math.abs)).toEqual([0, 0, 0])
  }
})
