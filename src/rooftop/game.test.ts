import audioSource from '../rhythm/audio.ts?raw'
import { expect, test, vi } from 'vitest'
import { TimerClock } from '../rhythm/clock'
import { ndcToPixels, type RooftopHost, type SceneFrame } from './contract'
import { RooftopGame, type GameFailure, type GameResult, type Sound } from './game'
import { BEATS } from './groove'
import { STRAIN } from './strain'

const TIMING = { signals: [8.37, 8.93], wait: 9.52, finish: 15.74, end: 18.35 }

function fakeHost() {
  const frames: SceneFrame[] = []
  const host: RooftopHost = {
    timing: TIMING,
    setFrame: (f) => frames.push(JSON.parse(JSON.stringify(f))),
    getInfo: () => ({ handsScreen: [0, -0.3, 0.5], knotScreen: [0, 0.4, 0.5] }),
  }
  return { host, frames }
}

type Rig = ReturnType<typeof rig>
function rig(
  opts: { seed?: number; gate?: 'none' | 'press'; sound?: Sound | null; latency?: number; grace?: number } = {},
) {
  let real = 1000
  const clock = new TimerClock(() => real)
  const { host, frames } = fakeHost()
  const state = { result: null as GameResult | null, fails: [] as GameFailure[] }
  const game = new RooftopGame({
    host,
    clock,
    seed: opts.seed ?? 4242,
    sound: opts.sound ?? null,
    readyGate: opts.gate ?? 'none',
    latency: opts.latency ?? 0,
    resumeGrace: opts.grace ?? 0,
    rand: () => 0.5,
    onResult: (r) => (state.result = r),
    onFail: (f) => state.fails.push(f),
  })
  return {
    game,
    frames,
    state,
    advance: (s: number) => (real += s),
    /** Runs until the condition holds (or the time is up). */
    until(cond: (g: RooftopGame) => boolean, max = 60, dt = 1 / 120) {
      for (let i = 0; i < max / dt && !cond(game); i++) {
        real += dt
        game.tick()
      }
    },
    run(seconds: number, each?: (g: RooftopGame) => void, dt = 1 / 120) {
      for (let i = 0; i < seconds / dt; i++) {
        real += dt
        game.tick()
        each?.(game)
      }
    },
  }
}

/** A player pressing `offset` seconds after each note, once per note (skipping the given note numbers). */
function player(offset: number, skip: (i: number) => boolean = () => false) {
  const pressed = new Set<number>()
  return (g: RooftopGame) => {
    for (const n of g.chart.notes) {
      if (pressed.has(n.id) || g.gameTime < n.time + offset) continue
      pressed.add(n.id)
      if (!skip(n.id)) g.press()
    }
  }
}
const sum = (frame: SceneFrame) => frame.strokes.reduce((a, s) => a + s.distance, 0)
const SEEDS = [4242, 99, 123456, 7, 31337, 2024, 555, 808]

test("the chart is the groove: its pulls at the groove's beats, the first where the scene's strokes begin, 4 count-in beats", () => {
  const r = rig()
  const { chart, groove } = r.game
  expect(chart.notes).toHaveLength(groove.noteBeats.length)
  expect(chart.notes[0].time).toBeCloseTo(TIMING.wait)
  expect(chart.countIn.slice(2)).toEqual(TIMING.signals)
  const b = TIMING.signals[1] - TIMING.signals[0]
  chart.notes.forEach((n, i) => expect(n.time).toBeCloseTo(TIMING.wait + groove.noteBeats[i] * b, 9))
  expect(chart.end - chart.notes[0].time).toBeGreaterThan(16)
  expect(r.game.label).toContain(groove.id)
})

test('a new run gets a new groove unless a seed is given: two runs differ, the same seed repeats', () => {
  const make = (seed?: number) => {
    const { host } = fakeHost()
    return new RooftopGame({ host, clock: new TimerClock(() => 0), seed })
  }
  const keys = new Set(Array.from({ length: 30 }, () => make().groove.noteBeats.join(',')))
  expect(keys.size).toBe(30)
  expect(make(5).groove.noteBeats).toEqual(make(5).groove.noteBeats)
  expect(make(5).groove.noteBeats).not.toEqual(make(6).groove.noteBeats)
})

