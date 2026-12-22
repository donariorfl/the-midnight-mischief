import {
  chartFromTimes,
  type Chart,
  DEFAULT_TIERS,
  drawItem,
  drawTier,
  type Judgement,
  type Outcome,
  Session,
  type Tier,
  tierOdds,
  WINDOWS,
} from '../lib/rhythm'
import type { Clock } from '../rhythm/clock'
import type { RooftopHost, SceneStroke } from './contract'
import { BEATS, describe, type Groove, makeGroove } from './groove'
import { nextStrain, STRAIN } from './strain'
import { sceneTimeAt, type TimelineSpec } from './timeline'

/**
 * The one-button rhythm game on the rooftop scene. A fresh groove (pattern) is made from a new seed on every run.
 * It owns the clock, turns it into the scene's frames, judges presses with the rules in src/lib/rhythm.ts, tracks
 * the rope's strain, and ends the run in one of two ways: the hen is pulled up (a result, from the odds) or the
 * strain fills and the hen slips (a failure: no reward, retry). It never edits the scene.
 *
 * TEMPORARY, not decided: the length, the pattern building blocks, the strain numbers, the ready gate (off by
 * default), the odds and the item names. The rarity odds are untouched: a perfect run gives the best chance, never a
 * guarantee.
 */

export type Sound = {
  click(at: number, kind: 'count' | 'bar' | 'beat'): void
  note(at: number): void
  hit(judgement: Judgement): void
}

export type GameOptions = {
  host: RooftopHost
  /** The base clock: the audio clock if there is audio, else a timer. Pausing it freezes the whole game. */
  clock: Clock
  sound?: Sound | null
  /** `none` runs on by itself; `press` holds the scene still before the count-in until the first press (NOT decided). */
  readyGate?: 'none' | 'press'
  /** Input latency in seconds, taken off every press. */
  latency?: number
  tiers?: Tier[]
  flawlessBonus?: number
  /** For the odds draw only. */
  rand?: () => number
  /** The groove's seed. Leave it out for a fresh one every run; pass one to replay a groove (tests). */
  seed?: number
  /** Presses this soon after `start()` are the one that deployed: ignored. */
  deployGuard?: number
  /** Seconds of readiness after a pause before the clock carries on (0 to resume at once). */
  resumeGrace?: number
  onFrame?: (game: RooftopGame) => void
  /** The result is worked out (before the scene's reveal has played): a chance to load the won item. */
  onDrawn?: (result: GameResult) => void
  onResult?: (result: GameResult) => void
  onFail?: (fail: GameFailure) => void
}

export type GameResult = {
  G: number
  flawless: boolean
  counts: Record<Judgement, number>
  strays: number
  bestStacks: number
  tier: number
  tierName: string
  item: string
  odds: number[]
  grooveId: string
}

/** Explicitly no reward: only what happened. */
export type GameFailure = {
  grooveId: string
  seed: number
  /** How many pulls had been judged when the hen slipped, and of how many. */
  judged: number
  of: number
  counts: Record<Judgement, number>
}

export type Phase = 'ready' | 'running' | 'done' | 'failed'

/** A stroke is never closer than this to the one before it (quick runs are rare and the scene limits their overlap). */
const MIN_GAP = 0.16
/** Seconds the hen takes to sink back when it slips. */
const SLIP_SECONDS = 2.4
/** Seconds after the prize is drawn before the hen is shown (and the most it waits for the prize model to load). */
const REVEAL_PAUSE = 0.7
const REVEAL_PAUSE_MAX = 2.5
const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

export class RooftopGame {
  readonly chart: Chart
  readonly session: Session
  readonly groove: Groove
  readonly label: string
  phase: Phase = 'ready'
  result: GameResult | null = null
  failure: GameFailure | null = null
  gated = false
  resuming = false
  /** The rope's strain, 0..1. Full means the hen slips. */
  strain = 0
  /** How much of the right side a panel covers (see SceneFrame.inset); the host sets it. */
  inset = 0

