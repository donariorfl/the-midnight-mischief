import { expect, test } from 'vitest'
import {
  botPresses,
  Chart,
  DEFAULT_TIERS,
  drawItem,
  drawTier,
  makeChart,
  MAX_STACKS,
  mulberry32,
  playBot,
  Session,
  simulate,
  SKILLS,
  STRAY_PENALTY,
  tierOdds,
  WINDOWS,
} from './rhythm'
import { SongClock, TimerClock } from '../rhythm/clock'

const chart = () => makeChart({ bpm: 96, pattern: 'varied' })

/** A run where every note is pressed `offset` seconds late. */
function run(c: Chart, offset: number, mode: 'one' | 'two' = 'two', skip: number[] = []) {
  const s = new Session(c, mode)
  for (const n of c.notes) {
    s.update(n.time + offset)
    if (skip.includes(n.id)) continue
    s.press(n.hand, n.time + offset)
    if (n.kind === 'hold') s.release(n.hand, n.time + n.length)
  }
  s.update(c.end + 1)
  return s
}

test('the chart is the same every time for the same settings, alternates hands, and is in time order', () => {
  expect(chart()).toEqual(chart())
  const c = chart()
  c.notes.forEach((n, i) => {
    expect(n.hand).toBe(i % 2 ? 'R' : 'L')
    if (i) expect(n.time).toBeGreaterThanOrEqual(c.notes[i - 1].time)
  })
  expect(c.countIn).toHaveLength(4)
  expect(c.countIn.at(-1)).toBeLessThan(0)
})
test('the last phrase counts double, and the varied pattern has holds and quick pairs the steady one does not', () => {
  const c = chart()
  expect(c.notes.filter((n) => n.phrase === 3).every((n) => n.weight === 2)).toBe(true)
  expect(c.notes.some((n) => n.kind === 'hold')).toBe(true)
  const steady = makeChart({ pattern: 'steady' })
  expect(steady.notes.some((n) => n.kind === 'hold')).toBe(false)
  expect(steady.notes.every((n) => Number.isInteger(n.beat))).toBe(true)
  expect(c.notes.some((n) => !Number.isInteger(n.beat))).toBe(true)
})
test('judging follows the windows exactly at their edges', () => {
  const c = makeChart({ pattern: 'steady' })
  const judge = (offset: number) => new Session(c, 'one').press('L', c.notes[0].time + offset).judgement
  expect(judge(0)).toBe('perfect')
  expect(judge(WINDOWS.perfect)).toBe('perfect')
  expect(judge(WINDOWS.perfect + 0.001)).toBe('good')
  expect(judge(-WINDOWS.good)).toBe('good')
  expect(judge(WINDOWS.good + 0.001)).toBe('late')
  expect(judge(WINDOWS.late + 0.001)).toBe('miss')
})
test('early and late are told apart by the sign of the error', () => {
  const c = makeChart({ pattern: 'steady' })
  expect(new Session(c, 'one').press('L', c.notes[0].time - 0.03).error).toBeLessThan(0)
  expect(new Session(c, 'one').press('L', c.notes[0].time + 0.03).error).toBeGreaterThan(0)
})
test('a perfect run scores 1 and is flawless; a run of nothing scores 0', () => {
  const c = chart()
  const perfect = run(c, 0).result()
  expect(perfect.G).toBe(1)
  expect(perfect.flawless).toBe(true)
  expect(perfect.counts.perfect).toBe(c.notes.length)
  const none = new Session(c, 'two')
  none.update(c.end + 1)
  // Each phrase's free pass still scores a little, so doing nothing is close to, not exactly, zero.
  expect(none.result().G).toBeLessThan(0.06)
  expect(none.result().counts.miss).toBe(c.notes.length)
})
test('worse timing never scores better', () => {
  const c = chart()
  const g = [0, 0.03, 0.08, 0.14, 0.4].map((o) => run(c, o).result().G)
  for (let i = 1; i < g.length; i++) expect(g[i]).toBeLessThanOrEqual(g[i - 1])
  expect(g[0]).toBeGreaterThan(g[3])
})
test('stacks grow on hits, fall on a miss, and stop at the top', () => {
  const c = chart()
  const s = new Session(c, 'two')
  for (const n of c.notes.slice(0, MAX_STACKS + 4)) {
    s.update(n.time)
    s.press(n.hand, n.time)
  }
  expect(s.stacks).toBe(MAX_STACKS)
  const next = c.notes[MAX_STACKS + 4]
  s.update(next.time + WINDOWS.late + 0.01)
  // The first miss in a phrase is forgiven; the stack is kept.
  expect(s.stacks).toBe(MAX_STACKS)
})
test('each phrase forgives its first miss, and only the first', () => {
  const c = makeChart({ pattern: 'steady' })
  const s = new Session(c, 'two')
  s.update(c.notes[1].time + 1)
  const misses = s.log.filter((o) => o.judgement === 'miss')
  const phrase0 = misses.filter((o) => o.note!.phrase === 0)
  expect(phrase0.filter((o) => o.shielded)).toHaveLength(1)
  expect(phrase0.filter((o) => !o.shielded).length).toBeGreaterThan(0)
})
test('pulling off the beat costs a stack and some score, so mashing does not pay', () => {
  const c = makeChart({ pattern: 'steady' })
  const s = new Session(c, 'one')
  s.press('L', c.notes[0].time)
  s.press('L', c.notes[0].time + 0.4)
  expect(s.strays).toBe(1)
  expect(s.stacks).toBe(0)
  const mash = new Session(c, 'one')
  for (let t = -1; t < c.end + 1; t += 0.07) {
    mash.update(t)
    mash.press('L', t)
  }
  mash.update(c.end + 1)
  expect(mash.result().G).toBeLessThan(0.5)
  expect(STRAY_PENALTY).toBeGreaterThan(0)
})
test('with two hands the wrong hand does not hit the note; with one button either does', () => {
  const c = makeChart({ pattern: 'steady' })
  const two = new Session(c, 'two')
  expect(two.press('R', c.notes[0].time).stray).toBe(true)
  const one = new Session(c, 'one')
  expect(one.press('R', c.notes[0].time).stray).toBe(false)
})
test('a hold let go early is cut to a Late; held to its end it keeps its score', () => {
  const c = chart()
  const hold = c.notes.find((n) => n.kind === 'hold')!
  const make = (releaseAt: number) => {
    const s = new Session(c, 'two')
    s.press(hold.hand, hold.time)
    const out = s.release(hold.hand, releaseAt)
    return { s, out }
  }
  expect(make(hold.time + hold.length).out).toBeNull()
  const early = make(hold.time + 0.1)
  expect(early.out?.letGo).toBe(true)
  expect(early.s.state[hold.id].points).toBeLessThan(1)
})
test('the final phrase counts double: the same slip costs more at the end than at the start', () => {
  const c = chart()
  const slip = (id: number) => {
    const s = new Session(c, 'two')
    for (const n of c.notes) {
      s.update(n.time)
      if (n.id !== id) s.press(n.hand, n.time)
    }
    s.update(c.end + 1)
    return s.result().G
  }
  const first = c.notes.find((n) => n.phrase === 1)!.id
  const last = c.notes.find((n) => n.phrase === 3)!.id
  expect(slip(last)).toBeLessThan(slip(first))
})

