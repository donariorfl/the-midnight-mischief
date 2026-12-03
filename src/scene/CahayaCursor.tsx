import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, PointLight } from 'three'
import { pointerToLight } from '../lib/pointer'

/** The terrain rises away from the centre, so the light rides above it. */
const lift = (x: number, z: number) => 4 * MathUtils.smoothstep(Math.hypot(x, z), 3, 18)

export function CahayaCursor() {
  const light = useRef<PointLight>(null)
  const pointer = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const follow = (event: PointerEvent) => {
      pointer.current = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: 1 - (event.clientY / window.innerHeight) * 2,
      }
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerdown', follow)
    return () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerdown', follow)
    }
  }, [])

  useFrame((_, dt) => {
    if (!light.current) return
    const target = pointerToLight(pointer.current)
    const position = light.current.position
    position.x = MathUtils.damp(position.x, target.x, 4, dt)
    position.z = MathUtils.damp(position.z, target.z, 4, dt)
    position.y = target.y + lift(position.x, position.z)
  })

  return <pointLight ref={light} position={[0, 2.5, 0]} color="#ffd9a8" intensity={38} distance={16} decay={1.8} />
}
