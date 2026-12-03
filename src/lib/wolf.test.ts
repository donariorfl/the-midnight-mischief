import { expect, test } from 'vitest'
import { LOOP, poseWolf, wolfOutline, wolfPose } from './wolf'

const times = Array.from({ length: 640 }, (_, i) => (i / 640) * LOOP)

test('loops seamlessly', () => {
  for (const t of [0, 1.3, 7.9, 12.2]) {
    const a = wolfPose(t)
    const b = wolfPose(t + LOOP)
    expect(b.head).toBeCloseTo(a.head)
    expect(b.tail).toBeCloseTo(a.tail)
    expect(b.breath).toBeCloseTo(a.breath)
  }
})
test('moves only a little, and never snaps', () => {
  for (const t of times) {
    const { head, tail, breath } = wolfPose(t)
    expect(head).toBeGreaterThan(-0.08)
    expect(head).toBeLessThan(0.45)
    expect(Math.abs(tail)).toBeLessThan(0.1)
    expect(Math.abs(breath)).toBeLessThan(1)
    expect(Math.abs(wolfPose(t + 1 / 60).head - head)).toBeLessThan(0.02)
  }
})
test('lifts its head once in a while', () => {
  expect(Math.max(...times.map((t) => wolfPose(t).head))).toBeGreaterThan(0.3)
  expect(times.filter((t) => wolfPose(t).head < 0.08).length / times.length).toBeGreaterThan(0.6)
})
test('keeps the paws planted while the head and tail move', () => {
  const still = poseWolf(wolfOutline, { head: 0, tail: 0, breath: 0 })
  const moved = poseWolf(wolfOutline, { head: 0.4, tail: 0.09, breath: 0.8 })
  wolfOutline.forEach(([, y], i) => {
    if (y > 100 && wolfOutline[i][0] > 50) expect(moved[i]).toEqual(still[i])
  })
  const nose = wolfOutline.reduce((best, p, i) => (p[0] > wolfOutline[best][0] ? i : best), 0)
  expect(moved[nose][1]).toBeLessThan(still[nose][1] - 8)
})