test('rarity odds add to one, and every tier stays possible even for a perfect run', () => {
  for (const g of [0, 0.25, 0.5, 0.75, 1]) {
    const o = tierOdds(g)
    expect(o.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
    expect(o.every((p) => p > 0)).toBe(true)
  }
  // No guarantee: even a perfect, flawless run can come up Common.
  expect(tierOdds(1, DEFAULT_TIERS, true, 1.5)[0]).toBeGreaterThan(0)
})
test('a better score only ever improves the odds of the top tier and worsens the common one', () => {
  let top = 0
  let common = 1
  for (let g = 0; g <= 1.0001; g += 0.05) {
    const o = tierOdds(g)
    expect(o.at(-1)!).toBeGreaterThanOrEqual(top - 1e-12)
    expect(o[0]).toBeLessThanOrEqual(common + 1e-12)
    top = o.at(-1)!
    common = o[0]
  }
  expect(tierOdds(1).at(-1)!).toBeGreaterThan(tierOdds(0.4).at(-1)! * 3)
  // Below the floor of the scale the odds stop falling, but nothing is ruled out.
  expect(tierOdds(0.1)).toEqual(tierOdds(0.4))
})
test('a flawless run gets the best odds, as a bonus and not a guarantee', () => {
  const plain = tierOdds(1, DEFAULT_TIERS, false, 1.5)
  const flawless = tierOdds(1, DEFAULT_TIERS, true, 1.5)
  expect(flawless.at(-1)!).toBeGreaterThan(plain.at(-1)!)
  expect(flawless.at(-1)!).toBeLessThan(1)
})
test('drawing is deterministic for a random number, covers the whole range, and the hen picks inside the tier', () => {
  const o = tierOdds(0.5)
  expect(drawTier(o, 0)).toBe(0)
  expect(drawTier(o, 0.9999999)).toBe(o.length - 1)
  const counts = [0, 0, 0, 0]
  const r = mulberry32(5)
  for (let i = 0; i < 20000; i++) counts[drawTier(o, r())]++
  counts.forEach((c, i) => expect(c / 20000).toBeCloseTo(o[i], 1))
  expect(drawItem(DEFAULT_TIERS, 1, 0).item).toBe(DEFAULT_TIERS[1].pool[0])
  expect(DEFAULT_TIERS[1].pool).toContain(drawItem(DEFAULT_TIERS, 1, 0.7).item)
})
test('an empty tier falls to the nearest one below, never a guarantee of a higher one', () => {
  const tiers = DEFAULT_TIERS.map((t, i) => (i === 3 ? { ...t, pool: [] } : t))
  expect(drawItem(tiers, 3, 0.2).tier).toBe(2)
})

test('better players get better scores, and better scores get better tiers (placeholder odds)', () => {
  const c = chart()
  const sims = SKILLS.map((skill) => simulate(c, 'two', skill, DEFAULT_TIERS, 1, 400, 7))
  for (let i = 1; i < sims.length; i++) {
    expect(sims[i].meanG).toBeGreaterThan(sims[i - 1].meanG)
    expect(sims[i].share.at(-1)!).toBeGreaterThanOrEqual(sims[i - 1].share.at(-1)! - 0.02)
  }
  expect(sims.at(-1)!.share[0]).toBeLessThan(sims[0].share[0])
  // A skilled player is not hopeless, and a casual one can still get the top tier (no hidden floor or ceiling).
  expect(sims[0].share.at(-1)!).toBeGreaterThan(0)
})
test('bots are reproducible for a seed', () => {
  const c = chart()
  const a = botPresses(c, SKILLS[1], mulberry32(3))
  const b = botPresses(c, SKILLS[1], mulberry32(3))
  expect(a).toEqual(b)
  expect(playBot(c, 'two', SKILLS[1], mulberry32(3))).toEqual(playBot(c, 'two', SKILLS[1], mulberry32(3)))
})

test('the timer clock stops while paused and carries on from the same moment, so nothing jumps', () => {
  let real = 100
  const clock = new TimerClock(() => real)
  const song = new SongClock(clock, 100)
  real = 102
  expect(song.now()).toBeCloseTo(2)
  clock.pause()
  real = 150
  expect(song.now()).toBeCloseTo(2)
  expect(song.paused).toBe(true)
  clock.resume()
  expect(song.now()).toBeCloseTo(2)
  real = 151
  expect(song.now()).toBeCloseTo(3)
})
