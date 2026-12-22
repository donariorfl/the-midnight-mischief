import { mulberry32 } from '../lib/rhythm'

/**
 * A groove: the pattern of pulls for one run. A new one is made from a fresh seed on every deploy, out of a few
 * readable building blocks, so every run feels different and none is unfair:
 *  - a phrase is eight beats, each beat holding one cell;
 *  - a cell is a pull on the beat (B), a rest (R), two quick pulls (E, eighths), a pull between beats (S, syncopation),
 *    or a quick run of three (T, triplet; rare, and only in the busy phrases);
 *  - the first phrase is steady (to learn the groove), the last is the busiest (the finale), the two in between are
 *    drawn from the moods.
 * Guards keep it playable: it starts and ends on a pull on the beat, never rests for three beats, never has more
 * than three quick pairs in a row, has at most three triplets and never two in a row, and no two pulls are closer than a third
 * of a beat.
 *
 * TEMPORARY layout and numbers, to be tuned with Don.
 */

export type Mood = 'steady' | 'syncopated' | 'burst' | 'breather' | 'finale'
export type Cell = 'B' | 'R' | 'E' | 'S' | 'T'

export const BEATS_PER_PHRASE = 8
export const PHRASES = 4
export const BEATS = BEATS_PER_PHRASE * PHRASES
/** Enough to feel like a song, not so long that a second go is a chore. */
export const NOTE_RANGE: [number, number] = [26, 48]
export const MAX_TRIPLETS = 3

/** How likely each cell is within each mood. */
const MOODS: Record<Mood, Record<Cell, number>> = {
  steady: { B: 0.8, R: 0.1, E: 0.1, S: 0, T: 0 },
  syncopated: { B: 0.35, R: 0.2, E: 0.15, S: 0.3, T: 0 },
  burst: { B: 0.3, R: 0.1, E: 0.5, S: 0, T: 0.1 },
  breather: { B: 0.45, R: 0.45, E: 0.1, S: 0, T: 0 },
  finale: { B: 0.3, R: 0.1, E: 0.35, S: 0.15, T: 0.1 },
}
const MIDDLE: Mood[] = ['syncopated', 'burst', 'breather', 'steady']

export type Groove = {
  seed: number
  /** Short id for showing ("7F3A"). */
  id: string
  moods: Mood[]
  /** One cell per beat. */
  cells: Cell[]
  /** The beat position of every pull, in order (fractions of a beat). */
  noteBeats: number[]
  /** Which phrase (0..3) each pull belongs to. */
  phraseOf: number[]
}

function pick<T extends string>(weights: Record<T, number>, r: number): T {
  let acc = 0
  let last = Object.keys(weights)[0] as T
  for (const key of Object.keys(weights) as T[]) {
    acc += weights[key]
    last = key
    if (r < acc) return key
  }
  return last
}

function build(seed: number): Groove {
  const r = mulberry32(seed)
  const moods: Mood[] = ['steady']
  for (let p = 1; p < PHRASES - 1; p++) {
    const options = MIDDLE.filter((m) => m !== moods[p - 1])
    moods.push(options[Math.floor(r() * options.length)])
  }
  moods.push('finale')
  const cells: Cell[] = []
  for (let beat = 0; beat < BEATS; beat++) cells.push(pick(MOODS[moods[Math.floor(beat / BEATS_PER_PHRASE)]], r()))
  cells[0] = 'B'
  cells[BEATS - 1] = 'B'
  let rests = 0
  let pairs = 0
  let triplets = 0
  for (let i = 0; i < BEATS; i++) {
    if (cells[i] === 'T') {
      // Few, and never back to back.
      triplets++
      if (triplets > MAX_TRIPLETS || cells[i - 1] === 'T') cells[i] = 'E'
    }
    rests = cells[i] === 'R' ? rests + 1 : 0
    if (rests >= 3) {
      cells[i] = 'B'
      rests = 0
    }
    pairs = cells[i] === 'E' ? pairs + 1 : 0
    if (pairs > 3) {
      cells[i] = 'B'
      pairs = 0
    }
  }
  const noteBeats: number[] = []
  const phraseOf: number[] = []
  cells.forEach((cell, i) => {
    const phrase = Math.floor(i / BEATS_PER_PHRASE)
    const add = (offset: number) => {
      noteBeats.push(i + offset)
      phraseOf.push(phrase)
    }
    if (cell === 'B') add(0)
    else if (cell === 'E') (add(0), add(0.5))
    else if (cell === 'S') add(0.5)
    else if (cell === 'T') (add(0), add(1 / 3), add(2 / 3))
  })
  return {
    seed,
    id: (seed >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(-4),
    moods,
    cells,
    noteBeats,
    phraseOf,
  }
}

/** The groove for a seed. If a seed gives one that is too sparse or too busy, the next one is used: still deterministic. */
export function makeGroove(seed: number): Groove {
  for (let k = 0; k < 64; k++) {
    const g = build(seed + k * 7919)
    if (g.noteBeats.length >= NOTE_RANGE[0] && g.noteBeats.length <= NOTE_RANGE[1]) return { ...g, seed }
  }
  return { ...build(seed), seed }
}

/** A short, readable description: how many pulls and the shape of the phrases. */
export function describe(g: Groove): string {
  return `Groove ${g.id} · ${g.noteBeats.length} pulls · ${g.moods.join(' → ')}`
}