  private startedAt = 0
  private holdFrom: number | null = null
  private holdTotal = 0
  private gateAt: number
  private gateReleased = false
  private strokes: SceneStroke[] = []
  private distances: number[]
  private lengths: number[]
  private lastStart = -Infinity
  private beatPtr = 0
  private notePtr = 0
  private lookahead = 0.18
  /** Every beat on the grid in game time: four count-in beats (index -4..-1), then each beat of the groove. */
  private beats: { ts: number; n: number }[]
  /** Beat times of the grid only (for drawing). */
  readonly grid: number[]
  private spec: TimelineSpec
  private resultAnnounced = false
  /** Game time at which the scene started waiting for the prize (just before its own reveal), or null. */
  private stallFrom: number | null = null
  /** Game time spent waiting so far: taken out of what the scene sees, so it carries on without a jump. */
  private stallTotal = 0
  private drawnAt = 0
  private resumeTimer: ReturnType<typeof setTimeout> | undefined
  private failAt = { clock: 0, g: 0, scene: 0, speed: 0 }
  private tiers: Tier[]
  private rand: () => number
  private latency: number
  private flawlessBonus: number
  private guard: number
  private grace: number
  /** Last outcomes, newest last, for feedback drawing. */
  readonly flashes: { outcome: Outcome; clock: number }[] = []

  constructor(private opts: GameOptions) {
    const { signals, wait } = opts.host.timing
    const b = signals[1] - signals[0]
    const seed = opts.seed ?? Math.floor(Math.random() * 4294967296)
    this.groove = makeGroove(seed)
    this.label = describe(this.groove)
    const times = this.groove.noteBeats.map((beat) => wait + beat * b)
    // The count-in is the scene's own two tugs, with two earlier ones to make four.
    const countIn = [signals[0] - 2 * b, signals[0] - b, signals[0], signals[1]]
    this.chart = chartFromTimes({ times, beatSeconds: b, countIn, phrases: this.groove.phraseOf })
    this.session = new Session(this.chart, 'one')
    this.grid = Array.from({ length: BEATS }, (_, k) => wait + k * b)
    this.beats = [...countIn.map((ts, i) => ({ ts, n: i - 4 })), ...this.grid.map((ts, n) => ({ ts, n }))]
    this.gateAt = signals[0] - 2 * b - 0.4
    this.spec = {
      wait,
      revealAt: 13.1,
      lastNote: this.chart.end,
      // Where the scene's own design puts its tenth and last pull.
      lastNoteScene: wait + 9 * b,
      ramp: 6,
    }
    // Each pull's share of the climb: nearly equal, a little uneven, adding up to exactly 1.
    const raw = times.map((_, i) => 1 + 0.15 * Math.cos(i * 1.7))
    const total = raw.reduce((a, x) => a + x, 0)
    this.distances = raw.map((x) => x / total)
    this.lengths = times.map((t, i) => {
      const gap = i + 1 < times.length ? times[i + 1] - t : b
      return Math.min(0.43, Math.max(0.18, gap * 0.8))
    })
    this.tiers = opts.tiers ?? DEFAULT_TIERS
    this.rand = opts.rand ?? Math.random
    this.latency = opts.latency ?? 0
    this.flawlessBonus = opts.flawlessBonus ?? 1
    this.guard = opts.deployGuard ?? 0.25
    this.grace = opts.resumeGrace ?? 1.2
  }

  get paused(): boolean {
    return this.opts.clock.paused
  }

  /** The continuous gameplay clock: runs on through holds, stops when paused. Strokes are on it. */
  get clock(): number {
    return this.opts.clock.now() - this.startedAt
  }

  /** The clock minus time spent holding at the gate: where we are in the groove. Pulses and judging use it. */
  get gameTime(): number {
    const now = this.opts.clock.now()
    const held = this.holdFrom === null ? this.holdTotal : this.holdTotal + (now - this.holdFrom)
    return now - this.startedAt - held
  }

  /** The scene's timeline position: waits through the body of the haul, then plays the reveal in real time. Never jumps. */
  get sceneTime(): number {
    const g = this.gameTime
    if (this.phase === 'failed') {
      // Stops where it was, easing out: it never goes on into the reveal.
      const k = 4
      const dt = g - this.failAt.g
      return this.failAt.scene + (this.failAt.speed * (1 - Math.exp(-k * dt))) / k
    }
    return sceneTimeAt(this.sceneG(g), this.spec)
  }

