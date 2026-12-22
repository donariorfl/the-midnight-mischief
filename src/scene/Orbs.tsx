import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, type Group } from 'three'
import { radialTexture } from './stage'

/**
 * The globe's treasure: one orb of light. A small white-hot core inside a soft warm glow, breathing slowly. No solid
 * colour to read as a toy; the glow is the shape.
 */
export function Orbs() {
  const root = useRef<Group>(null)
  const glow = useMemo(
    () => radialTexture([[0, 'rgba(255,246,222,1)'], [0.16, 'rgba(255,222,160,0.7)'], [0.42, 'rgba(255,176,96,0.2)'], [1, 'rgba(255,150,80,0)']]),
    [],
  )
  useFrame((state) => {
    if (!root.current) return
    const t = state.clock.elapsedTime
    root.current.scale.setScalar(1 + Math.sin(t * 1.7) * 0.05 + Math.sin(t * 4.3) * 0.02)
  })
  return (
    <group ref={root} position={[0, 0.2, 0]}>
      <mesh>
        <sphereGeometry args={[0.06, 24, 16]} />
        <meshBasicMaterial color="#fff7e6" toneMapped={false} />
      </mesh>
      <sprite scale={[0.62, 0.62, 1]}>
        <spriteMaterial map={glow} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  )
}
