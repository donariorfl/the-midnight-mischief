import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { cameraFov } from '../lib/camera'
import { diveCamera, houseCentre } from '../lib/houses'
import { burstPush, dazeAmount } from '../lib/burst'
import { GATHER } from '../lib/motion'
import { parallaxOffset } from '../lib/parallax'
import { usePointer } from '../lib/pointer'
import { live, rolling } from './ritualState'
import { CAMERA, TARGET } from './stage'

/** How much of the way to the house the camera goes: a push-in, never up against it. */
const DIVE_REACH = 0.5

export function Kamera() {
  const camera = useThree((state) => state.camera)
  const { width, height } = useThree((state) => state.size)
  const pointer = usePointer()
  // The camera's usual place, eased toward the pointer; the dive is blended on top of it, never into it.
  const base = useRef(new Vector3(...CAMERA))
  const aim = useRef(new Vector3(...TARGET))
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    camera.fov = cameraFov(width / height)
    camera.updateProjectionMatrix()
  }, [camera, width, height])

  useFrame((_, dt) => {
    const lean = parallaxOffset(pointer.current, reducedMotion)
    const step = Math.min(dt, 0.05)
    const at = base.current
    at.x = MathUtils.damp(at.x, CAMERA[0] + lean.x, 2.2, step)
    at.y = MathUtils.damp(at.y, CAMERA[1] + lean.y, 2.2, step)
    // Leans in while the globe is held.
    const near = rolling() ? live.ritual.charge : 0
    // On arrival the camera starts a little farther back and eases in, one long curve, so the picture seems to approach.
    const settle = 1 - live.arrive
    const away = settle * settle * settle * 1.4
    at.z = MathUtils.damp(at.z, CAMERA[2] - near * 1.5 - live.dolly * 0.7 + away, 3, step)
    camera.position.copy(at)
    aim.current.set(...TARGET)
    // The dive: the camera closes in on the house the light locked on, one eased curve start to end.
    const dive = live.dive * live.dive * (3 - 2 * live.dive)
    if (dive > 0 && live.diveHouse >= 0) {
      const to = diveCamera(live.diveHouse)
      camera.position.lerp(new Vector3(...to), dive * DIVE_REACH)
      aim.current.lerp(new Vector3(...houseCentre(live.diveHouse)), dive * DIVE_REACH)
    }
    camera.lookAt(aim.current)
    // Dazed, the head rolls a little before it steadies.
    if (!reducedMotion && live.motion.release >= 0) {
      const t = live.motion.release - GATHER
      const daze = dazeAmount(t)
      camera.rotateZ(Math.sin(t * 2.2) * 0.022 * daze)
      camera.rotateX(Math.sin(t * 1.6 + 1) * 0.008 * daze)
    }
    // The lens draws in with the globe, then kicks out as it goes.
    if (camera instanceof PerspectiveCamera) {
      const push = reducedMotion || live.motion.release < 0 ? 0 : burstPush(live.motion.release - GATHER)
      const fov = cameraFov(width / height) * (1 - push * 0.015) * (1 - 0.16 * dive)
      if (Math.abs(camera.fov - fov) > 1e-3) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    }
  })

  return null
}
