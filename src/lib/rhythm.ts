/**
 * The rhythm mechanic for the pull, as rules with no rendering or audio in them, so it can be tested and
 * simulated. Notes come down the rope toward the gloves; pressing on the beat pulls well. How well the whole
 * run was timed (the Groove score G, 0..1) sets the odds of each rarity. A perfect run gives the BEST chance
 * of the top rarity, never a guarantee.
 *
 * TEMPORARY: the tiers, their weights and the item names below are placeholders to be tuned with Don. Nothing
 * here decides a story, a prize, a failure rule, noise or an owner.
 *
 * Times are seconds from the first main beat (negative during the count-in).
 */

export type Hand = 'L' | 'R'
export type Judgement = 'perfect' | 'good' | 'late' | 'miss'
export type Mode = 'one' | 'two'
export type Pattern = 'steady' | 'varied'

export type Note = {
  id: number
  beat: number
  time: number
  hand: Hand
  kind: 'tap' | 'hold'
  /** Seconds a hold lasts; 0 for a tap. */
  length: number
  /** The last phrase counts double, so a run is never settled before its end. */
  weight: number
  phrase: number
}

export type Chart = {
  bpm: number
  beatSeconds: number
  /** The hen's count-in tugs, before the first note. */
  countIn: number[]
  notes: Note[]
  /** Time the last note ends. */
  end: number
  beats: number
  totalWeight: number
}

/** Seconds either side of a note. TEMPORARY: to be tuned by playtesting. */
export const WINDOWS = { perfect: 0.045, good: 0.095, late: 0.15 }
export const POINTS: Record<Judgement, number> = { perfect: 1, good: 0.6, late: 0.25, miss: 0 }
/** A press with no note near it: costs a stack and a little score, so mashing does not pay. */
export const STRAY_PENALTY = 0.25
export const MAX_STACKS = 8
/** Releasing a hold this much before its end (seconds) cuts the note down to a Late. */
export const HOLD_SLACK = 0.22

// --- chart ---------------------------------------------------------------------------------------------

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Spec = [beat: number, hold?: number]

/** Four phrases of about 20 beats. `varied` adds syncopation, quick pairs and holds (heaves). */
const PHRASES: Record<Pattern, Spec[][]> = {
  steady: [
    [[0], [1], [2], [3], [4], [5]],
    [[6], [7], [8], [9], [10], [11]],
    [[12], [13], [14], [15]],
    [[16], [17], [18], [19]],
  ],
  varied: [
    [[0], [1], [2], [3], [4], [5]],
    [[6], [7], [7.5], [8.5], [9], [10, 1], [11.5]],
    [[12], [12.5], [13], [13.5], [14], [14.5], [15]],
    [[16], [17], [18, 1], [19.5]],
  ],
}

export function makeChart(opts: { bpm?: number; pattern?: Pattern; seed?: number } = {}): Chart {
  const bpm = opts.bpm ?? 96
  const beatSeconds = 60 / bpm
  const pattern = opts.pattern ?? 'varied'
  const notes: Note[] = []
  let hand: Hand = 'L'
  PHRASES[pattern].forEach((phrase, p) => {
    for (const [beat, hold] of phrase) {
      notes.push({
        id: notes.length,
        beat,
        time: beat * beatSeconds,
        hand,
        kind: hold ? 'hold' : 'tap',
        length: hold ? hold * beatSeconds : 0,
        weight: p === 3 ? 2 : 1,
        phrase: p,
      })
      hand = hand === 'L' ? 'R' : 'L'
    }
  })
  const countIn = [-4, -3, -2, -1].map((b) => b * beatSeconds)
  const last = notes.at(-1)!
  return {
    bpm,
    beatSeconds,
    countIn,
    notes,
    end: last.time + last.length,
    beats: Math.ceil(last.beat + 1),
    totalWeight: notes.reduce((sum, n) => sum + n.weight, 0),
  }
}

