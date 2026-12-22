import { ndcToPixels, type RooftopHost } from './contract'
import { type RooftopGame } from './game'
import { type Judgement } from '../lib/rhythm'

// Low-key night palette: aged rope and a little lantern light, no neon. Alpha carries the emphasis.
const ROPE = '226,204,168'
const SHADE = '6,5,9'
const JUDGE_COLOR: Record<Judgement, string> = {
  perfect: '236,218,186',
  good: '200,178,144',
  late: '150,138,124',
  miss: '168,70,62',
}
const LABEL: Record<Judgement, string> = { perfect: 'perfect', good: 'good', late: 'late', miss: 'miss' }
const FONT = '"Arial Narrow", Arial, sans-serif'

/**
 * The beat cue, drawn on a transparent canvas over the scene, kept quiet so it reads as part of the rope: small
 * rope-coloured knots travel from the hen's end to the glove, a thin ring tightens on the glove as the beat arrives.
 * No glow, no bars. Sizes scale with the smaller screen side, so it holds on any desktop aspect ratio. Positions come
 * from the scene's own `getInfo()` (NDC): `ropeScreen` (a polyline) when the scene offers it, else the straight line
 * from the knot to the glove. Visual only.
 */
export class RooftopOverlay {
  private ctx: CanvasRenderingContext2D
  private glove: { x: number; y: number } | null = null
  private knot: { x: number; y: number } | null = null

  constructor(
    private canvas: HTMLCanvasElement,
    private host: RooftopHost,
    /** How long before its beat a pulse leaves the hen. */
    private approach = 1.3,
  ) {
    this.ctx = canvas.getContext('2d')!
  }

  draw(game: RooftopGame) {
    const { canvas, ctx: c } = this
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const W = canvas.clientWidth
    const H = canvas.clientHeight
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, W, H)
    if (game.phase === 'ready') return

    const info = this.host.getInfo()
    const glove = ndcToPixels(info.handsScreen, W, H)
    const knot = ndcToPixels(info.knotScreen, W, H)
    // Follow the scene's points, eased, so a stroke moving the glove does not make the ring jump.
    const ease = (from: { x: number; y: number } | null, to: { x: number; y: number } | null) =>
      !to ? from : !from ? to : { x: from.x + (to.x - from.x) * 0.35, y: from.y + (to.y - from.y) * 0.35 }
    this.glove = ease(this.glove, glove)
    this.knot = ease(this.knot, knot)
    const t = game.gameTime
    // One unit for everything, so the cue keeps its proportions from 4:3 to ultrawide.
    const u = Math.max(0.7, Math.min(W, H) / 800)
    const R = 30 * u

