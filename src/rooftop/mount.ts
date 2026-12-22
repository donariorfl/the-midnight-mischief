import { Synth } from '../rhythm/audio'
import { AudioClock, type Clock, TimerClock } from '../rhythm/clock'
import type { RooftopHost } from './contract'
import type { Tier } from '../lib/rhythm'
import { RooftopGame, type GameFailure, type GameResult } from './game'
import { RooftopOverlay } from './overlay'
import { areSoundEffectsMuted, observeRope, subscribeSoundEffects } from '../ambience/effects'

/**
 * One call to put the one-button game on a rooftop host:
 *   import { mountRooftopGame } from '../../src/rooftop/mount.ts'
 *   mountRooftopGame(window.rooftop)
 * The first press starts the run (it is the deploy and is not judged). After that Space, Enter and a click are
 * the same single button. Sound is non-melodic. It never touches the scene's files.
 */
export type Mounted = {
  readonly game: () => RooftopGame
  /** After a win or a slip: a new groove, straight away. */
  retry(): void
  /** Slide the scene's picture left to make room for a panel covering this fraction of the width. */
  setInset(fraction: number): void
  dispose(): void
}

export type MountOptions = {
  /** Where the overlay and the result card go. Defaults to document.body. */
  parent?: HTMLElement
  audio?: boolean
  readyGate?: 'none' | 'press'
  latencyMs?: number
  /** Fix the groove (tests). Leave out for a new one every run; `?seed=` in the address does the same. */
  seed?: number
  /** Tiers and items to draw from (the drawn house's); leave out for the placeholder ones. */
  tiers?: Tier[]
  /** Show no card of its own: the caller draws the outcome (`onResult` / `onFail`). */
  noCard?: boolean
  /** A new run has begun (the first, or a retry). */
  onStart?: () => void
  /** HTML for the card shown after a win; leave out for the placeholder card. */
  renderWin?: (r: GameResult) => string
  /** The draw is made, the reveal is still to come: load the won item now. */
  onDrawn?: (r: GameResult) => void
  onFail?: (f: GameFailure) => void
  onResult?: (r: GameResult) => void
}

function card(parent: HTMLElement) {
  const el = document.createElement('div')
  el.style.cssText =
    'position:fixed;right:24px;top:24px;z-index:21;background:rgba(8,7,9,.72);color:#bfae94;border:1px solid rgba(214,192,158,.14);padding:16px 22px;font:13px "Arial Narrow",Arial,sans-serif;text-transform:uppercase;letter-spacing:.08em;min-width:280px;max-width:min(440px,40vw);display:none;pointer-events:none'
  parent.append(el)
  return el
}

const mounted = new WeakMap<RooftopHost, Mounted>()

