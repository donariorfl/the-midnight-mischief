import {
  botPresses,
  type Chart,
  type Hand,
  type Judgement,
  makeChart,
  type Mode,
  mulberry32,
  type Outcome,
  type Pattern,
  type Press,
  Session,
  type Skill,
  MAX_STACKS,
} from '../lib/rhythm'
import { Synth, type Volumes } from './audio'
import { AudioClock, type Clock, SongClock, TimerClock } from './clock'

export type Settings = {
  mode: Mode
  pattern: Pattern
  bpm: number
  /** Seconds a note takes to travel the rope: how early it can be read. */
  approach: number
  volumes: Volumes
  /** Input latency, in milliseconds, taken off every press. */
  offsetMs: number
  showMs: boolean
}

type Flash = {
  hand: Hand
  at: number
  judgement: Judgement
  error: number
  stray: boolean
  shielded: boolean
  letGo: boolean
}

const COLORS = { L: '#ffb35c', R: '#f01216' } as const
const JUDGE_COLOR: Record<Judgement, string> = { perfect: '#fff1c2', good: '#ffd27a', late: '#c9b8a6', miss: '#ff4a4a' }
const JUDGE_LABEL: Record<Judgement, string> = { perfect: 'PERFECT', good: 'GOOD', late: 'LATE', miss: 'MISS' }

/**
 * One play of the song: owns the clock, the sound, the scoring session and the canvas. React only starts it
 * and shows the menus and the result; the beat itself never goes through React.
 */
export class Run {
  readonly chart: Chart
  readonly session: Session
  readonly clock: SongClock
  readonly base: Clock
  readonly synth: Synth | null
  readonly audioBlocked: boolean
  paused = false
  finished = false
  onFinish: () => void = () => {}
  onPause: (paused: boolean) => void = () => {}

  private frame = 0
  private timer = 0
  private nextBeat = -4
  private ctx2d: CanvasRenderingContext2D
  private flashes: Flash[] = []
  private slack = { L: 0, R: 0 }
  private glow = { L: 0, R: 0 }
  private pressed = { L: false, R: false }
  private presses: Press[] = []
  private pressIndex = 0
  private zeroBase: number
  private heldKeys = new Set<string>()
  private ready = 0
  private ends = 0
  private offset: number
  private dispose: (() => void)[] = []

  private constructor(
    private canvas: HTMLCanvasElement,
    readonly settings: Settings,
    synth: Synth | null,
    base: Clock,
    audioBlocked: boolean,
    bot: Skill | null,
    seed: number,
  ) {
    this.synth = synth
    this.base = base
    this.audioBlocked = audioBlocked
    this.chart = makeChart({ bpm: settings.bpm, pattern: settings.pattern })
    this.session = new Session(this.chart, settings.mode)
    this.offset = settings.offsetMs / 1000
    // Song time zero is half a second plus the count-in after the start.
    this.zeroBase = base.now() + 0.5 + this.chart.beatSeconds * 4
    this.clock = new SongClock(base, this.zeroBase)
    this.ctx2d = canvas.getContext('2d')!
    if (bot) this.presses = botPresses(this.chart, bot, mulberry32(seed))
  }

  /** Starts a run. Tries to use the audio clock; falls back to a plain timer (visual metronome only). */
  static async start(canvas: HTMLCanvasElement, settings: Settings, bot: Skill | null = null, seed = 1): Promise<Run> {
    let synth: Synth | null = null
    let base: Clock
    let blocked = false
    try {
      // `?noaudio=1` forces the no-audio path, to check the visual-only fallback.
      if (new URLSearchParams(window.location.search).get('noaudio') === '1') throw new Error('audio disabled')
      synth = new Synth(settings.volumes)
      await Promise.race([synth.audio.resume(), new Promise((r) => setTimeout(r, 300))])
      if (synth.audio.state !== 'running') throw new Error('audio blocked')
      base = new AudioClock(synth.audio)
    } catch {
      blocked = true
      synth?.close()
      synth = null
      base = new TimerClock()
    }
    const run = new Run(canvas, settings, synth, base, blocked, bot, seed)
    run.begin()
    return run
  }