    if (this.glove && this.knot && game.phase === 'running') {
      const { x, y } = this.glove
      const at = (p: number) => ({ x: this.knot!.x + (x - this.knot!.x) * p, y: this.knot!.y + (y - this.knot!.y) * p })
      // The beat grid on the rope, barely there, so rests, off-beats and runs can still be read against it.
      game.grid.forEach((beat, k) => {
        const p = (t - (beat - this.approach)) / this.approach
        if (p < 0 || p > 1) return
        const q = at(p)
        c.fillStyle = `rgba(${SHADE},0.5)`
        c.beginPath()
        c.arc(q.x, q.y, (k % 4 === 0 ? 3.4 : 2.7) * u, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = `rgba(${ROPE},${k % 4 === 0 ? 0.6 : 0.38})`
        c.beginPath()
        c.arc(q.x, q.y, (k % 4 === 0 ? 2.2 : 1.6) * u, 0, Math.PI * 2)
        c.fill()
      })
      let next = -1
      for (const note of game.chart.notes) {
        const state = game.session.state[note.id]
        if (state.judged) continue
        const p = (t - (note.time - this.approach)) / this.approach
        if (p < 0 || p > 1.2) continue
        if (next < 0) next = note.id
        // A knot slides down the rope toward the glove, fading in as it nears.
        const q = at(Math.min(1, p))
        const k = Math.min(1, Math.max(0, p))
        const r = (4 + 4 * k) * u
        // A dark ring round a pale core: it separates from the tan rope without any glow.
        c.fillStyle = `rgba(${SHADE},${0.35 + 0.5 * k})`
        c.beginPath()
        c.arc(q.x, q.y, r + 2.2 * u, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = `rgba(244,230,200,${0.4 + 0.58 * k})`
        c.beginPath()
        c.arc(q.x, q.y, r, 0, Math.PI * 2)
        c.fill()
        if (next === note.id) {
          // The ring closes on the glove; at the beat it is the size of the target ring.
          const ring = (radius: number, width: number, alpha: number) => {
            c.beginPath()
            c.arc(x, y, radius, 0, Math.PI * 2)
            c.lineWidth = width + 2.5 * u
            c.strokeStyle = `rgba(${SHADE},${alpha * 0.6})`
            c.stroke()
            c.lineWidth = width
            c.strokeStyle = `rgba(244,230,200,${alpha})`
            c.stroke()
          }
          ring(R * (1 + 1.6 * (1 - k)), 1.6 * u, 0.25 + 0.5 * k)
          ring(R, 2.4 * u, 0.5 + 0.45 * k)
        }
      }
      // Judgements near the glove: one small word that fades, and how early or late in tiny type.
      const now = game.clock
      for (const f of game.flashes) {
        const age = now - f.clock
        if (age < 0 || age > 0.6) continue
        const o = f.outcome
        const col = JUDGE_COLOR[o.judgement]
        c.save()
        c.globalAlpha = 1 - age / 0.6
        c.fillStyle = `rgb(${col})`
        c.textAlign = 'center'
        c.shadowColor = `rgba(${SHADE},0.9)`
        c.shadowBlur = 3 * u
        c.font = `${Math.round(16 * u)}px ${FONT}`
        c.letterSpacing = `${1.5 * u}px`
        const rise = 12 * u * (age / 0.6)
        const word = o.stray ? 'off beat' : o.shielded ? 'miss · free pass' : LABEL[o.judgement]
        c.fillText(word.toUpperCase(), x, y - R - 12 * u - rise)
        if (o.note && o.judgement !== 'miss') {
          c.font = `${Math.round(12 * u)}px ${FONT}`
          c.globalAlpha *= 0.8
          const ms = Math.round(o.error * 1000)
          c.fillText(`${ms > 0 ? '+' : ''}${ms} ms`, x, y - R - 1 * u - rise)
        }
        c.restore()
      }
    }

    if (game.resuming || (game.phase === 'running' && game.paused)) {
      c.fillStyle = 'rgba(0,0,0,0.4)'
      c.fillRect(0, 0, W, H)
      c.fillStyle = `rgba(${ROPE},0.8)`
      c.textAlign = 'center'
      c.font = `${Math.round(26 * u)}px ${FONT}`
      c.fillText(game.resuming ? 'READY' : 'PAUSED', W / 2, H / 2)
    }

    this.hud(c, game, W, H, t, u)
  }

  /** The rope's strain as a hairline at the bottom that only shows once it matters. */
  private hud(c: CanvasRenderingContext2D, game: RooftopGame, W: number, H: number, _t: number, u: number) {
    const sw = Math.min(420 * u, W * 0.36)
    const sx = (W - sw) / 2
    const sy = H - 34 * u

    // Strain: nothing until the rope is really being worked, then a thin line that darkens toward red.
    const s = Math.min(1, game.strain)
    if (s > 0.25) {
      const a = Math.min(0.7, (s - 0.25) * 1.4)
      c.fillStyle = `rgba(${s > 0.7 ? '168,70,62' : ROPE},${a})`
      c.fillRect(sx, sy + 16 * u, sw * s, 1.5 * u)
    }
  }
}
