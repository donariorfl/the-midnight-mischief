import { useFrame } from '@react-three/fiber'
import { useEffect } from 'react'
import windowData from '../data/windows.json'
import { shuffledOrder, stepRitual } from '../lib/ritual'
import { live, orbUniforms } from './ritualState'

export const HOUSE_IDS = [...new Set((windowData as number[][]).map((row) => row[8]))]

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
    const before = live.ritual
    live.ritual = stepRitual(before, live.held, dt)
    if (before.phase === 'idle' && live.ritual.phase === 'charging') {
      live.order = shuffledOrder(HOUSE_IDS.length, Math.random)
    }
    const { charge, phase } = live.ritual
    const pull = phase === 'burst' ? Math.max(0, 1 - live.ritual.since) : charge * charge
    orbUniforms.orbPull.value = pull
    orbUniforms.orbSpin.value += Math.min(dt, 0.05) * pull * 3.5
  })

  return null
}
