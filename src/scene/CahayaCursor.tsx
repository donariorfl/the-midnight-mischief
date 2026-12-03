import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, BufferAttribute, Group, MathUtils, Points, Vector3 } from 'three'
import { marchRay } from '../lib/ground'
import { usePointer } from '../lib/pointer'
import { groundAt, radialTexture } from './stage'

const HOVER = 1.25
const SPARKS = 90
const WARM = '#ffb264'

function spawn(positions: Float32Array, life: Float32Array, i: number, age: number) {
  positions[i * 3] = (Math.random() - 0.5) * 0.5
  positions[i * 3 + 1] = (Math.random() - 0.5) * 0.3
  positions[i * 3 + 2] = (Math.random() - 0.5) * 0.5
  life[i] = age
}

/** A warm lantern that really sits in the valley: it travels over snow and rocks, shrinking with distance. */
export function CahayaCursor({ shadows }: { shadows: boolean }) {
  const group = useRef<Group>(null)
  const sparks = useRef<Points>(null)
  const pointer = usePointer()
  const camera = useThree((state) => state.camera)
  const target = useMemo(() => new Vector3(0, groundAt(0, 0) + HOVER, 0), [])
  const ray = useMemo(() => new Vector3(), [])
  const glow = useMemo(
    () => radialTexture([[0, 'rgba(255,244,224,1)'], [0.12, 'rgba(255,196,128,0.65)'], [1, 'rgba(255,150,80,0)']]),
    [],
  )
  const particles = useMemo(() => {
    const positions = new Float32Array(SPARKS * 3)
    const life = new Float32Array(SPARKS)
    for (let i = 0; i < SPARKS; i++) spawn(positions, life, i, Math.random())
    return { positions, life }
  }, [])

  useFrame((state, dt) => {
    if (!group.current || !sparks.current) return
    const step = Math.min(dt, 0.05)

    const ndc = pointer.current
    if (ndc) {
      ray.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize()
      const hit = marchRay(camera.position.toArray(), ray.toArray(), groundAt)
      // Pointing at the sky leaves the light where it last touched the ground.
      if (hit) target.set(hit[0], hit[1] + HOVER, hit[2])
    }
    const position = group.current.position
    position.x = MathUtils.damp(position.x, target.x, 5, step)
    position.z = MathUtils.damp(position.z, target.z, 5, step)
    position.y = Math.max(MathUtils.damp(position.y, target.y, 5, step), groundAt(position.x, position.z) + 0.4)

    for (let i = 0; i < SPARKS; i++) {
      particles.life[i] += step * (0.35 + (i % 7) * 0.06)
      if (particles.life[i] > 1) spawn(particles.positions, particles.life, i, 0)
      const wobble = state.clock.elapsedTime * 1.7 + i
      particles.positions[i * 3] += Math.sin(wobble) * step * 0.35
      particles.positions[i * 3 + 1] += step * (0.25 + (i % 5) * 0.08)
      particles.positions[i * 3 + 2] += Math.cos(wobble) * step * 0.35
    }
    ;(sparks.current.geometry.attributes.position as BufferAttribute).needsUpdate = true
  })

  return (
    <group ref={group} position={[0, HOVER, 0]}>
      <pointLight
        color={WARM}
        intensity={17}
        distance={15}
        decay={1.7}
        castShadow={shadows}
        shadow-mapSize={[768, 768]}
        shadow-bias={-0.004}
        shadow-radius={4}
      />
      <sprite scale={1.2}>
        <spriteMaterial map={glow} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
      <points ref={sparks} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particles.positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={glow}
          color="#ffd7a0"
          size={0.11}
          transparent
          opacity={0.85}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  )
}