/**
 * A chart on someone else's timeline (the rooftop scene's own seconds): notes at the given times. Everything else
 * (windows, scoring, odds) works unchanged. Hands alternate for the animation's sake; with one button they are
 * not an input. The last two notes count double. TEMPORARY layout, not a final pattern.
 */
export function chartFromTimes(opts: {
  times: number[]
  beatSeconds: number
  countIn: number[]
  /** Phrase (0..3) of each note; the last phrase counts double. Default: two halves, last two notes double. */
  phrases?: number[]
  doublePhrase?: number
}): Chart {
  const { times, beatSeconds, countIn } = opts
  const n = times.length
  const notes: Note[] = times.map((time, i) => {
    const phrase = opts.phrases ? opts.phrases[i] : i < n / 2 ? 0 : 1
    const double = opts.phrases ? phrase === (opts.doublePhrase ?? 3) : i >= n - 2
    return { id: i, beat: i, time, hand: i % 2 ? 'R' : 'L', kind: 'tap', length: 0, weight: double ? 2 : 1, phrase }
  })
  return {
    bpm: 60 / beatSeconds,
    beatSeconds,
    countIn,
    notes,
    end: times.at(-1) ?? 0,
    beats: n,
    totalWeight: notes.reduce((sum, x) => sum + x.weight, 0),
  }
}

// --- the run ----------------------------------------------------------------------------------------------

export type Outcome = {
  note: Note | null
  judgement: Judgement
  /** Press time minus note time, in seconds: negative is early. */
  error: number
  stray: boolean
  /** A miss the phrase's free pass forgave. */
  shielded: boolean
  /** Released a hold too early. */
  letGo: boolean
  time: number
}

type NoteState = { judged: boolean; points: number; judgement: Judgement | null; holdHand: Hand | null }

export class Session {
  readonly state: NoteState[]
  stacks = 0
  best = 0
  strays = 0
  readonly counts: Record<Judgement, number> = { perfect: 0, good: 0, late: 0, miss: 0 }
  readonly log: Outcome[] = []
  private shield = [true, true, true, true]
  private holding: Record<Hand, Note | null> = { L: null, R: null }

  constructor(
    readonly chart: Chart,
    readonly mode: Mode,
  ) {
    this.state = chart.notes.map(() => ({ judged: false, points: 0, judgement: null, holdHand: null }))
  }

  private record(outcome: Outcome) {
    this.log.push(outcome)
    return outcome
  }

  private bump(judgement: Judgement, shielded: boolean) {
    if (judgement === 'perfect' || judgement === 'good') this.stacks = Math.min(MAX_STACKS, this.stacks + 1)
    else if (judgement === 'miss' && !shielded) this.stacks = Math.max(0, this.stacks - 1)
    this.best = Math.max(this.best, this.stacks)
  }

  /** The player pulled with `hand` (with one button any hand matches) at time `t`. */
  press(hand: Hand, t: number): Outcome {
    let pick: Note | null = null
    let near = Infinity
    for (const note of this.chart.notes) {
      if (this.state[note.id].judged) continue
      const d = Math.abs(t - note.time)
      if (d > WINDOWS.late || d >= near) continue
      if (this.mode === 'two' && note.hand !== hand) continue
      pick = note
      near = d
    }
    if (!pick) {
      this.strays++
      this.stacks = Math.max(0, this.stacks - 1)
      return this.record({
        note: null,
        judgement: 'miss',
        error: 0,
        stray: true,
        shielded: false,
        letGo: false,
        time: t,
      })
    }
    const error = t - pick.time
    const judgement: Judgement = near <= WINDOWS.perfect ? 'perfect' : near <= WINDOWS.good ? 'good' : 'late'
    const s = this.state[pick.id]
    s.judged = true
    s.judgement = judgement
    s.points = POINTS[judgement]
    this.counts[judgement]++
    this.bump(judgement, false)
    if (pick.kind === 'hold') {
      s.holdHand = hand
      this.holding[hand] = pick
    }
    return this.record({ note: pick, judgement, error, stray: false, shielded: false, letGo: false, time: t })
  }

