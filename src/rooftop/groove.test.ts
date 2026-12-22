import { expect, test } from 'vitest'
import { BEATS, describe, makeGroove, MAX_TRIPLETS, NOTE_RANGE, PHRASES } from './groove'

const seeds = Array.from({ length: 300 }, (_, i) => (i + 1) * 2654435761)
const grooves = seeds.map((s) => makeGroove(s))

test('the same seed always makes the same groove', () => {
  for (const s of seeds.slice(0, 40)) expect(makeGroove(s)).toEqual(makeGroove(s))
})

test('different seeds make different grooves: no two of three hundred share a pattern', () => {
  const keys = new Set(grooves.map((g) => g.noteBeats.map((b) => b.toFixed(3)).join(',')))
  expect(keys.size).toBe(grooves.length)
})

test('every groove is a valid, playable chart', () => {
  for (const g of grooves) {
    expect(g.cells).toHaveLength(BEATS)
    expect(g.moods).toHaveLength(PHRASES)
    expect(g.moods[0]).toBe('steady')
    expect(g.moods.at(-1)).toBe('finale')
    expect(g.noteBeats.length).toBeGreaterThanOrEqual(NOTE_RANGE[0])
    expect(g.noteBeats.length).toBeLessThanOrEqual(NOTE_RANGE[1])
    expect(g.phraseOf).toHaveLength(g.noteBeats.length)
    // Starts and ends on a pull on the beat.
    expect(g.noteBeats[0]).toBe(0)
    expect(g.noteBeats.at(-1)).toBe(BEATS - 1)
    for (let i = 1; i < g.noteBeats.length; i++) {
      // In order, and never closer than a third of a beat.
      expect(g.noteBeats[i] - g.noteBeats[i - 1]).toBeGreaterThanOrEqual(1 / 3 - 1e-9)
      expect(g.phraseOf[i]).toBeGreaterThanOrEqual(g.phraseOf[i - 1])
    }
    // Never three rests in a row, at most three quick pairs in a row, a few triplets and never two together.
    expect(g.cells.join('')).not.toMatch(/RRR/)
    expect(g.cells.join('')).not.toMatch(/EEEE/)
    expect(g.cells.filter((c) => c === 'T').length).toBeLessThanOrEqual(MAX_TRIPLETS)
    expect(g.cells.join('')).not.toMatch(/TT/)
  }
})

test('the pattern really varies in rhythm, not just in order: rests, off-beats, quick pairs and runs all turn up', () => {
  const has = (cell: string) => grooves.filter((g) => g.cells.includes(cell as never)).length / grooves.length
  expect(has('R')).toBeGreaterThan(0.95)
  expect(has('S')).toBeGreaterThan(0.6)
  expect(has('E')).toBeGreaterThan(0.95)
  expect(has('T')).toBeGreaterThan(0.2)
  // The phrases differ from run to run: the two middle ones are drawn, never the same two in a row.
  const middles = new Set(grooves.map((g) => g.moods.slice(1, 3).join('>')))
  expect(middles.size).toBeGreaterThanOrEqual(6)
  for (const g of grooves) expect(g.moods[1]).not.toBe(g.moods[2])
})

test('a run is long enough to be a song: the pulls fill about eighteen seconds', () => {
  const beatSeconds = 0.56
  for (const g of grooves) {
    const seconds = g.noteBeats.at(-1)! * beatSeconds
    expect(seconds).toBeGreaterThan(16)
    expect(seconds).toBeLessThan(20)
  }
})

test('the groove can be read: a label with its id, number of pulls and phrase shape', () => {
  const g = makeGroove(12345)
  expect(describe(g)).toContain(g.id)
  expect(describe(g)).toContain(String(g.noteBeats.length))
  expect(describe(g)).toContain('finale')
})

test('the finale is the busiest phrase on average', () => {
  const density = (phrase: number) =>
    grooves.reduce((a, g) => a + g.phraseOf.filter((p) => p === phrase).length, 0) / grooves.length
  expect(density(3)).toBeGreaterThan(density(0))
})
