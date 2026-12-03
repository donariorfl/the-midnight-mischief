import { useFrame } from '@react-three/fiber'
import { useEffect } from 'react'
import { stepRitual } from '../lib/ritual'
import { HOUSE_IDS, live, orbUniforms } from './ritualState'

/** Advances the ritual and listens for letting go. Mounted first so the rest sees this frame's state. */
export function Ritual() {
  useEffect(() => {
    const release = () => (live.held = false)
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
    const { charge, phase } = live.ritual
    // Drawn in while held; at the break the same snow is flung back out.
    const blast = phase === 'stopping' ? -1.1 * Math.exp(-live.ritual.since * 2.2) : 0
    const pull = phase === 'rolling' || phase === 'draining' ? charge : blast
    orbUniforms.orbPull.value = pull
    orbUniforms.orbSpin.value += Math.min(dt, 0.05) * (0.25 + Math.max(0, pull) * 0.85)
    orbUniforms.orbPosition.value.copy(live.orb)
  })

  return null
}
