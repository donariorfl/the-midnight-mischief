import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import { MathUtils, PerspectiveCamera } from 'three'
import { cameraFov } from '../lib/camera'
import { echoPulse } from '../lib/echo'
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
    // Each echo is felt as a soft push of the lens.
    if (camera instanceof PerspectiveCamera) {
      const { phase, since } = live.ritual
      const push = phase === 'stopping' && !reducedMotion ? echoPulse(since) : 0
      const fov = cameraFov(width / height) * (1 - push * 0.035)
      if (Math.abs(camera.fov - fov) > 1e-3) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    }
  })

  return null
}
