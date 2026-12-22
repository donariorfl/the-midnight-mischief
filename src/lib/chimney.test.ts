import { expect, test } from 'vitest'
import {
  ANCHOR,
  createSim,
  fire,
  flightPoint,
  giftAttachPoint,
  GIFTS,
  gust,
  limits,
  pickGift,
  reset,
  type Sim,
  step,
  SUCCESS_Y,
  TUNING,
  WALL,
} from './chimney'

const DT = 1 / 120
const idle = { hands: [0, 0] as [number, number], haul: false }

/** A player who damps the swing by moving the hands with it, hauling all the time. */
function steady(sim: Sim) {
  const dx = sim.p[0] - ANCHOR[0]
  const dz = sim.p[2] - ANCHOR[2]
  const gx = dx * -0.2 + sim.v[0] * -0.5
  const gz = dz * -0.2 + sim.v[2] * -0.5
  const c = (v: number) => Math.max(-1, Math.min(1, v))
  return { hands: [c(gx / TUNING.reach), c(-gz / TUNING.reach)] as [number, number], haul: true }
}

function play(gift: number, seed: number, difficulty: number, input: (sim: Sim) => typeof idle, seconds = 90) {
  const sim = createSim(seed, difficulty)
  fire(sim, gift)
  for (let i = 0; i < seconds / DT && sim.phase !== 'success' && sim.phase !== 'busted'; i++) step(sim, DT, input(sim))
  return sim
}