  /** Game time as the scene sees it: it stands still at the stall, and carries on from there once released. */
  private sceneG(g: number): number {
    return (this.stallFrom ?? g) - this.stallTotal
  }

  /** The hen is kept out of sight from the first pull until its prize is known, so it comes out holding it. */
  get concealed(): boolean {
    return this.phase === 'running' || (this.phase === 'done' && this.stallFrom !== null) || this.phase === 'failed'
  }

  /** 0 while the hen is up, 1 once it has sunk back after a slip. */
  get slip(): number {
    return this.phase === 'failed' ? smooth((this.clock - this.failAt.clock) / SLIP_SECONDS) : 0
  }

  start(): void {
    this.opts.host.setFrame({ sceneTime: 0, clock: 0, strokes: [], conceal: true })
    this.startedAt = this.opts.clock.now()
    this.phase = 'running'
    this.strokes = []
    this.lastStart = -Infinity
    this.beatPtr = 0
    this.notePtr = 0
    this.resultAnnounced = false
    this.gateReleased = this.opts.readyGate !== 'press'
  }

  pause() {
    // Pausing again during the readiness beat just cancels it.
    clearTimeout(this.resumeTimer)
    this.resuming = false
    this.opts.clock.pause()
  }

  /** The clock carries on from the very same moment, after a short beat so nobody is caught unready. */
  resume() {
    if (this.resuming || !this.opts.clock.paused) return
    if (this.grace <= 0) {
      this.opts.clock.resume()
      return
    }
    this.resuming = true
    this.resumeTimer = setTimeout(() => {
      this.resuming = false
      this.opts.clock.resume()
    }, this.grace * 1000)
  }

  /** Each frame: judge, send the frame to the scene, feed the sound, and finish when it is over. */
  tick(): void {
    if (this.phase === 'ready') return
    const clock = this.clock
    if (this.phase === 'running') {
      if (!this.gateReleased && this.holdFrom === null && this.gameTime >= this.gateAt) {
        this.holdFrom = this.opts.clock.now()
        this.gated = true
      }
      const g = this.gameTime
      for (const out of this.session.update(g - this.latency)) this.miss(out, clock)
      if (this.phase === 'running') {
        this.schedule(g)
        if (this.session.done && g > this.chart.end + 0.9) this.settle()
        // When the scene reaches its own reveal it waits there: the prize is not known until the last pull is judged.
        if (this.phase === 'running' && this.stallFrom === null && sceneTimeAt(g - this.stallTotal, this.spec) >= this.spec.revealAt) this.stallFrom = g
      }
    } else if (this.phase === 'done') this.releaseStall()
    const t = Math.min(this.sceneTime, this.opts.host.timing.end)
    this.opts.host.setFrame({ sceneTime: t, clock, strokes: this.frameStrokes(), strain: this.strain, conceal: this.concealed, inset: this.inset })
    if (this.result && !this.resultAnnounced && t >= this.opts.host.timing.finish) {
      this.resultAnnounced = true
      this.opts.onResult?.(this.result)
    }
    this.opts.onFrame?.(this)
  }

  /** After a slip the hen sinks back: every stroke's share of the climb shrinks together, smoothly, to nothing. */
  private frameStrokes(): SceneStroke[] {
    if (this.phase !== 'failed') return this.strokes
    const keep = 1 - this.slip
    return this.strokes.map((s) => ({ ...s, distance: s.distance * keep }))
  }

  /** The one button went down (Space, Enter or a click, all equal). */
  press(): Outcome | null {
    if (this.phase !== 'running' || this.resuming || this.opts.clock.paused) return null
    const now = this.opts.clock.now()
    if (now - this.startedAt < this.guard) return null
    if (this.gated && !this.gateReleased) {
      // The ready press: it only lets the count-in begin and is not judged.
      this.gateReleased = true
      if (this.holdFrom !== null) {
        this.holdTotal += now - this.holdFrom
        this.holdFrom = null
      }
      this.gated = false
      return null
    }
    const g = this.gameTime
    // Nothing is judged before the count-in has begun, or before the first note is near.
    if (g < this.chart.notes[0].time - WINDOWS.late - 0.25) return null
    const out = this.session.press('L', g - this.latency)
    this.opts.sound?.hit(out.judgement)
    this.flashes.push({ outcome: out, clock: this.clock })
    if (out.note) this.stroke(out.note.id, this.clock, out.judgement)
    this.judged(out, g)
    return out
  }

