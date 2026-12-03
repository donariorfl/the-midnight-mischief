import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import { MathUtils, PerspectiveCamera } from 'three'
import { cameraFov } from '../lib/camera'
import { burstPush, dazeAmount } from '../lib/burst'
import { GATHER } from '../lib/motion'
import { parallaxOffset } from '../lib/parallax'
import { usePointer } from '../lib/pointer'
import { live, rolling } from './ritualState'
import { CAMERA, TARGET } from './stage'

export function Kamera() {
  const camera = useThree((state) => state.camera)
  const { width, height } = useThree((state) => state.size)
  const pointer = usePointer()
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    camera.fov = cameraFov(width / height)
    camera.updateProjectionMatrix()
  }, [camera, width, height])

  useFrame((_, dt) => {
    const lean = parallaxOffset(pointer.current, reducedMotion)
    const step = Math.min(dt, 0.05)
    camera.position.x = MathUtils.damp(camera.position.x, CAMERA[0] + lean.x, 2.2, step)
    camera.position.y = MathUtils.damp(camera.position.y, CAMERA[1] + lean.y, 2.2, step)
    // Leans in while the globe is held.
    const near = rolling() ? live.ritual.charge : 0
    camera.position.z = MathUtils.damp(camera.position.z, CAMERA[2] - near * 1.5, 3, step)
    camera.lookAt(...TARGET)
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
      const fov = cameraFov(width / height) * (1 - push * 0.015)
      if (Math.abs(camera.fov - fov) > 1e-3) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    }
  })

  return null
}
