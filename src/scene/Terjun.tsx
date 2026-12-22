import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import { Vector3 } from 'three'
import { houseCentre } from '../lib/houses'
import { getStage, readDebug, stageEvents } from '../lib/stage'
import { HOUSE_IDS, live } from './ritualState'

/** Seconds the light must have stayed on its house before the dive starts, so the lock is seen first. */
const DWELL = 1.6
/** The dive itself. */
const DIVE_SECONDS = 3.6

/**
 * After the light locks on a house: the camera pushes in on it (Kamera.tsx) while the picture blurs like after the release (Lensa.tsx)
 * and slowly goes dark (DiveVeil), and the rooftop takes over. It does not enter the chimney literally. On by default;
 * `?dive=0` turns it off.
 */
export function Terjun() {
  const camera = useThree((state) => state.camera)
  const disabled = useMemo(() => !readDebug(window.location.search).dive, [])
  const centre = useMemo(() => new Vector3(), [])
  const dwell = useMemo(() => ({ locked: 0 }), [])

  useFrame((_, delta) => {
    if (disabled) return
    const dt = Math.min(delta, 0.05)
    const { stage } = getStage()
    if (stage === 'valley') {
      // Coming back from scene 2 (or never having left): the camera returns to its place.
      if (live.dive > 0) live.dive = Math.max(0, live.dive - dt / 1.4)
      const locked = live.ritual.phase === 'locked'
      dwell.locked = locked && live.entered ? dwell.locked + dt : 0
      if (dwell.locked >= DWELL && live.ritual.lit >= 0) {
        const house = HOUSE_IDS[live.ritual.lit]
        live.diveHouse = house
        centre.set(...houseCentre(house)).project(camera)
        stageEvents.startDive(house, {
          x: ((centre.x + 1) / 2) * window.innerWidth,
          y: ((1 - centre.y) / 2) * window.innerHeight,
        })
        dwell.locked = 0
      }
    } else if (stage === 'diving') {
      live.dive = Math.min(1, live.dive + dt / DIVE_SECONDS)
      stageEvents.setDive(live.dive)
      if (live.dive >= 1) stageEvents.enterChimney()
    }
  })

  return null
}
