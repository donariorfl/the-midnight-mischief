import { useFrame } from '@react-three/fiber'
import { useEffect } from 'react'
import { stepMotion } from '../lib/motion'
import { stepRitual } from '../lib/ritual'
import { HOUSE_IDS, live, orbUniforms } from './ritualState'

/** Advances the ritual and listens for letting go. Mounted first so the rest sees this frame's state. */
export function Ritual() {
  useEffect(() => {
    // Letting go of the replay button must not end its automatic hold.
    const release = (event?: Event) => {
      if (event?.target instanceof Element && event.target.closest('.replay')) return
      live.held = false
    }
    const key = (down: boolean) => (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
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
    live.ritual = stepRitual(live.ritual, live.held, dt, { houses: HOUSE_IDS.length, random: Math.random, calm: live.calm })
    live.motion = stepMotion(live.motion, live.ritual, dt)
    const { pull } = live.motion
    orbUniforms.orbPull.value = pull
    orbUniforms.orbSpin.value += Math.min(dt, 0.05) * (0.25 + Math.max(0, pull) * 0.85)
    orbUniforms.orbPosition.value.copy(live.orb)
  })

  return null
}