  private begin() {
    const { canvas } = this
    const press = (hand: Hand | 'any', down: boolean) => {
      if (this.paused || this.ready > 0) return
      const t = this.clock.now() - this.offset
      const hands: Hand[] = hand === 'any' ? ['L'] : [hand]
      for (const h of hands) {
        if (down) this.input(h, t)
        else this.letGo(h, t)
      }
    }
    const handFor = (e: KeyboardEvent): Hand | 'any' | null => {
      if (this.settings.mode === 'one') return e.code === 'Space' || e.code === 'Enter' ? 'any' : null
      if (['KeyZ', 'KeyF', 'ArrowLeft'].includes(e.code)) return 'L'
      if (['KeyX', 'KeyJ', 'ArrowRight'].includes(e.code)) return 'R'
      return null
    }
    const keyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault()
        this.pause()
        return
      }
      if (this.paused) {
        e.preventDefault()
        this.resumeSoon()
        return
      }
      const h = handFor(e)
      if (!h) return
      e.preventDefault()
      if (e.repeat || this.heldKeys.has(e.code)) return
      this.heldKeys.add(e.code)
      press(h, true)
    }
    const keyUp = (e: KeyboardEvent) => {
      const h = handFor(e)
      this.heldKeys.delete(e.code)
      if (h) press(h, false)
    }
    const pointer = (down: boolean) => (e: PointerEvent) => {
      if (this.paused) {
        if (down) this.resumeSoon()
        return
      }
      const rect = canvas.getBoundingClientRect()
      const hand: Hand | 'any' =
        this.settings.mode === 'one' ? 'any' : e.clientX - rect.left < rect.width / 2 ? 'L' : 'R'
      press(hand, down)
    }
    const down = pointer(true)
    const up = pointer(false)
    const hidden = () => {
      if (document.hidden) this.pause()
    }
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    canvas.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('blur', hidden)
    document.addEventListener('visibilitychange', hidden)
    this.dispose.push(() => {
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      canvas.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('blur', hidden)
      document.removeEventListener('visibilitychange', hidden)
    })
    this.timer = window.setInterval(() => this.schedule(), 30)
    this.frame = requestAnimationFrame(this.tick)
  }

  /** Looks a little ahead and hands the next beats to the audio clock. */
  private schedule() {
    if (!this.synth || this.paused) return
    const ahead = this.clock.now() + 0.18
    const { beatSeconds, beats } = this.chart
    while (this.nextBeat <= beats + 1 && this.nextBeat * beatSeconds <= ahead) {
      const n = this.nextBeat++
      const at = this.zeroBase + n * beatSeconds
      if (n < 0) this.synth.click(at, 'count')
      else {
        this.synth.click(at, n % 4 === 0 ? 'bar' : 'beat')
        this.synth.beat(at, n, beatSeconds, this.session.stacks)
      }
    }
  }

  private input(hand: Hand, t: number) {
    const out = this.session.press(hand, t)
    this.pressed[hand] = true
    this.react(out, hand)
  }

  private letGo(hand: Hand, t: number) {
    this.pressed[hand] = false
    const out = this.session.release(hand, t)
    if (out) this.react(out, hand)
  }

  private react(out: Outcome, handIn: Hand) {
    const hand = out.note?.hand ?? handIn
    this.flashes.push({
      hand,
      at: this.clock.now(),
      judgement: out.judgement,
      error: out.error,
      stray: out.stray,
      shielded: out.shielded,
      letGo: out.letGo,
    })
    if (out.judgement === 'miss' || out.letGo) this.slack[hand] = 1
    else this.glow[hand] = out.judgement === 'perfect' ? 1 : 0.6
    this.synth?.hit(out.judgement)
  }

  pause() {
    if (this.paused || this.finished) return
    this.paused = true
    this.base.pause()
    this.onPause(true)
  }

  /** After a pause: a short beat of readiness, then the clock carries on from the very same moment. */
  resumeSoon() {
    if (!this.paused || this.ready > 0) return
    this.ready = performance.now() + 1300
    window.setTimeout(() => {
      this.ready = 0
      this.paused = false
      this.base.resume()
      this.onPause(false)
    }, 1300)
  }

  setVolumes(v: Volumes) {
    this.synth?.setVolumes(v)
  }

  stop() {
    cancelAnimationFrame(this.frame)
    clearInterval(this.timer)
    this.dispose.forEach((fn) => fn())
    this.dispose = []
    this.synth?.close()
  }

  private tick = () => {
    this.frame = requestAnimationFrame(this.tick)
    const t = this.clock.now()
    if (!this.paused) {
      // A bot presses through exactly the same path a person does.
      while (this.pressIndex < this.presses.length && this.presses[this.pressIndex].t <= t) {
        const p = this.presses[this.pressIndex++]
        if (p.kind === 'press') this.input(p.hand, p.t)
        else this.letGo(p.hand, p.t)
      }
      for (const out of this.session.update(t - this.offset)) this.react(out, out.note!.hand)
      if (!this.finished && this.session.done && t > this.chart.end + 0.9) {
        this.finished = true
        this.ends = performance.now()
        window.setTimeout(() => this.onFinish(), 500)
      }
    }
    this.draw(t)
  }

  // --- drawing ------------------------------------------------------------------------------------------

  private draw(t: number) {
    const { canvas, ctx2d: c, chart, settings, session } = this
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const W = canvas.clientWidth
    const H = canvas.clientHeight
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, W, H)
    const bg = c.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.8)
    bg.addColorStop(0, '#1a0b0c')
    bg.addColorStop(1, '#050304')
    c.fillStyle = bg
    c.fillRect(0, 0, W, H)

    const gap = Math.max(110, Math.min(W * 0.12, 190))
    const lane = { L: W / 2 - gap, R: W / 2 + gap }
    const knot = { x: W / 2, y: H * 0.13 }
    const ringY = H * 0.74
    const R = Math.max(30, Math.min(40, H * 0.05))
    const A = settings.approach
    const stacks = session.stacks
    const dt = 1 / 60
    this.slack.L = Math.max(0, this.slack.L - dt * 2.2)
    this.slack.R = Math.max(0, this.slack.R - dt * 2.2)
    this.glow.L = Math.max(0, this.glow.L - dt * 3)
    this.glow.R = Math.max(0, this.glow.R - dt * 3)

    // The beat itself, drawn from the clock: a soft pulse at the top, hardest on each count-in tug.
    const beatPhase = (((t / chart.beatSeconds) % 1) + 1) % 1
    const countIn = t < 0
    const pulse = Math.exp(-beatPhase * 5) * (countIn ? 1 : 0.45)
    c.save()
    c.shadowColor = '#ffb35c'
    c.shadowBlur = 20 + 40 * pulse
    c.fillStyle = `rgba(255,${200 + 40 * pulse},150,${0.55 + 0.45 * pulse})`
    c.beginPath()
    c.arc(knot.x, knot.y, 13 + 7 * pulse, 0, Math.PI * 2)
    c.fill()
    c.restore()

    for (const hand of ['L', 'R'] as const) {
      const x = lane[hand]
      const sag = this.slack[hand] * 34
      const live = 0.2 + stacks * 0.05 + this.glow[hand] * 0.35
      // The rope from the knot to the glove. A miss lets it go slack; a good pull snaps it taut and bright.
      c.strokeStyle = `rgba(255,226,190,${Math.min(0.95, live)})`
      c.lineWidth = 2 + stacks * 0.25 + this.glow[hand] * 3
      c.beginPath()
      c.moveTo(knot.x, knot.y)
      c.quadraticCurveTo(
        (knot.x + x) / 2 + (hand === 'L' ? -sag : sag) * 0.35,
        (knot.y + ringY) / 2 + sag * 0.5,
        x,
        ringY,
      )
      c.stroke()
    }

    // Notes, and the approach ring that closes on each lane's next note, as a cue to anticipate.
    const next: Record<Hand, number> = { L: -1, R: -1 }
    for (const note of chart.notes) {
      const state = session.state[note.id]
      if (state.judged && !(note.kind === 'hold' && t < note.time + note.length && state.holdHand)) continue
      const p = (t - (note.time - A)) / A
      if (p < 0 || p > 1.25) {
        if (p < 0 && next[note.hand] < 0) next[note.hand] = -2
        continue
      }
      const x = lane[note.hand]
      const toX = (q: number) => knot.x + (x - knot.x) * q
      const toY = (q: number) => knot.y + (ringY - knot.y) * q
      const head = state.judged ? 1 : p
      const tail = note.kind === 'hold' ? Math.min(1, (t - (note.time + note.length - A)) / A) : head
      c.save()
      c.shadowColor = COLORS[note.hand]
      c.shadowBlur = 18
      c.fillStyle = COLORS[note.hand]
      if (note.kind === 'hold') {
        c.globalAlpha = 0.75
        const y1 = toY(Math.max(0, tail))
        const y0 = toY(Math.min(head, 1.1))
        c.lineCap = 'round'
        c.strokeStyle = COLORS[note.hand]
        c.lineWidth = 16
        c.beginPath()
        c.moveTo(toX(Math.max(0, tail)), y1)
        c.lineTo(toX(Math.min(head, 1.1)), y0)
        c.stroke()
        c.globalAlpha = 1
      }
      c.beginPath()
      c.arc(toX(Math.min(head, 1.1)), toY(Math.min(head, 1.1)), 10 + 4 * Math.min(1, p), 0, Math.PI * 2)
      c.fill()
      c.restore()
      if (next[note.hand] === -1 && !state.judged) {
        next[note.hand] = note.id
        const k = Math.min(1, Math.max(0, p))
        c.strokeStyle = COLORS[note.hand]
        c.globalAlpha = 0.15 + 0.6 * k
        c.lineWidth = 2
        c.beginPath()
        c.arc(x, ringY, R * (1 + 2.4 * (1 - k)), 0, Math.PI * 2)
        c.stroke()
        c.globalAlpha = 1
      }
    }

    // The gloves: where a pull lands.
    for (const hand of ['L', 'R'] as const) {
      const x = lane[hand]
      c.save()
      c.lineWidth = 3
      c.strokeStyle = this.pressed[hand] ? '#fff' : 'rgba(255,255,255,0.8)'
      c.fillStyle = this.pressed[hand] ? `${COLORS[hand]}66` : 'rgba(255,255,255,0.03)'
      c.shadowColor = COLORS[hand]
      c.shadowBlur = 8 + this.glow[hand] * 30
      c.beginPath()
      c.arc(x, ringY, R, 0, Math.PI * 2)
      c.fill()
      c.stroke()
      c.restore()
      c.fillStyle = 'rgba(255,255,255,0.55)'
      c.font = '13px "Arial Narrow", Arial, sans-serif'
      c.textAlign = 'center'
      const key = settings.mode === 'one' ? 'SPACE / CLICK' : hand === 'L' ? 'Z  ←  F' : 'X  →  J'
      c.fillText(settings.mode === 'two' ? `${hand === 'L' ? 'LEFT' : 'RIGHT'} · ${key}` : key, x, ringY + R + 22)
    }

    // Judgements: a ring that opens and the word, with how early or late in milliseconds.
    this.flashes = this.flashes.filter((f) => t - f.at < 0.7)
    for (const f of this.flashes) {
      const k = (t - f.at) / 0.7
      const x = lane[f.hand]
      c.save()
      c.globalAlpha = 1 - k
      c.strokeStyle = JUDGE_COLOR[f.judgement]
      c.lineWidth = 3
      c.beginPath()
      c.arc(x, ringY, R * (1 + 1.2 * k), 0, Math.PI * 2)
      c.stroke()
      c.fillStyle = JUDGE_COLOR[f.judgement]
      c.textAlign = 'center'
      c.font = 'bold 18px "Arial Narrow", Arial, sans-serif'
      const label = f.letGo
        ? 'LET GO EARLY'
        : f.stray
          ? 'OFF BEAT'
          : f.shielded
            ? 'MISS · FREE PASS'
            : JUDGE_LABEL[f.judgement]
      c.fillText(label, x, ringY - R - 22 - 22 * k)
      if (settings.showMs && !f.stray && f.judgement !== 'miss' && !f.letGo) {
        c.font = '13px "Arial Narrow", Arial, sans-serif'
        const ms = Math.round(f.error * 1000)
        c.fillText(`${ms > 0 ? '+' : ''}${ms} ms`, x, ringY - R - 4 - 22 * k)
      }
      c.restore()
    }

    // HUD: the Groove so far, the stacks, and the count-in.
    const G = session.groove
    c.fillStyle = 'rgba(255,255,255,0.6)'
    c.textAlign = 'left'
    c.font = '13px "Arial Narrow", Arial, sans-serif'
    c.fillText('GROOVE', 28, 36)
    c.fillStyle = 'rgba(255,255,255,0.12)'
    c.fillRect(92, 26, 220, 8)
    c.fillStyle = '#ffb35c'
    c.fillRect(92, 26, 220 * G, 8)
    c.fillStyle = 'rgba(255,255,255,0.8)'
    c.fillText(`${Math.round(G * 100)}%`, 322, 36)
    c.textAlign = 'right'
    c.fillStyle = 'rgba(255,255,255,0.6)'
    c.fillText('STACKS', W - 28 - MAX_STACKS * 16 - 8, 36)
    for (let i = 0; i < MAX_STACKS; i++) {
      c.fillStyle = i < stacks ? '#ffb35c' : 'rgba(255,255,255,0.14)'
      c.fillRect(W - 28 - (MAX_STACKS - i) * 16 + 2, 26, 12, 12)
    }
    c.textAlign = 'center'
    c.fillStyle = 'rgba(255,255,255,0.75)'
    c.font = '15px "Arial Narrow", Arial, sans-serif'
    if (countIn && t > -chart.beatSeconds * 4.2) {
      const n = Math.ceil(-t / chart.beatSeconds)
      c.font = 'bold 54px "Arial Narrow", Arial, sans-serif'
      c.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * Math.exp(-beatPhase * 3)})`
      c.fillText(String(Math.max(1, Math.min(4, n))), W / 2, H * 0.4)
    }
    if (this.ready > 0) {
      c.fillStyle = 'rgba(0,0,0,0.5)'
      c.fillRect(0, 0, W, H)
      c.fillStyle = '#fff'
      c.font = 'bold 40px "Arial Narrow", Arial, sans-serif'
      c.fillText('READY', W / 2, H / 2)
    } else if (this.paused) {
      c.fillStyle = 'rgba(0,0,0,0.6)'
      c.fillRect(0, 0, W, H)
      c.fillStyle = '#fff'
      c.font = 'bold 40px "Arial Narrow", Arial, sans-serif'
      c.fillText('PAUSED', W / 2, H / 2 - 12)
      c.font = '16px "Arial Narrow", Arial, sans-serif'
      c.fillText('Click or press a key to continue. Nothing is judged while paused.', W / 2, H / 2 + 24)
    }
    // Missing a beat makes the whole screen flinch a little red, never more.
    const worst = this.flashes.find((f) => f.judgement === 'miss' && t - f.at < 0.25)
    if (worst) {
      c.fillStyle = `rgba(240,18,22,${0.12 * (1 - (t - worst.at) / 0.25)})`
      c.fillRect(0, 0, W, H)
    }
    void this.ends
  }
}
