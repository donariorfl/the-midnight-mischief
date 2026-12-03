import { useRef } from 'react'
import { HOLD_SECONDS, idleRitual } from '../lib/ritual'
import { live } from '../scene/ritualState'

/** For reviewing the release: holds the globe for a full charge by itself, then lets go. */
export function Replay() {
  const timer = useRef(0)

  const play = () => {
    window.clearTimeout(timer.current)
    live.ritual = idleRitual()
    live.held = true
    timer.current = window.setTimeout(() => (live.held = false), (HOLD_SECONDS + 0.2) * 1000)
  }

  return (
    // A click ends with pointerup, which must not cancel the automatic hold.
    <button type="button" className="replay" onPointerUp={(event) => event.stopPropagation()} onClick={play}>
      Replay
    </button>
  )
}
