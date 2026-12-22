import { useProgress } from '@react-three/drei'
import { type MutableRefObject, useEffect, useRef, useState } from 'react'
import { Cta } from '../Cta'
import { GIFTS, type Phase, type Sim, SUCCESS_Y } from '../lib/chimney'
import type { Controls } from './Cerobong'

type Props = {
  simRef: MutableRefObject<Sim>
  controls: Controls
  house: number
  difficulty: number
  debug: boolean
  onRetry: () => void
  onLeave: () => void
}

const HINTS: Record<Phase, string> = {
  aim: 'Click a gift to throw the hook',
  flying: '',
  missed: 'Missed. The hook comes back.',
  latched: 'Hold the mouse (or Space) to haul. Move the mouse to swing the rope.',
  success: '',
  busted: '',
}

/** Everything drawn over the chimney. Reads the simulation each frame and writes straight to the DOM. */
export function Hud({ simRef, controls, house, difficulty, debug, onRetry, onLeave }: Props) {
  const noise = useRef<HTMLDivElement>(null)
  const noiseLabel = useRef<HTMLSpanElement>(null)
  const height = useRef<HTMLSpanElement>(null)
  const reticle = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLPreElement>(null)
  const [phase, setPhase] = useState<Phase>('aim')
  const { active, progress } = useProgress()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let frame = 0
    let shown: Phase = 'aim'
    let last = performance.now()
    let fps = 60
    const tick = (now: number) => {
      const sim = simRef.current
      if (sim.phase !== shown) {
        shown = sim.phase
        setPhase(shown)
      }
      const dt = now - last
      last = now
      fps += (1000 / Math.max(dt, 1) - fps) * 0.05
      if (noise.current) {
        noise.current.style.transform = `scaleX(${Math.min(1, sim.noise).toFixed(3)})`
        noise.current.dataset.level = sim.noise > 0.75 ? 'high' : sim.noise > 0.4 ? 'mid' : 'low'
      }
      if (noiseLabel.current) noiseLabel.current.textContent = `${Math.round(Math.min(1, sim.noise) * 100)}`
      if (height.current) {
        const up =
          sim.gift >= 0 && sim.phase !== 'aim'
            ? Math.max(0, (sim.p[1] - GIFTS[sim.gift].attachY) / (SUCCESS_Y - GIFTS[sim.gift].attachY))
            : 0
        height.current.textContent = `${Math.round(Math.min(1, up) * 100)}%`
      }
      if (reticle.current) {
        reticle.current.style.transform = `translate(${((controls.mouse.x + 1) / 2) * window.innerWidth}px, ${((1 - controls.mouse.y) / 2) * window.innerHeight}px)`
        reticle.current.dataset.state =
          sim.phase === 'aim'
            ? controls.hover >= 0
              ? 'hover'
              : 'idle'
            : sim.phase === 'latched'
              ? controls.pressed
                ? 'haul'
                : 'idle'
              : 'off'
      }
      if (panel.current) {
        panel.current.textContent = [
          `phase    ${sim.phase}`,
          `gift     ${sim.gift >= 0 ? GIFTS[sim.gift].name : '-'}`,
          `house    ${house}   difficulty ${difficulty.toFixed(2)}`,
          `noise    ${sim.noise.toFixed(3)}`,
          `rope     ${sim.length.toFixed(2)} m`,
          `grip     ${sim.p.map((v) => v.toFixed(2)).join(', ')}`,
          `speed    ${Math.hypot(sim.v[0], sim.v[1], sim.v[2]).toFixed(2)} m/s`,
          `hands    ${sim.hands.map((v) => v.toFixed(2)).join(', ')}`,
          `hauled   ${sim.hauled.toFixed(1)} s`,
          `fps      ${fps.toFixed(0)}`,
        ].join('\n')
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [simRef, controls, house, difficulty])

  // The chimney's files are loaded when it opens; say so honestly until they have all arrived.
  useEffect(() => {
    if (!active && progress >= 100) setReady(true)
  }, [active, progress])

  const outcome = phase === 'success' || phase === 'busted'
  return (
    <div className="hud">
      {!ready && (
        <div className="hud-loading" role="status">
          Opening the chimney… {Math.round(progress)}%
        </div>
      )}
      <div className="hud-top">
        <div className="meter" aria-label="Noise">
          <span className="meter-name">Noise</span>
          <div className="meter-track">
            <div ref={noise} className="meter-fill" data-level="low" />
          </div>
          <span ref={noiseLabel} className="meter-value">
            0
          </span>
        </div>
        <div className="climb" aria-label="Climb">
          <span className="meter-name">Climb</span>
          <span ref={height} className="meter-value">
            0%
          </span>
        </div>
      </div>
      <div ref={reticle} className="reticle" data-state="idle" aria-hidden="true" />
      {!outcome && ready && <p className="hint">{HINTS[phase]}</p>}
      <div className="controls-note" aria-hidden="true">
        Click: throw · Hold: haul · Mouse or WASD: swing · 1-5: pick a gift · R: restart · Esc: leave
      </div>
      {phase === 'busted' && <div className="flash" aria-hidden="true" />}
      {outcome && (
        <div
          className={`outcome outcome-${phase}`}
          role="dialog"
          aria-label={phase === 'success' ? 'Success' : 'Busted'}
        >
          <h2>{phase === 'success' ? 'Got it' : 'Busted'}</h2>
          <p className="placeholder">
            {phase === 'success'
              ? 'Placeholder: the prize reveal goes here.'
              : 'Placeholder: what happens after busted (a consolation card, a retry) is not decided yet.'}
          </p>
          <div className="outcome-actions">
            <Cta onClick={onRetry}>Again</Cta>
            <Cta onClick={onLeave}>Back to the valley</Cta>
          </div>
        </div>
      )}
      {debug && <pre ref={panel} className="debug" />}
    </div>
  )
}