export function mountRooftopGame(host: RooftopHost, options: MountOptions = {}): Mounted {
  // One game per host: a second call returns the first, so two adapters can never fight over the scene.
  const existing = mounted.get(host)
  if (existing) return existing
  const parent = options.parent ?? document.body
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:20;pointer-events:none'
  parent.append(canvas)
  const result = card(parent)
  const overlay = new RooftopOverlay(canvas, host)

  let synth: Synth | null = null
  const setSynthVolume = (muted: boolean) => synth?.setVolumes({ master: muted ? 0 : 0.95, click: 0.6, hits: 0.8 })
  const unsubscribeSound = subscribeSoundEffects(setSynthVolume)
  let base: Clock = new TimerClock()
  let game: RooftopGame | null = null
  let starting = false
  let doneAt = 0
  let inset = 0

  const make = async () => {
    starting = true
    synth?.close()
    synth = null
    base = new TimerClock()
    if (options.audio !== false) {
      try {
        synth = new Synth({ master: 0.95, click: 0.6, hits: 0.8 })
        setSynthVolume(areSoundEffectsMuted())
        await Promise.race([synth.audio.resume(), new Promise((r) => setTimeout(r, 300))])
        if (synth.audio.state !== 'running') throw new Error('audio blocked')
        base = new AudioClock(synth.audio)
      } catch {
        synth?.close()
        synth = null
      }
    }
    result.style.display = 'none'
    doneAt = 0
    const seedParam = new URLSearchParams(window.location.search).get('seed')
    const seed =
      options.seed ?? (seedParam !== null && Number.isFinite(Number(seedParam)) ? Number(seedParam) : undefined)
    game = new RooftopGame({
      seed,
      host,
      tiers: options.tiers,
      onDrawn: options.onDrawn,
      clock: base,
      sound: synth,
      readyGate: options.readyGate ?? 'none',
      latency: (options.latencyMs ?? 0) / 1000,
      onFrame: (g) => {
        overlay.draw(g)
        observeRope(g.sceneTime, g.phase === 'running' && !g.paused)
      },
      onFail: (f) => {
        doneAt = performance.now()
        result.innerHTML = `<div style="font-size:22px;color:#a8463e;margin-bottom:6px">The hen slipped</div>It was not pulled up. No reward.<br>Groove ${f.grooveId}: ${f.judged} of ${f.of} pulls judged · P ${f.counts.perfect} · G ${f.counts.good} · L ${f.counts.late} · M ${f.counts.miss}<br><br><span style="opacity:.7;font-size:12px;text-transform:none">Press to try again with a new groove · Esc to go back.</span>`
        if (!options.noCard) result.style.display = 'block'
        options.onFail?.(f)
      },
      onResult: (r) => {
        doneAt = performance.now()
        result.innerHTML = options.renderWin ? options.renderWin(r) : `<div style="font-size:22px;color:#d9c7a6;margin-bottom:6px">${r.flawless ? 'Flawless' : 'Done'}</div>Groove ${r.grooveId} · ${Math.round(r.G * 100)}%<br>P ${r.counts.perfect} · G ${r.counts.good} · L ${r.counts.late} · M ${r.counts.miss} · off beat ${r.strays}<br><br>Placeholder draw: <b>${r.tierName}</b> · ${r.item}<br><span style="opacity:.6;font-size:12px;text-transform:none">No real prize pool exists yet: this draw uses placeholder odds and items, and the watch in the scene is a fixed prop, not the result. Press to play again · Esc to go back.</span>`
        if (!options.noCard) result.style.display = 'block'
        options.onResult?.(r)
      },
    })
    game.inset = inset
    game.start()
    starting = false
    options.onStart?.()
  }

  const down = async (pointer = false) => {
    if (starting) return
    if (!game) {
      await make()
      return
    }
    // Only once the outcome has been shown (doneAt is set then): a late press of the rhythm must not restart a won run.
    // A click leaves restarting to the button.
    if (!pointer && doneAt > 0 && (game.phase === 'failed' || (game.phase === 'done' && game.result)) && performance.now() - doneAt > 1200) {
      await make()
      return
    }
    game.press()
  }
  const up = () => game?.release()
  const key = (down_: boolean) => (e: KeyboardEvent) => {
    if (e.code !== 'Space' && e.code !== 'Enter') return
    const t = e.target as HTMLElement | null
    if (t && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(t.tagName)) return
    e.preventDefault()
    if (down_) {
      if (!e.repeat) void down()
    } else up()
  }
  const keyDown = key(true)
  const keyUp = key(false)
  const pointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest('button, [role="dialog"], dialog'))) return
    void down(true)
  }
  const pause = () => {
    if (document.hidden) game?.pause()
  }
  // Back in view (with or without a focus event): carry on, after the readiness beat.
  const resume = () => {
    if (!document.hidden) game?.resume()
  }
  window.addEventListener('keydown', keyDown)
  window.addEventListener('keyup', keyUp)
  window.addEventListener('pointerdown', pointerDown)
  window.addEventListener('pointerup', up)
  window.addEventListener('blur', pause)
  window.addEventListener('focus', resume)
  document.addEventListener('visibilitychange', pause)
  document.addEventListener('visibilitychange', resume)

  let frame = 0
  const loop = () => {
    frame = requestAnimationFrame(loop)
    game?.tick()
  }
  frame = requestAnimationFrame(loop)

  const handle: Mounted = {
    game: () => game!,
    retry() {
      if (!starting && game && doneAt > 0) void make()
    },
    setInset(fraction) {
      inset = fraction
      if (game) game.inset = fraction
    },
    dispose() {
      observeRope(0, false)
      unsubscribeSound()
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('pointerdown', pointerDown)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('blur', pause)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', pause)
      document.removeEventListener('visibilitychange', resume)
      mounted.delete(host)
      synth?.close()
      canvas.remove()
      result.remove()
    },
  }
  mounted.set(host, handle)
  // `&debug=1` lets a test read the running game without mounting a second one.
  if (new URLSearchParams(window.location.search).get('debug') === '1') {
    ;(window as unknown as { __rooftopGame: () => RooftopGame | null }).__rooftopGame = () => game
  }
  return handle
}
