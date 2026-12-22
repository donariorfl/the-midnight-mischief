import { expect, test } from 'vitest'
import { COPY_BRUSH, HEADLINE_BRUSH, puffPosition, puffRadius, puffStrength, Trail, windAt } from './soot'

/** A small deterministic random source so tests do not flake. */
const seeded =
  (seed = 1) =>
  () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }

/** Drags the cursor along a line at a given speed, stepping at 60 fps. */
function drag(trail: Trail, speed: number, seconds: number, start = 0, y = 50) {
  let now = 0
  for (let i = 0; i <= seconds * 60; i++) {
    now = i / 60
    trail.aim(start + speed * now, y, now)
    trail.step(now)
  }
  return now
}

test('a resting or slowly drifting cursor sheds nothing', () => {
  const trail = new Trail(HEADLINE_BRUSH, seeded())
  drag(trail, 30, 2)
  expect(trail.puffs.length).toBe(0)
})
test('a brisk stroke sheds a trail, and a faster stroke sheds bigger and deeper puffs', () => {
  const slow = new Trail(HEADLINE_BRUSH, seeded(2))
  const fast = new Trail(HEADLINE_BRUSH, seeded(2))
  drag(slow, 350, 0.5)
  drag(fast, 1500, 0.5)
  const mean = (t: Trail, key: 'radius' | 'power') => {
    const bites = t.puffs.filter((p) => p.kind === 'bite')
    return bites.reduce((s, p) => s + p[key], 0) / bites.length
  }
  expect(slow.puffs.length).toBeGreaterThan(3)
  expect(mean(fast, 'radius')).toBeGreaterThan(mean(slow, 'radius'))
  expect(mean(fast, 'power')).toBeGreaterThan(mean(slow, 'power'))
})
test('the trail is not uniform: sizes, lives, strengths, shapes and kinds all vary', () => {
  const trail = new Trail(HEADLINE_BRUSH, seeded(3))
  drag(trail, 1000, 0.8)
  const spread = (key: 'radius' | 'life' | 'power' | 'stretch') => {
    const values = trail.puffs.filter((p) => p.kind === 'bite').map((p) => p[key])
    return Math.max(...values) / Math.min(...values)
  }
  for (const key of ['radius', 'life', 'power', 'stretch'] as const) expect(spread(key)).toBeGreaterThan(1.25)
  expect(new Set(trail.puffs.map((p) => p.kind)).size).toBe(2)
  const gaps = trail.puffs
    .filter((p) => p.kind === 'bite')
    .map((p, i, all) => (i ? Math.hypot(p.x - all[i - 1].x, p.y - all[i - 1].y) : 0))
    .slice(1)
  expect(Math.max(...gaps) / Math.min(...gaps.filter((g) => g > 0.01))).toBeGreaterThan(1.5)
})
test('fast strokes throw tendrils off to the side; slow ones do not need to', () => {
  const stray = (speed: number) => {
    let count = 0
    for (let seed = 1; seed <= 20; seed++) {
      const trail = new Trail(HEADLINE_BRUSH, seeded(seed))
      drag(trail, speed, 0.6)
      count += trail.puffs.filter((p) => p.kind === 'bite' && p.born > 0 && Math.abs(p.y - 50) > 8).length
    }
    return count
  }
  expect(stray(1600)).toBeGreaterThan(stray(250))
})
test('the smoke body has momentum: it keeps travelling and settles after the cursor stops', () => {
  const trail = new Trail(HEADLINE_BRUSH, seeded(4))
  let now = drag(trail, 1400, 0.4)
  const stopX = 1400 * 0.4
  const before = trail.puffs.length
  let maxX = 0
  for (let i = 1; i <= 90; i++) {
    now += 1 / 60
    trail.aim(stopX, 50, now)
    trail.step(now)
    maxX = Math.max(maxX, ...trail.puffs.map((p) => p.x))
  }
  expect(trail.puffs.length).toBeGreaterThan(before)
  expect(maxX).toBeGreaterThan(stopX)
  expect(trail.moving).toBe(false)
})
test('every puff changes smoothly: no frame-to-frame jumps in strength, size or place', () => {
  const trail = new Trail(HEADLINE_BRUSH, seeded(5))
  drag(trail, 1000, 0.3)
  const wind = { x: 0, y: 0 }
  for (const puff of trail.puffs) {
    let last = {
      s: puffStrength(puff, puff.born),
      r: puffRadius(puff, puff.born),
      p: puffPosition(puff, puff.born, 26, wind),
    }
    for (let t = puff.born + 1 / 60; t < puff.born + puff.life; t += 1 / 60) {
      const now = { s: puffStrength(puff, t), r: puffRadius(puff, t), p: puffPosition(puff, t, 26, wind) }
      expect(Math.abs(now.s - last.s)).toBeLessThan(0.2)
      expect(Math.abs(now.r - last.r)).toBeLessThan(1)
      expect(Math.hypot(now.p.x - last.p.x, now.p.y - last.p.y)).toBeLessThan(1.5)
      last = now
    }
  }
})
test('every puff is gone at the end of its life, and none acts before it is born', () => {
  const trail = new Trail(HEADLINE_BRUSH, seeded(6))
  drag(trail, 1500, 0.4)
  for (const puff of trail.puffs) {
    expect(puffStrength(puff, puff.born - 0.01)).toBe(0)
    expect(puffStrength(puff, puff.born + puff.life)).toBe(0)
  }
})
test('puffs let go at different paces', () => {
  const trail = new Trail(HEADLINE_BRUSH, seeded(7))
  drag(trail, 1200, 0.6)
  const halfway = trail.puffs
    .filter((p) => p.kind === 'bite')
    .map((p) => puffStrength(p, p.born + p.life * 0.5) / p.power)
  expect(Math.max(...halfway) - Math.min(...halfway)).toBeGreaterThan(0.1)
})
test('the number of puffs of each kind is capped', () => {
  const trail = new Trail(COPY_BRUSH, seeded(8))
  drag(trail, 2000, 3)
  for (const kind of ['bite', 'veil'])
    expect(trail.puffs.filter((p) => p.kind === kind).length).toBeLessThanOrEqual(COPY_BRUSH.max)
})
test('the wind is gentle', () => {
  for (let t = 0; t < 60; t += 0.5) expect(Math.hypot(windAt(t).x, windAt(t).y)).toBeLessThan(10)
})
test('leaving and coming back elsewhere does not draw a streak across the gap', () => {
  const trail = new Trail(HEADLINE_BRUSH, seeded(9))
  trail.aim(0, 50, 0)
  trail.release()
  trail.aim(600, 50, 0.05)
  for (let i = 1; i <= 30; i++) trail.step(0.05 + i / 60)
  expect(trail.puffs.length).toBe(0)
})