  /** The pull was let go. Only matters for a hold. */
  release(hand: Hand, t: number): Outcome | null {
    const note = this.holding[hand]
    if (!note) return null
    this.holding[hand] = null
    if (t >= note.time + note.length - HOLD_SLACK) return null
    const s = this.state[note.id]
    s.points = Math.min(s.points, POINTS.late)
    return this.record({
      note,
      judgement: s.judgement ?? 'late',
      error: 0,
      stray: false,
      shielded: false,
      letGo: true,
      time: t,
    })
  }

  /** Notes nobody pulled for are misses once their window has passed. Call every frame. */
  update(t: number): Outcome[] {
    const out: Outcome[] = []
    for (const note of this.chart.notes) {
      const s = this.state[note.id]
      if (s.judged || t <= note.time + WINDOWS.late) continue
      s.judged = true
      s.judgement = 'miss'
      this.counts.miss++
      // One free miss per phrase: the stack is kept and the note still scores a little.
      const shielded = this.shield[note.phrase]
      if (shielded) {
        this.shield[note.phrase] = false
        s.points = POINTS.late
      }
      this.bump('miss', shielded)
      out.push(this.record({ note, judgement: 'miss', error: 0, stray: false, shielded, letGo: false, time: t }))
    }
    // A hold still being held at its end is simply done.
    for (const hand of ['L', 'R'] as const) {
      const held = this.holding[hand]
      if (held && t > held.time + held.length) this.holding[hand] = null
    }
    return out
  }

  /** Groove score so far or at the end: 0..1. */
  get groove(): number {
    const judged = this.chart.notes.filter((n) => this.state[n.id].judged)
    const weight = judged.reduce((sum, n) => sum + n.weight, 0)
    if (weight === 0) return 0
    const points = judged.reduce((sum, n) => sum + this.state[n.id].points * n.weight, 0)
    return Math.min(1, Math.max(0, (points - this.strays * STRAY_PENALTY) / weight))
  }

  /** The final score over the whole chart. */
  result() {
    const points = this.chart.notes.reduce((sum, n) => sum + this.state[n.id].points * n.weight, 0)
    const G = Math.min(1, Math.max(0, (points - this.strays * STRAY_PENALTY) / this.chart.totalWeight))
    const flawless = this.counts.perfect === this.chart.notes.length && this.strays === 0
    return { G, flawless, counts: { ...this.counts }, strays: this.strays, bestStacks: this.best }
  }

  get done() {
    return this.chart.notes.every((n) => this.state[n.id].judged)
  }
}

// --- rarity: placeholders to be tuned ------------------------------------------------------------------

export type Tier = { name: string; base: number; k: number; pool: string[] }

/**
 * Scores below this count as the bottom of the scale for the odds: nobody who plays at all scores near 0
 * (the free passes and Late hits keep a run above it), so the odds would hardly move. It is a scale, not a
 * floor: no tier is guaranteed or ruled out by it. TEMPORARY.
 */
export const GROOVE_FLOOR = 0.4

/**
 * How the four tiers grow or shrink with the score: `base` is the weight at the bottom of the scale and `k` how fast it
 * changes with the score. Tuned with the bots (see docs/2026-12-20-flow-integration.md): a casual player mostly gets
 * Common (about 57%) and Legendary stays rare (about 3%); an average player gets Legendary about 1 time in 11; a perfect
 * run gets it about 1 time in 5. No tier is ever ruled out.
 */
export const TIER_CURVE = [
  { name: 'Common', base: 50, k: -2.32 },
  { name: 'Rare', base: 12.4, k: -0.41 },
  { name: 'Epic', base: 3.25, k: 0.93 },
  { name: 'Legendary', base: 0.47, k: 2.46 },
]

/** Placeholder pools for the lab; the game builds the real ones from the drawn house (lib/houseLoot.ts). */
export const DEFAULT_TIERS: Tier[] = TIER_CURVE.map((t, i) => ({
  ...t,
  pool: [['Placeholder C1', 'Placeholder C2', 'Placeholder C3'], ['Placeholder R1', 'Placeholder R2'], ['Placeholder E1', 'Placeholder E2'], ['Placeholder L1']][i],
}))

