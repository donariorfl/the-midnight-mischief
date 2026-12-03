import { useProgress } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useState } from 'react'
import { NoToneMapping, PerspectiveCamera } from 'three'
import { cameraFov } from './lib/camera'
import { pickQuality } from './lib/quality'
import { hasWebGL } from './lib/webgl'
import { LoadBoundary } from './LoadBoundary'
import { CahayaCursor } from './scene/CahayaCursor'
import { Langit } from './scene/Langit'
import { Lembah } from './scene/Lembah'
import { Salju } from './scene/Salju'

const supported = hasWebGL(() => document.createElement('canvas'))

function Kamera() {
  const camera = useThree((state) => state.camera)
  const { width, height } = useThree((state) => state.size)
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    camera.fov = cameraFov(width / height)
    camera.lookAt(0, 2, 0)
    camera.updateProjectionMatrix()
  }, [camera, width, height])
  return null
}

function Memuat() {
  const { active, progress } = useProgress()
  return active ? <p className="notice">{Math.round(progress)}%</p> : null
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
    <LoadBoundary fallback={<p className="notice">Gagal memuat lembah. Coba muat ulang.</p>}>
      <Canvas
        dpr={[1, quality.maxDpr]}
        camera={{ position: [0, 5.5, 12], fov: 40 }}
        gl={{ toneMapping: NoToneMapping }}
      >
        <Kamera />
        <Langit />
        <CahayaCursor />
        <Salju count={quality.snowCount} />
        <Suspense fallback={null}>
          <Lembah />
        </Suspense>
      </Canvas>
      <Memuat />
    </LoadBoundary>
  )
}