test('firing at a gift flies the hook there and latches onto it', () => {
  const sim = createSim(1)
  fire(sim, 2)
  expect(sim.phase).toBe('flying')
  for (let i = 0; i < 1.2 / DT && sim.phase === 'flying'; i++) step(sim, DT, idle)
  expect(sim.phase).toBe('latched')
  expect(sim.p).toEqual(giftAttachPoint(2))
  expect(sim.length).toBeGreaterThan(8)
})
test('firing at the floor misses, the hook comes back, and aiming resumes', () => {
  const sim = createSim(1)
  fire(sim, -1, [1, 0, 1])
  for (let i = 0; i < 0.7 / DT; i++) step(sim, DT, idle)
  expect(sim.phase).toBe('missed')
  for (let i = 0; i < 1.4 / DT; i++) step(sim, DT, idle)
  expect(sim.phase).toBe('aim')
  expect(sim.gift).toBe(-1)
})
test('you cannot fire while the hook is already out', () => {
  const sim = createSim(1)
  fire(sim, 0)
  const flight = { ...sim.flight }
  fire(sim, 3)
  expect(sim.gift).toBe(0)
  expect(sim.flight.to).toEqual(flight.to)
})
test('aiming is forgiving near a gift and says no to empty floor', () => {
  expect(pickGift([-0.6, 0, 0.5])).toBe(0)
  expect(pickGift([0.1, 0, 0.1])).toBe(2)
  expect(pickGift([5, 0, 5])).toBe(-1)
})
test('the hook flies on an arch and ends exactly on its target', () => {
  const flight = {
    from: [0, 9.6, 0.15] as [number, number, number],
    to: [1, 0.3, 0.5] as [number, number, number],
    t: 1,
    hit: true,
  }
  flightPoint(flight).forEach((v, i) => expect(v).toBeCloseTo(flight.to[i], 9))
  expect(flightPoint({ ...flight, t: 0.5 })[1]).toBeGreaterThan(flightPoint({ ...flight, t: 0 })[1] - 10)
})
test('hauling lifts the gift, and the gift never leaves the shaft, whatever the draught does', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const sim = createSim(seed, 1.3)
    fire(sim, seed % 5)
    let top = 0
    for (let i = 0; i < 40 / DT && sim.phase !== 'success' && sim.phase !== 'busted'; i++) {
      step(sim, DT, { hands: [Math.sin(i / 40), Math.cos(i / 55)], haul: true })
      const spec = GIFTS[sim.gift]
      const lim = limits(sim.p[1] - spec.hang, spec.radius)
      expect(sim.p[0]).toBeGreaterThanOrEqual(lim.minX - 1e-6)
      expect(sim.p[0]).toBeLessThanOrEqual(lim.maxX + 1e-6)
      expect(sim.p[2]).toBeGreaterThanOrEqual(lim.minZ - 1e-6)
      expect(sim.p[2]).toBeLessThanOrEqual(lim.maxZ + 1e-6)
      expect(Number.isFinite(sim.p[0] + sim.p[1] + sim.p[2])).toBe(true)
      top = Math.max(top, sim.p[1])
    }
    expect(top).toBeGreaterThan(1)
  }
})
test('a ledge narrows the shaft at its height and only there', () => {
  const plain = limits(5, 0.3)
  expect(plain.minZ).toBeCloseTo(-WALL + 0.3)
  expect(limits(6.45, 0.3).minZ).toBeGreaterThan(plain.minZ)
  expect(limits(3.25, 0.3).maxZ).toBeLessThan(plain.maxZ)
  expect(limits(8, 0.3)).toEqual(plain)
})
test('a hard knock on a wall makes noise, a graze makes almost none', () => {
  const hit = (speed: number) => {
    const sim = createSim(1, 1)
    fire(sim, 4)
    for (let i = 0; i < 0.7 / DT; i++) step(sim, DT, idle)
    // lift off the floor, then throw the gift at the east wall
    sim.p[1] = 4
    sim.length = Math.hypot(sim.p[0] - ANCHOR[0], 4 - ANCHOR[1], sim.p[2] - ANCHOR[2]) + 5
    sim.p[0] = 0.5
    sim.v = [speed, 0, 0]
    sim.noise = 0
    for (let i = 0; i < 1 / DT; i++) step(sim, DT, idle)
    return sim
  }
  const hard = hit(3.5)
  const soft = hit(0.25)
  expect(hard.knock).not.toBeNull()
  expect(hard.noise).toBeGreaterThan(soft.noise + 0.1)
})
test('noise fades when the gift is kept off the walls, and a full meter is busted', () => {
  const sim = createSim(1)
  fire(sim, 0)
  for (let i = 0; i < 0.7 / DT; i++) step(sim, DT, idle)
  sim.noise = 0.6
  for (let i = 0; i < 3 / DT; i++) step(sim, DT, idle)
  expect(sim.noise).toBeLessThan(0.45)
  sim.noise = 0.999
  sim.p = [WALL, 4, 0]
  sim.length = 9
  sim.v = [4, 0, 0]
  for (let i = 0; i < 1 / DT && sim.phase === 'latched'; i++) step(sim, DT, idle)
  expect(sim.phase).toBe('busted')
  expect(sim.noise).toBe(1)
})
test('a steady player gets every gift out most of the time; a passive one sometimes busts', () => {
  const results = (input: (s: Sim) => typeof idle, difficulty: number) => {
    const all = GIFTS.flatMap((_, g) => Array.from({ length: 8 }, (_, s) => play(g, s + 1, difficulty, input)))
    return all.filter((s) => s.phase === 'success').length / all.length
  }
  expect(results(steady, 1)).toBeGreaterThan(0.9)
  const passive = results(() => ({ hands: [0, 0], haul: true }), 1.1)
  expect(passive).toBeLessThan(0.95)
  expect(passive).toBeGreaterThan(0.1)
  // difficulty bites
  expect(results(() => ({ hands: [0, 0], haul: true }), 0.8)).toBeGreaterThan(passive)
})
test('success is reaching the top, and takes about ten seconds of hauling', () => {
  const sim = play(0, 3, 1, steady)
  expect(sim.phase).toBe('success')
  expect(sim.p[1]).toBeGreaterThanOrEqual(SUCCESS_Y)
  expect(sim.time).toBeGreaterThan(8)
  expect(sim.time).toBeLessThan(16)
})
test('nothing jumps: the gift never moves more than a few cm in one step', () => {
  const sim = createSim(2, 1.3)
  fire(sim, 1)
  let last: number[] | null = null
  for (let i = 0; i < 30 / DT && sim.phase !== 'success' && sim.phase !== 'busted'; i++) {
    step(sim, DT, { hands: [Math.sin(i / 70), Math.cos(i / 90)], haul: true })
    if (sim.phase === 'latched') {
      last ??= [...sim.p]
      expect(Math.hypot(sim.p[0] - last[0], sim.p[1] - last[1], sim.p[2] - last[2])).toBeLessThan(0.05)
      last = [...sim.p]
    }
  }
})
test('the hands follow the mouse smoothly and never leave their reach', () => {
  const sim = createSim(1)
  let last = sim.hands[0]
  for (let i = 0; i < 2 / DT; i++) {
    step(sim, DT, { hands: [1, 0], haul: false })
    expect(sim.hands[0] - last).toBeLessThan(0.04)
    expect(Math.abs(sim.hands[0] - ANCHOR[0])).toBeLessThanOrEqual(TUNING.reach + 1e-6)
    last = sim.hands[0]
  }
  expect(sim.hands[0] - ANCHOR[0]).toBeGreaterThan(TUNING.reach * 0.95)
})
test('the draught is gentle on average but never the same for two seeds', () => {
  let sum = 0
  for (let t = 0; t < 60; t += 0.1) sum += Math.hypot(...gust(t, 1, 1))
  expect(sum / 600).toBeLessThan(1.2)
  expect(gust(5, 1, 1)).not.toEqual(gust(5, 2, 1))
})
test('reset returns to a clean aim', () => {
  const sim = play(1, 1, 1, steady, 5)
  reset(sim)
  expect(sim.phase).toBe('aim')
  expect(sim.noise).toBe(0)
  expect(sim.gift).toBe(-1)
})
