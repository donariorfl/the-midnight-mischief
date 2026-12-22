import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { MathUtils, PointLight, Vector3 } from 'three'
import { shouldRefreshShadow } from '../lib/budget'
import { marchRay } from '../lib/ground'
import { usePointer } from '../lib/pointer'
import { live } from './ritualState'
import { groundAt } from './stage'

const HOVER = 2.4
// Closer than this the lamp sits on the front rocks and washes them out.
const NEAREST_Z = 2.5
const LAMP = 10

/** An unseen warm lamp that travels over snow and rocks: only what it lights gives it away. */
export function CahayaCursor({ shadows }: { shadows: boolean }) {
  const light = useRef<PointLight>(null)
  const pointer = usePointer()
  const camera = useThree((state) => state.camera)
  const target = useMemo(() => new Vector3(0, groundAt(0, 0) + HOVER, 0), [])
  const ray = useMemo(() => new Vector3(), [])
  const drawnAt = useMemo(() => new Vector3(), [])
  const framesSince = useRef(0)
  const warmup = useRef(0)

  useFrame((_, dt) => {
    if (!light.current) return
    const step = Math.min(dt, 0.05)
    // Off on the landing, back with the rest of the valley's light after Enter.
    light.current.intensity = LAMP * live.lights
    const ndc = pointer.current
    if (ndc) {
      ray.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize()
      const hit = marchRay(camera.position.toArray(), ray.toArray(), groundAt)
      // Pointing at the sky leaves the light where it last touched the ground.
      if (hit) {
        const z = Math.min(hit[2], NEAREST_Z)
        target.set(hit[0], groundAt(hit[0], z) + HOVER, z)
      }
    }
    const position = light.current.position
    position.x = MathUtils.damp(position.x, target.x, 5, step)
    position.z = MathUtils.damp(position.z, target.z, 5, step)
    position.y = Math.max(MathUtils.damp(position.y, target.y, 5, step), groundAt(position.x, position.z) + 0.8)

    framesSince.current += 1
    // A few unconditional redraws while models arrive, then only when the light moves.
    const arriving = warmup.current < 300 && warmup.current++ % 30 === 0
    if (arriving || shouldRefreshShadow(position.distanceTo(drawnAt), framesSince.current)) {
      light.current.shadow.needsUpdate = true
      drawnAt.copy(position)
      framesSince.current = 0
    }
  })

  return (
    <pointLight
      ref={light}
      position={[0, HOVER, 0]}
      color="#ffe2c4"
      intensity={0}
      distance={12}
      decay={1.5}
      castShadow={shadows}
      shadow-autoUpdate={false}
      shadow-mapSize={[1024, 1024]}
      shadow-bias={-0.002}
      shadow-normalBias={0.06}
      shadow-radius={10}
      shadow-intensity={0.55}
    />
  )
}
