import { useRef, useState } from 'react'
import { chooseStyle, ECHO_STYLES, echoChoice } from '../lib/echoStyles'
import { HOLD_SECONDS, idleRitual } from '../lib/ritual'
import { live } from '../scene/ritualState'

/** Compare the release looks. Picking one plays it right away. */
export function EchoPicker() {
  const [style, setStyle] = useState(echoChoice.style)

  const timer = useRef(0)

  // Holds the globe by itself for a full charge, then lets go: the whole gesture, hands free.
  const play = () => {
    window.clearTimeout(timer.current)
    live.ritual = idleRitual()
    live.held = true
    timer.current = window.setTimeout(() => (live.held = false), (HOLD_SECONDS + 0.2) * 1000)
  }

  return (
    <div className="picker">
      <small>
        {ECHO_STYLES[style].name}: {ECHO_STYLES[style].note}
      </small>
      <div>
        {ECHO_STYLES.map((option, i) => (
          <button
            key={option.name}
            type="button"
            title={option.name}
            aria-pressed={i === style}
            onClick={() => {
              chooseStyle(i)
              setStyle(i)
              play()
            }}
          >
            {i + 1}
          </button>
        ))}
        <button type="button" onClick={play}>
          Replay
        </button>
      </div>
    </div>
  )
}
