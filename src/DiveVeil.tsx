import { useEffect, useRef } from 'react'
import { live } from './scene/ritualState'
import { useStage } from './lib/stage'

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const smooth = (t: number) => t * t * (3 - 2 * t)

/**
 * The second half of the transition: while the picture blurs (Lensa.tsx) the whole view slowly goes dark, until nothing
 * is left; then the dark lifts off the rooftop as it opens. Only its opacity ever changes, and it follows the dive's own
 * clock, so it cannot jump.
 */
export function DiveVeil() {
  const { stage } = useStage()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (stage !== 'diving') return
    let frame = 0
    const tick = () => {
      // Clear for the first part of the dive, then a long fade to black.
      ref.current?.style.setProperty('--o', smooth(clamp01((live.dive - 0.4) / 0.6)).toFixed(3))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [stage])

  if (stage === 'valley') return null
  return <div ref={ref} className={`dive-veil${stage === 'chimney' ? ' is-open' : ''}`} style={{ '--o': 0 } as React.CSSProperties} aria-hidden="true" />
}
