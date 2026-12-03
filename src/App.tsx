import { PerformanceMonitor, useProgress } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useState } from 'react'
import { NoToneMapping } from 'three'
import { nextDpr } from './lib/budget'
import { pickQuality } from './lib/quality'
import { hasWebGL } from './lib/webgl'
import { LoadBoundary } from './LoadBoundary'
import { Memuat } from './Memuat'
import { Bola } from './scene/Bola'
import { CahayaCursor } from './scene/CahayaCursor'
import { Fokus } from './scene/Fokus'
import { Gema } from './scene/Gema'
import { Kamera } from './scene/Kamera'
import { Langit } from './scene/Langit'
import { Lensa } from './scene/Lensa'
import { Lembah } from './scene/Lembah'
import { Mercusuar } from './scene/Mercusuar'
import { OklusiSorot } from './scene/OklusiSorot'
import { Pusaran } from './scene/Pusaran'
import { Ritual } from './scene/Ritual'
import { Salju } from './scene/Salju'
import { Sorot } from './scene/Sorot'
import { EchoPicker } from './ui/EchoPicker'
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

  // Resolution follows what this machine can hold: the cheapest thing to trade, and the least visible.
  const [dpr, setDpr] = useState(() => Math.min(quality.maxDpr, 1.5))

  if (!supported) {
    return <p className="notice">This browser cannot show 3D yet. Try the latest Chrome or Safari.</p>
  }

  return (
    <LoadBoundary fallback={<p className="notice">The valley failed to load. Try reloading.</p>}>
      <Canvas
        onContextMenu={(event) => event.preventDefault()}
        dpr={Math.min(dpr, window.devicePixelRatio)}
        shadows="percentage"
        camera={{ position: CAMERA, fov: 40 }}
        gl={{ toneMapping: NoToneMapping, antialias: false, stencil: false, powerPreference: 'high-performance' }}
      >
        <PerformanceMonitor
          bounds={() => [48, 58]}
          onDecline={() => setDpr((current) => nextDpr(current, 'down', 1.75))}
          onIncline={() => setDpr((current) => nextDpr(current, 'up', Math.min(quality.maxDpr, 1.75)))}
          flipflops={3}
        />
        <Ritual />
        <Kamera />
        <OklusiSorot />
        <Langit shadowSize={quality.effects ? 4096 : 2048} />
        <CahayaCursor shadows={quality.effects} />
        <Salju count={quality.snowCount} />
        <Suspense fallback={null}>
          <Lembah />
          <Mercusuar />
          <Bola />
          <Pusaran />
          <Gema />
        </Suspense>
        <EffectComposer multisampling={0}>
          {quality.effects ? <Fokus /> : <></>}
          <Sorot steps={quality.effects ? 28 : 14} />
          <Lensa />
          <Bloom mipmapBlur luminanceThreshold={0.8} intensity={quality.effects ? 0.8 : 0.5} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette offset={0.25} darkness={0.65} />
          <SMAA />
        </EffectComposer>
      </Canvas>
      <StatusMuat />
      <EchoPicker />
    </LoadBoundary>
  )
}