test('every frame is valid and complete, and neither clock goes back or jumps', () => {
  const r = rig()
  r.game.start()
  r.run(30, player(0))
  let last = r.frames[0]
  for (const f of r.frames) {
    expect(f.sceneTime).toBeGreaterThanOrEqual(last.sceneTime)
    expect(f.clock).toBeGreaterThanOrEqual(last.clock)
    expect(f.sceneTime - last.sceneTime).toBeLessThan(0.02)
    expect(f.clock - last.clock).toBeLessThan(0.02)
    expect(f.strokes.length).toBeGreaterThanOrEqual(last.strokes.length)
    for (const s of f.strokes) {
      expect(Number.isFinite(s.start)).toBe(true)
      expect(s.length).toBeGreaterThan(0)
      expect(s.distance).toBeGreaterThan(0)
      expect(['L', 'R']).toContain(s.hand)
      expect(['perfect', 'good', 'late', 'miss']).toContain(s.quality)
    }
    last = f
  }
  expect(r.frames.at(-1)!.sceneTime).toBeLessThanOrEqual(TIMING.end)
})

test('for any groove, a perfect player wins with a stroke for every pull, alternating hands, adding up to the whole climb', () => {
  for (const seed of SEEDS) {
    const r = rig({ seed })
    r.game.start()
    r.run(34, player(0.003))
    const strokes = r.frames.at(-1)!.strokes
    expect(strokes).toHaveLength(r.game.chart.notes.length)
    expect(strokes.every((s) => s.quality === 'perfect')).toBe(true)
    strokes.forEach((s, i) => expect(s.hand).toBe(i % 2 ? 'R' : 'L'))
    expect(sum(r.frames.at(-1)!)).toBeCloseTo(1, 9)
    expect(r.state.result?.G).toBe(1)
    expect(r.state.result?.flawless).toBe(true)
    expect(r.state.fails).toHaveLength(0)
  }
})

test('the scene waits through the body of the haul and reaches its reveal only for the last pulls', () => {
  const r = rig()
  r.game.start()
  r.run(34, player(0.003))
  const at = (g: number) => r.frames.find((f) => f.clock >= g)!.sceneTime
  const chart = r.game.chart
  expect(at(TIMING.wait + 3)).toBeLessThan(TIMING.wait + 0.5)
  const lastTime = chart.end
  expect(at(lastTime - 4)).toBeLessThan(13.1)
  // At the last pull the scene stands at the start of its reveal: the prize is not known yet.
  expect(at(lastTime)).toBeCloseTo(13.1, 1)
  expect(r.frames.at(-1)!.sceneTime).toBeCloseTo(TIMING.end, 1)
})

test('the scene waits for the prize, the hen stays hidden until then, and the reveal then carries on without a jump', () => {
  const r = rig()
  r.game.start()
  r.run(34, player(0.003))
  const drawn = r.frames.findIndex((_, i) => r.state.result && r.frames[i].clock >= 0 && i > 0 && r.frames[i].conceal === false)
  expect(drawn).toBeGreaterThan(0)
  // Hidden from the first frame of the haul to the beat after the draw; shown for every frame after.
  expect(r.frames.slice(0, drawn).every((f) => f.conceal === true)).toBe(true)
  expect(r.frames.slice(drawn).every((f) => f.conceal === false)).toBe(true)
  // The scene stood still at its reveal while the hen was hidden, and the reveal itself plays only in view.
  const stood = r.frames.slice(0, drawn).filter((f) => f.sceneTime >= 13.09)
  expect(stood.length).toBeGreaterThan(60)
  expect(Math.max(...r.frames.slice(0, drawn).map((f) => f.sceneTime))).toBeLessThan(13.15)
  expect(r.frames[drawn].sceneTime).toBeLessThan(13.3)
  // And the scene never goes back or jumps, across the pause.
  for (let i = 1; i < r.frames.length; i++) {
    expect(r.frames[i].sceneTime).toBeGreaterThanOrEqual(r.frames[i - 1].sceneTime)
    expect(r.frames[i].sceneTime - r.frames[i - 1].sceneTime).toBeLessThan(0.02)
  }
})

