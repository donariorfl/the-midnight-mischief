import { expect, test } from 'vitest'
import { botPresses, chartFromTimes, mulberry32, type Press, SKILLS, type Skill } from '../lib/rhythm'
import { makeGroove } from './groove'
import { nextStrain, playWithStrain, STRAIN } from './strain'

const B = 0.56
const chartFor = (seed: number) => {
  const g = makeGroove(seed)
  return chartFromTimes({
    times: g.noteBeats.map((beat) => 9.52 + beat * B),
    beatSeconds: B,
    countIn: [],
    phrases: g.phraseOf,
  })
}
const seeds = Array.from({ length: 400 }, (_, i) => (i + 1) * 40503)

const winRate = (skill: Skill) => {
  let wins = 0
  seeds.forEach((seed, i) => {
    const chart = chartFor(seed)
    if (playWithStrain(chart, botPresses(chart, skill, mulberry32(i + 1))).won) wins++
  })
  return wins / seeds.length
}

test('a miss builds the strain, a pull on the beat eases it, and it never goes below zero', () => {
  const o = (judgement: 'perfect' | 'good' | 'late' | 'miss', extra = {}) => ({
    note: null,
    judgement,
    error: 0,
    stray: false,
    shielded: false,
    letGo: false,
    time: 0,
    ...extra,
  })
  expect(nextStrain(0, o('miss'), false)).toBeCloseTo(STRAIN.miss)
  expect(nextStrain(0, o('miss', { shielded: true }), false)).toBeCloseTo(STRAIN.forgiven)
  expect(nextStrain(0.5, o('perfect'), false)).toBeLessThan(0.5)
  expect(nextStrain(0.5, o('good'), false)).toBeLessThan(0.5)
  expect(nextStrain(0, o('perfect'), false)).toBe(0)
  expect(nextStrain(0.5, o('miss', { stray: true }), false)).toBeCloseTo(0.5 + STRAIN.stray)
  // Perfect eases more than Good, and Good more than Late.
  expect(STRAIN.perfect).toBeLessThan(STRAIN.good)
  expect(STRAIN.good).toBeLessThan(STRAIN.late)
})

test('once committed the run can no longer be lost, however it goes', () => {
  const miss = {
    note: null,
    judgement: 'miss' as const,
    error: 0,
    stray: false,
    shielded: false,
    letGo: false,
    time: 0,
  }
  let s = 0.9
  for (let i = 0; i < 6; i++) s = nextStrain(s, miss, true)
  expect(s).toBeLessThan(STRAIN.lose)
  expect(nextStrain(0.9, miss, false)).toBeGreaterThanOrEqual(STRAIN.lose)
})

test('four misses in a row lose the run before the commitment point', () => {
  const chart = chartFor(777)
  const first = chart.notes[0].time
  // Presses nothing: every note is a miss. It is lost within the first few notes.
  const run = playWithStrain(chart, [{ t: first - 0.5, hand: 'L', kind: 'release' }])
  expect(run.won).toBe(false)
  expect(run.lostAt).toBeLessThanOrEqual(6)
})

test('a perfect player always wins; a casual one almost always does; a skilled one never loses', () => {
  const perfect = winRate(SKILLS[3])
  const skilled = winRate(SKILLS[2])
  const average = winRate(SKILLS[1])
  const casual = winRate(SKILLS[0])
  expect(perfect).toBe(1)
  expect(skilled).toBe(1)
  expect(average).toBeGreaterThan(0.99)
  expect(casual).toBeGreaterThan(0.95)
})

test('a player who misses a lot loses, and the more they miss the more surely', () => {
  const sloppy = (slip: number): Skill => ({ name: 'x', jitter: 0.07, bias: 0.02, slip })
  const a = winRate(sloppy(0.25))
  const b = winRate(sloppy(0.4))
  const c = winRate(sloppy(0.55))
  expect(a).toBeGreaterThan(b)
  expect(b).toBeGreaterThan(c)
  expect(c).toBeLessThan(0.15)
  // Break-even sits around a third of the notes missed: well below that is safe.
  expect(a).toBeGreaterThan(0.8)
})

test('mashing the button does not win, and never pulling does not win', () => {
  let mashWins = 0
  let idleWins = 0
  seeds.slice(0, 100).forEach((seed) => {
    const chart = chartFor(seed)
    const mash: Press[] = []
    for (let t = 8; t < chart.end + 1; t += 0.09)
      mash.push({ t, hand: 'L', kind: 'press' }, { t: t + 0.03, hand: 'L', kind: 'release' })
    if (playWithStrain(chart, mash).won) mashWins++
    if (playWithStrain(chart, []).won) idleWins++
  })
  expect(mashWins).toBe(0)
  expect(idleWins).toBe(0)
})

test('what the player sees is what decides it: losing needs sustained misses, not one bad moment', () => {
  // Miss three in a row, then play perfectly: the run is still won.
  const chart = chartFor(4242)
  const presses: Press[] = chart.notes.slice(3).map((n) => ({ t: n.time, hand: 'L' as const, kind: 'press' as const }))
  expect(playWithStrain(chart, presses).won).toBe(true)
})
