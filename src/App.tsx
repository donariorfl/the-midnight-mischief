import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import { PerspectiveCamera } from 'three'
import { cameraFov } from './lib/camera'
import { pickQuality } from './lib/quality'
import { hasWebGL } from './lib/webgl'

const supported = hasWebGL(() => document.createElement('canvas'))

function Kamera() {
  const camera = useThree((state) => state.camera)
  const { width, height } = useThree((state) => state.size)
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    camera.fov = cameraFov(width / height)
    camera.lookAt(0, 1, 0)
    camera.updateProjectionMatrix()
  }, [camera, width, height])
  return null
}

export default function App() {
  const [quality] = useState(() =>
    pickQuality({
      width: window.innerWidth,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      cores: navigator.hardwareConcurrency ?? 4,
    }),
  )

  if (!supported) {
    return <p className="notice">Browser ini belum bisa menampilkan 3D. Coba buka di Chrome atau Safari terbaru.</p>
  }

  return (
    <Canvas dpr={[1, quality.maxDpr]} camera={{ position: [0, 4.5, 14], fov: 40 }}>
      <color attach="background" args={['#060a14']} />
      <Kamera />
    </Canvas>
  )
}
