import { useFrame } from '@react-three/fiber'
import { useEffect } from 'react'
import { GATHER, stepMotion } from '../lib/motion'
import { entrance } from '../lib/orbShow'
import { stepRitual } from '../lib/ritual'
import { getStage } from '../lib/stage'
import { ARRIVE_SECONDS, HOUSE_IDS, live, orbUniforms } from './ritualState'
import { observeBubble, observeRitual } from '../ambience/effects'

/** Advances the ritual and listens for letting go. Mounted first so the rest sees this frame's state. */
export function Ritual() {
  useEffect(() => {
    const release = () => (live.held = false)
    const key = (down: boolean) => (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
      // Space belongs to the rooftop game once the valley is left; only letting go is always honoured.
      if (down && getStage().stage !== 'valley') return
      event.preventDefault()
      live.held = down
    }
    const press = key(true)
    const lift = key(false)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('blur', release)
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', lift)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', release)
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', lift)
    }
  }, [])

  useFrame((_, dt) => {
    if (live.entered) live.sinceEntered += Math.min(dt, 0.05)
    // The picture comes up out of the dark and into focus while the loader opens over it.
    if (live.calm) live.arrive = 1
    else if (live.arriving && live.arrive < 1) live.arrive = Math.min(1, live.arrive + Math.min(dt, 0.05) / ARRIVE_SECONDS)
    live.ritual = stepRitual(live.ritual, live.held && live.orbShow > 0.5, dt, {
      houses: HOUSE_IDS.length,
      random: Math.random,
      calm: live.calm,
    })
    observeRitual(live.ritual)
    const now = entrance(live.entered, live.sinceEntered, live.calm)
    live.orbShow = now.body
    live.orbLight = now.light
    live.reveal = now.reveal
    live.lights = now.lights
    live.introPull = now.pull
    live.dolly = now.dolly
    live.motion = stepMotion(live.motion, live.ritual, dt)
    observeBubble(live.motion.release, GATHER)
    // The entrance leans the snow in too; it is gone again before the visitor can hold the globe.
    const pull = Math.max(live.motion.pull, live.introPull)
    orbUniforms.orbPull.value = pull
    orbUniforms.orbSpin.value += Math.min(dt, 0.05) * (0.25 + Math.max(0, pull) * 0.85)
    orbUniforms.orbPosition.value.copy(live.orb)
  })

  return null
}
