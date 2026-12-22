import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStage } from '../lib/stage'
import { useInventoryUi } from '../lib/inventory'
import { useTutorialUi } from '../lib/tutorial'
import { areSoundEffectsMuted, Effects, setEffects, setSoundEffectsMuted } from './effects'
import { WinterWind } from './wind'
import './ambience.css'

/** Start from the landing button's user gesture and keep the wind continuous through the game. */
export function Ambience() {
  const stage = useStage()
  const inventory = useInventoryUi()
  const tutorial = useTutorialUi()
  const wind = useRef<WinterWind | null>(null)
  const effects = useRef<Effects | null>(null)
  const previous = useRef({ inventory: false, detail: false, tutorial: false, stage: stage.stage })
  const [started, setStarted] = useState(false)
  const [muted, setMuted] = useState(areSoundEffectsMuted)

  useEffect(() => {
    const start = (event: PointerEvent | KeyboardEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.landing-cta')) return
      if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return
      if (wind.current) return
      try {
        const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Audio) return
        const w = new WinterWind(new Audio())
        wind.current = w
        effects.current = new Effects(w.context)
        setEffects(effects.current)
        w.setMuted(muted)
        void w.context.resume().then(() => {
          if (wind.current === w && w.context.state === 'running') setStarted(true)
        }).catch(() => {})
      } catch {
        // The experience remains playable if audio is unavailable.
      }
    }
    document.addEventListener('pointerdown', start, true)
    document.addEventListener('keydown', start, true)
    const click = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return
      const button = event.target.closest('button')
      if (!button || button.disabled || button.closest('.sound-controls')) return
      if (button.matches('[aria-haspopup="dialog"], .inventory-close, .inv-detail .house-profile-go')) return
      effects.current?.play('click')
    }
    document.addEventListener('click', click, true)
    const visibility = () => {
      const c = wind.current?.context
      if (!c || c.state === 'closed') return
      if (document.hidden) void c.suspend()
      else void c.resume().catch(() => {})
    }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('pointerdown', start, true)
      document.removeEventListener('keydown', start, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('visibilitychange', visibility)
      setEffects(null)
      effects.current?.dispose()
      effects.current = null
      wind.current?.dispose()
      wind.current = null
    }
  }, [])

  useEffect(() => wind.current?.setScene(stage.stage === 'chimney' ? 'roof' : 'valley'), [stage.stage])

  useEffect(() => {
    const next = { inventory: inventory.open, detail: !!inventory.detail, tutorial: tutorial.open, stage: stage.stage }
    const old = previous.current
    if (old.detail !== next.detail) effects.current?.play(next.detail ? 'open' : 'close')
    else if (old.inventory !== next.inventory) effects.current?.play(next.inventory ? 'open' : 'close')
    else if (old.tutorial !== next.tutorial) effects.current?.play(next.tutorial ? 'open' : 'close')
    else if (old.stage !== next.stage && next.stage === 'chimney') effects.current?.play('open')
    previous.current = next
  }, [inventory.open, inventory.detail, tutorial.open, stage.stage])

  if (!started) return null
  return createPortal(
    <button
      type="button"
      className="ambience-control sound-controls"
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      aria-pressed={!muted}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.currentTarget.blur()
        const next = !muted
        wind.current?.setMuted(next)
        setSoundEffectsMuted(next)
        setMuted(next)
      }}
    >
      <svg className="sound-wave" data-muted={muted} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={2 + i * 4.5} y="4" width="1.5" height="16" rx=".75" />)}
      </svg>
    </button>,
    document.body,
  )
}