test('the hen is not shown while its prize model is still loading, up to a limit', () => {
  const { host, frames } = fakeHost()
  let loading = true
  Object.defineProperty(host, 'lootPending', { get: () => loading })
  let real = 1000
  const clock = new TimerClock(() => real)
  const game = new RooftopGame({ host, clock, seed: 4242, readyGate: 'none', resumeGrace: 0, rand: () => 0.5 })
  game.start()
  const press = player(0.003)
  const step = (s: number) => {
    for (let i = 0; i < s * 120; i++) {
      real += 1 / 120
      game.tick()
      press(game)
    }
  }
  for (let i = 0; i < 60 * 120 && game.phase !== 'done'; i++) step(1 / 120)
  expect(game.phase).toBe('done')
  step(1.5)
  expect(frames.at(-1)!.conceal).toBe(true)
  loading = false
  step(0.1)
  expect(frames.at(-1)!.conceal).toBe(false)
})

test('stroke length and spacing: quick runs get short strokes, and no two start closer than the minimum gap', () => {
  for (const seed of SEEDS) {
    const r = rig({ seed })
    r.game.start()
    r.run(34, player(0.003))
    const strokes = r.frames.at(-1)!.strokes
    for (let i = 1; i < strokes.length; i++)
      expect(strokes[i].start - strokes[i - 1].start).toBeGreaterThanOrEqual(0.16 - 1e-9)
    for (const s of strokes) {
      expect(s.length).toBeGreaterThanOrEqual(0.18)
      expect(s.length).toBeLessThanOrEqual(0.43)
    }
  }
})

test('never pulling is a failure: explicit, no reward, the hen sinks back and the scene never reaches the reveal', () => {
  const r = rig()
  r.game.start()
  r.run(16)
  expect(r.game.phase).toBe('failed')
  expect(r.state.fails).toHaveLength(1)
  expect(r.state.result).toBeNull()
  expect(r.game.result).toBeNull()
  expect(r.state.fails[0].grooveId).toBe(r.game.groove.id)
  expect(r.state.fails[0].of).toBe(r.game.chart.notes.length)
  expect(r.game.strain).toBe(1)
  r.run(8)
  expect(r.state.fails).toHaveLength(1)
  expect(r.state.result).toBeNull()
  // The scene is held where it was and never goes on into its reveal.
  const max = Math.max(...r.frames.map((f) => f.sceneTime))
  expect(max).toBeLessThan(11)
  // The climb shrinks smoothly to nothing; no frame is invalid; nothing moves backwards.
  const after = r.frames.slice(-1)[0]
  expect(sum(after)).toBeLessThan(1e-9)
  const slipped = r.frames.filter((f) => f.strain === 1)
  expect(slipped.length).toBeGreaterThan(10)
  for (let i = 1; i < slipped.length; i++) {
    expect(sum(slipped[i])).toBeLessThanOrEqual(sum(slipped[i - 1]) + 1e-9)
    expect(slipped[i].sceneTime).toBeGreaterThanOrEqual(slipped[i - 1].sceneTime - 1e-9)
  }
})

test('a slip is gentle: the climb falls a little each frame, never in one step', () => {
  const r = rig()
  r.game.start()
  r.run(20)
  let worst = 0
  const slipped = r.frames.filter((f) => f.strain === 1)
  for (let i = 1; i < slipped.length; i++) worst = Math.max(worst, sum(slipped[i - 1]) - sum(slipped[i]))
  expect(worst).toBeLessThan(0.02)
})

