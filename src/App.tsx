import { PerformanceMonitor, useProgress } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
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

  // Start rich, and step down once if this machine cannot hold a smooth frame rate.
  const [struggling, setStruggling] = useState(false)
  const rich = quality.effects && !struggling

  if (!supported) {
    return <p className="notice">Browser ini belum bisa menampilkan 3D. Coba buka di Chrome atau Safari terbaru.</p>
  }

  return (
    <LoadBoundary fallback={<p className="notice">Gagal memuat lembah. Coba muat ulang.</p>}>
      <Canvas
        dpr={[1, rich ? 1.5 : quality.effects ? 1 : quality.maxDpr]}
        shadows="percentage"
        camera={{ position: CAMERA, fov: 40 }}
        gl={{ toneMapping: NoToneMapping }}
      >
        <PerformanceMonitor bounds={() => [45, 58]} onDecline={() => setStruggling(true)} />
        <Kamera />
        <Langit shadowSize={quality.effects ? 4096 : 2048} />
        <CahayaCursor shadows={rich} />
        <Salju count={quality.snowCount} />
        <Suspense fallback={null}>
          <Lembah />
        </Suspense>
        <EffectComposer multisampling={quality.effects ? 2 : 0}>
          {rich ? <N8AO halfRes quality="performance" aoRadius={0.8} distanceFalloff={0.8} intensity={2.4} /> : <></>}
          <Bloom mipmapBlur luminanceThreshold={0.8} intensity={rich ? 0.8 : 0.5} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette offset={0.25} darkness={0.65} />
        </EffectComposer>
      </Canvas>
      <StatusMuat />
    </LoadBoundary>
  )
}
