import { useRef, useState } from 'react'
import { chooseLook, LOOKS, releaseChoice } from '../lib/releaseLook'
import { HOLD_SECONDS, idleRitual } from '../lib/ritual'
import { live } from '../scene/ritualState'

/** For reviewing the release: pick a look; it holds the globe for a full charge by itself, then lets go. */
export function Replay() {
  const timer = useRef(0)
  const [look, setLook] = useState(releaseChoice.look)

  const play = () => {
    window.clearTimeout(timer.current)
    live.ritual = idleRitual()
    live.held = true
    timer.current = window.setTimeout(() => (live.held = false), (HOLD_SECONDS + 0.2) * 1000)
  }

  return (
    // A click ends with pointerup, which must not cancel the automatic hold.
    <div className="replay" onPointerUp={(event) => event.stopPropagation()}>
      {LOOKS.map((name, i) => (
        <button
          key={name}
          type="button"
          aria-pressed={i === look}
          onClick={() => {
            chooseLook(i)
            setLook(i)
            play()
          }}
        >
          {name}
        </button>
      ))}
      <button type="button" onClick={play}>
        Replay
      </button>
    </div>
  )
}