test('a good start can still be lost: stop pulling halfway and the hen slips', () => {
  const r = rig()
  r.game.start()
  r.run(
    30,
    player(0.003, (i) => i >= 12),
  )
  expect(r.game.phase).toBe('failed')
  expect(r.state.result).toBeNull()
  expect(r.state.fails[0].judged).toBeGreaterThan(12)
})

test('the last pulls can no longer lose the run: stop pulling at the very end and it is still won', () => {
  const r = rig()
  r.game.start()
  const n = r.game.chart.notes.length
  r.run(
    34,
    player(0.003, (i) => i >= n - STRAIN.safeLast),
  )
  expect(r.game.phase).toBe('done')
  expect(r.state.result).not.toBeNull()
  expect(r.state.fails).toHaveLength(0)
})

test('a failure never shows a reward, and a win never shows a failure', () => {
  const won = rig()
  won.game.start()
  won.run(34, player(0.003))
  expect(won.state.fails).toHaveLength(0)
  expect(won.game.failure).toBeNull()
  const lost = rig()
  lost.game.start()
  lost.run(34)
  expect(lost.game.result).toBeNull()
  expect(lost.game.failure).not.toBeNull()
})

test('the rarity odds are unchanged: a perfect run gives the best chance, not a guarantee', () => {
  const r = rig()
  r.game.start()
  r.run(34, player(0.003))
  const res = r.state.result!
  expect(res.odds.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
  expect(res.odds.every((p) => p > 0)).toBe(true)
  expect(res.odds.at(-1)!).toBeGreaterThan(res.odds[0] / 4)
})

test('the press that deploys, and presses before the count-in, are ignored; they are not strays', () => {
  const r = rig()
  r.game.start()
  expect(r.game.press()).toBeNull()
  r.advance(0.5)
  r.run(0.3)
  for (let i = 0; i < 5; i++) {
    r.run(0.4)
    expect(r.game.press()).toBeNull()
  }
  expect(r.game.session.strays).toBe(0)
})

test('mashing the button costs strain and does not win', () => {
  const r = rig()
  r.game.start()
  let next = 0
  r.run(34, (g) => {
    if (g.gameTime >= next) {
      g.press()
      next = g.gameTime + 0.09
    }
  })
  expect(r.game.session.strays).toBeGreaterThan(0)
  expect(r.game.phase).toBe('failed')
})

test('input latency is taken off every press', () => {
  const run = (latency: number) => {
    const r = rig({ latency })
    r.game.start()
    r.run(34, player(0.08))
    return r.state.result?.G ?? 0
  }
  expect(run(0.08)).toBeGreaterThan(run(0))
})

test('with the ready gate the scene is held still until the first press, then goes on with no jump', () => {
  const r = rig({ gate: 'press' })
  r.game.start()
  r.run(12)
  const held = r.game.sceneTime
  expect(r.game.gated).toBe(true)
  expect(held).toBeLessThan(TIMING.signals[0])
  r.run(2)
  expect(r.game.sceneTime).toBeCloseTo(held, 6)
  expect(r.game.press()).toBeNull()
  expect(r.game.gated).toBe(false)
  expect(r.game.session.strays).toBe(0)
  r.run(34, player(0.003))
  expect(r.state.result?.G).toBe(1)
  for (let i = 1; i < r.frames.length; i++) expect(r.frames[i].sceneTime - r.frames[i - 1].sceneTime).toBeLessThan(0.02)
})

test('pausing freezes the clock and the scene, judges nothing, and carries on from the same moment', () => {
  const r = rig()
  r.game.start()
  r.run(11, player(0.003))
  const before = {
    t: r.game.sceneTime,
    c: r.game.clock,
    g: r.game.gameTime,
    log: r.game.session.log.length,
    s: r.game.strain,
  }
  r.game.pause()
  r.run(5)
  expect(r.game.sceneTime).toBeCloseTo(before.t, 9)
  expect(r.game.clock).toBeCloseTo(before.c, 9)
  expect(r.game.session.log.length).toBe(before.log)
  expect(r.game.strain).toBe(before.s)
  r.game.resume()
  r.run(0.5, player(0.003))
  expect(r.game.gameTime).toBeGreaterThan(before.g)
  expect(r.game.gameTime - before.g).toBeLessThan(0.7)
})

test('pausing during a slip freezes the sinking, and failure stays a failure', () => {
  const r = rig()
  r.game.start()
  r.until((g) => g.phase === 'failed')
  expect(r.game.phase).toBe('failed')
  r.run(0.4)
  const s = sum(r.frames.at(-1)!)
  expect(s).toBeGreaterThan(0)
  r.game.pause()
  r.run(3)
  expect(sum(r.frames.at(-1)!)).toBeCloseTo(s, 9)
  expect(r.game.phase).toBe('failed')
  expect(r.state.result).toBeNull()
  r.game.resume()
  r.run(3)
  expect(sum(r.frames.at(-1)!)).toBeLessThan(s)
})

test('after a pause there is a readiness beat: the clock stays frozen and presses are ignored until it ends', () => {
  vi.useFakeTimers()
  try {
    const r = rig({ grace: 1.2 })
    r.game.start()
    r.run(9.8)
    const frozen = r.game.sceneTime
    r.game.pause()
    r.game.resume()
    expect(r.game.resuming).toBe(true)
    r.run(1)
    expect(r.game.sceneTime).toBeCloseTo(frozen, 9)
    expect(r.game.press()).toBeNull()
    vi.advanceTimersByTime(1300)
    expect(r.game.resuming).toBe(false)
    r.run(0.5)
    expect(r.game.gameTime).toBeGreaterThan(frozen)
  } finally {
    vi.useRealTimers()
  }
})

test('the same seed and the same inputs give exactly the same frames', () => {
  const play = () => {
    const r = rig({ seed: 99 })
    r.game.start()
    r.run(
      34,
      player(0.02, (i) => i === 3),
    )
    return JSON.stringify(r.frames)
  }
  expect(play()).toBe(play())
})

test('sound: count-in then exactly one cue at each actual pull, including rests and offbeats', () => {
  const calls: { kind: string; at: number }[] = []
  const sound: Sound = {
    click: (at, kind) => calls.push({ kind: `click:${kind}`, at }),
    note: (at) => calls.push({ kind: 'note', at }),
    hit: () => calls.push({ kind: 'hit', at: 0 }),
  }
  const r = rig({ sound })
  r.game.start()
  r.run(34, player(0.003))
  const clicks = calls.filter((c) => c.kind.startsWith('click'))
  expect(clicks.filter((c) => c.kind === 'click:count')).toHaveLength(4)
  expect(clicks).toHaveLength(4)
  const notes = calls.filter((c) => c.kind === 'note')
  expect(notes).toHaveLength(r.game.chart.notes.length)
  const clockOffset = notes[0].at - r.game.chart.notes[0].time
  notes.forEach((cue, i) => expect(cue.at - clockOffset).toBeCloseTo(r.game.chart.notes[i].time, 6))
  expect(calls.filter((c) => c.kind === 'hit').length).toBeGreaterThanOrEqual(r.game.chart.notes.length)
})

test('screen positions: NDC (y up) become pixels (y down)', () => {
  expect(ndcToPixels([0, 0], 1000, 600)).toEqual({ x: 500, y: 300 })
  expect(ndcToPixels([-1, 1], 1000, 600)).toEqual({ x: 0, y: 0 })
  expect(ndcToPixels([1, -1], 1000, 600)).toEqual({ x: 1000, y: 600 })
  expect(ndcToPixels(undefined, 10, 10)).toBeNull()
  expect(ndcToPixels([NaN, 0], 10, 10)).toBeNull()
})

test('the sound is guaranteed non-melodic: no pitched oscillator types, and one oscillator only for the sub thump', () => {
  expect(audioSource).not.toMatch(/sawtooth|square|triangle/)
  expect((audioSource.match(/createOscillator/g) ?? []).length).toBe(1)
})
