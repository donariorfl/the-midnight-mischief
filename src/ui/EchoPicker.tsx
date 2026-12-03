import { useState } from 'react'
import { chooseStyle, ECHO_STYLES, echoChoice } from '../lib/echoStyles'
import { demoRelease } from '../lib/ritual'
import { HOUSE_IDS, live } from '../scene/ritualState'

/** Compare the release looks. Picking one plays it right away. */
export function EchoPicker() {
  const [style, setStyle] = useState(echoChoice.style)

  const play = () => {
    live.held = false
    live.ritual = demoRelease(HOUSE_IDS.length, Math.random, live.calm)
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