/** Chance of each tier at score G. Continuous, no thresholds, no floor: every tier stays possible. */
export function tierOdds(
  G: number,
  tiers: Tier[] = DEFAULT_TIERS,
  flawless = false,
  flawlessBonus = 1,
  floor = GROOVE_FLOOR,
): number[] {
  const x = Math.min(1, Math.max(0, (G - floor) / (1 - floor)))
  const raw = tiers.map((t, i) => {
    const top = i >= tiers.length - 2
    return t.base * Math.exp(t.k * x) * (flawless && top ? flawlessBonus : 1)
  })
  const sum = raw.reduce((a, b) => a + b, 0)
  return raw.map((w) => w / sum)
}

/** The tier, from one random number in [0, 1). */
export function drawTier(odds: number[], r: number): number {
  let acc = 0
  for (let i = 0; i < odds.length; i++) {
    acc += odds[i]
    if (r < acc) return i
  }
  return odds.length - 1
}

/** The hen picks at random from the house pool of that tier; an empty tier falls to the nearest below. */
export function drawItem(tiers: Tier[], tier: number, r: number): { tier: number; item: string } {
  let t = tier
  while (t > 0 && tiers[t].pool.length === 0) t--
  const pool = tiers[t].pool
  return { tier: t, item: pool.length ? pool[Math.min(pool.length - 1, Math.floor(r * pool.length))] : '(empty pool)' }
}

// --- bots, for tuning without people ----------------------------------------------------------------------

export type Skill = { name: string; jitter: number; bias: number; slip: number }
/** jitter: standard deviation of timing in seconds. bias: habitually late (+) or early (-). slip: chance to miss. */
export const SKILLS: Skill[] = [
  { name: 'Casual', jitter: 0.07, bias: 0.02, slip: 0.15 },
  { name: 'Average', jitter: 0.045, bias: 0.01, slip: 0.06 },
  { name: 'Skilled', jitter: 0.028, bias: 0, slip: 0.02 },
  { name: 'Perfect', jitter: 0.012, bias: 0, slip: 0 },
]

function gaussian(r: () => number) {
  return Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r())
}

export type Press = { t: number; hand: Hand; kind: 'press' | 'release' }

/** What a player of this skill would press, in time order. */
export function botPresses(chart: Chart, skill: Skill, r: () => number): Press[] {
  const out: Press[] = []
  for (const note of chart.notes) {
    if (r() < skill.slip) continue
    const t = note.time + skill.bias + gaussian(r) * skill.jitter
    out.push({ t, hand: note.hand, kind: 'press' })
    if (note.kind === 'hold')
      out.push({ t: note.time + note.length + gaussian(r) * 0.04, hand: note.hand, kind: 'release' })
  }
  return out.sort((a, b) => a.t - b.t)
}

export function playBot(chart: Chart, mode: Mode, skill: Skill, r: () => number) {
  const session = new Session(chart, mode)
  for (const p of botPresses(chart, skill, r)) {
    session.update(p.t)
    if (p.kind === 'press') session.press(p.hand, p.t)
    else session.release(p.hand, p.t)
  }
  session.update(chart.end + 1)
  return session.result()
}

/** How often each tier comes up for a given skill, over `runs` simulated plays. */
export function simulate(
  chart: Chart,
  mode: Mode,
  skill: Skill,
  tiers: Tier[],
  flawlessBonus: number,
  runs: number,
  seed = 1,
) {
  const r = mulberry32(seed)
  const tally = tiers.map(() => 0)
  let sumG = 0
  let flawless = 0
  for (let i = 0; i < runs; i++) {
    const res = playBot(chart, mode, skill, r)
    sumG += res.G
    if (res.flawless) flawless++
    tally[drawTier(tierOdds(res.G, tiers, res.flawless, flawlessBonus), r())]++
  }
  return { meanG: sumG / runs, flawlessRate: flawless / runs, share: tally.map((n) => n / runs) }
}