  /** The one button came up. There are no holds in this groove, so this only settles the session. */
  release(): void {
    if (this.phase !== 'running') return
    this.session.release('L', this.gameTime - this.latency)
  }

  private miss(out: Outcome, clock: number) {
    this.flashes.push({ outcome: out, clock })
    this.opts.sound?.hit('miss')
    // A missed note still makes its stroke (slack, not skipped): while the hen is not lost the climb is the same.
    if (out.note) this.stroke(out.note.id, clock, 'miss')
    this.judged(out, this.gameTime)
  }

  /** Every outcome moves the strain; when it is full the hen slips. */
  private judged(out: Outcome, g: number) {
    if (this.phase !== 'running') return
    const n = this.chart.notes.length
    const committed = g >= this.chart.notes[n - STRAIN.safeLast].time
    this.strain = nextStrain(this.strain, out, committed)
    if (this.strain >= STRAIN.lose) this.fail()
  }

  private fail() {
    const g = this.gameTime
    const speed = (this.sceneTime - sceneTimeAt(this.sceneG(g - 0.05), this.spec)) / 0.05
    this.failAt = { clock: this.clock, g, scene: sceneTimeAt(this.sceneG(g), this.spec), speed }
    this.phase = 'failed'
    this.strain = 1
    this.failure = {
      grooveId: this.groove.id,
      seed: this.groove.seed,
      judged: this.session.state.filter((s) => s.judged).length,
      of: this.chart.notes.length,
      counts: { ...this.session.counts },
    }
    this.opts.onFail?.(this.failure)
  }

  private stroke(index: number, start: number, quality: Judgement) {
    // Never closer than MIN_GAP to the previous stroke, and in order, so the scene sees a clean history.
    const at = Math.max(start, this.lastStart + MIN_GAP)
    this.lastStart = at
    this.strokes.push({
      start: at,
      distance: this.distances[index],
      length: this.lengths[index],
      hand: index % 2 ? 'R' : 'L',
      quality,
    })
  }

  /** Beats go to the sound a little ahead of time, on the base clock. Held at the gate, nothing new is scheduled. */
  private schedule(g: number) {
    const sound = this.opts.sound
    if (!sound) return
    const ahead = g + this.lookahead
    while (this.beatPtr < this.beats.length && this.beats[this.beatPtr].ts <= ahead) {
      const { ts, n } = this.beats[this.beatPtr++]
      // Game time to base-clock time: now, plus the difference.
      const at = this.opts.clock.now() + (ts - g)
      if (n < 0) sound.click(at, 'count')
    }
    while (this.notePtr < this.chart.notes.length && this.chart.notes[this.notePtr].time <= ahead) {
      const ts = this.chart.notes[this.notePtr++].time
      sound.note(this.opts.clock.now() + (ts - g))
    }
  }

  /** The run is over and won: the result is worked out now and announced when the scene's own reveal has played. */
  private settle() {
    this.phase = 'done'
    const res = this.session.result()
    const odds = tierOdds(res.G, this.tiers, res.flawless, this.flawlessBonus)
    const drawn = drawItem(this.tiers, drawTier(odds, this.rand()), this.rand())
    this.result = {
      G: res.G,
      flawless: res.flawless,
      counts: res.counts,
      strays: res.strays,
      bestStacks: res.bestStacks,
      tier: drawn.tier,
      tierName: this.tiers[drawn.tier].name,
      item: drawn.item,
      odds,
      grooveId: this.groove.id,
    }
    this.drawnAt = this.gameTime
    this.opts.onDrawn?.(this.result)
  }

  /** A beat after the prize is drawn (longer if its model is still loading) the hen comes out holding it. */
  private releaseStall() {
    if (this.stallFrom === null) return
    const g = this.gameTime
    const waited = g - this.drawnAt
    if (waited < REVEAL_PAUSE || (this.opts.host.lootPending && waited < REVEAL_PAUSE_MAX)) return
    this.stallTotal += g - this.stallFrom
    this.stallFrom = null
  }
}
