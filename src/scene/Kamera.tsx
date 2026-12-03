import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import { MathUtils, PerspectiveCamera } from 'three'
import { cameraFov } from '../lib/camera'
import { parallaxOffset } from '../lib/parallax'
import { usePointer } from '../lib/pointer'
import { live } from './ritualState'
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
    const near = live.ritual.phase === 'burst' ? 0 : live.ritual.charge
    camera.position.z = MathUtils.damp(camera.position.z, CAMERA[2] - near * 1.3, 3, step)
    camera.lookAt(...TARGET)
  })

  return null
}
