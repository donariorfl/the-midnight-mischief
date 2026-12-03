import { useProgress } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { Suspense, useState } from 'react'
import { NoToneMapping } from 'three'
import { pickQuality } from './lib/quality'
import { hasWebGL } from './lib/webgl'
import { LoadBoundary } from './LoadBoundary'
import { Memuat } from './Memuat'
import { CahayaCursor } from './scene/CahayaCursor'
import { Kamera } from './scene/Kamera'
import { Langit } from './scene/Langit'
import { Lembah } from './scene/Lembah'
import { Salju } from './scene/Salju'
import { CAMERA } from './scene/stage'

const supported = hasWebGL(() => document.createElement('canvas'))

function StatusMuat() {
  const { active } = useProgress()
  return <Memuat active={active} />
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
        shadows={quality.effects ? 'percentage' : false}
        camera={{ position: CAMERA, fov: 40 }}
        gl={{ toneMapping: NoToneMapping }}
      >
        <Kamera />
        <Langit />
        <CahayaCursor shadows={quality.effects} />
        <Salju count={quality.snowCount} />
        <Suspense fallback={null}>
          <Lembah />
        </Suspense>
        <EffectComposer multisampling={quality.effects ? 4 : 0}>
          <Bloom mipmapBlur luminanceThreshold={0.72} intensity={quality.effects ? 0.85 : 0.5} />
          <Vignette offset={0.25} darkness={0.7} />
        </EffectComposer>
      </Canvas>
      <StatusMuat />
    </LoadBoundary>
  )
}
