import { PerformanceMonitor } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { NoToneMapping } from 'three'
import { nextDpr } from './lib/budget'
import { loadEvents } from './lib/loadState'
import { readDebug, useStage } from './lib/stage'
import { pickQuality } from './lib/quality'
import { hasWebGL } from './lib/webgl'
import { LoadBoundary } from './LoadBoundary'
import { DiveVeil } from './DiveVeil'
import { Intro } from './Intro'
import { Inventory, InventoryButton } from './Inventory'
import { OrbHint } from './OrbHint'
import { Tutorial } from './Tutorial'
import { Ambience } from './ambience/Ambience'
import { leaveRooftop, Rooftop } from './rooftop/Rooftop'
import { Bola } from './scene/Bola'
import { CahayaCursor } from './scene/CahayaCursor'
import { Fokus } from './scene/Fokus'
import { Kamera } from './scene/Kamera'
import { Langit } from './scene/Langit'
import { Lensa } from './scene/Lensa'
import { Lembah } from './scene/Lembah'
import { Mercusuar } from './scene/Mercusuar'
import { Nada } from './scene/Nada'
import { OklusiSorot } from './scene/OklusiSorot'
import { Pusaran } from './scene/Pusaran'
import { Ritual } from './scene/Ritual'
import { Salju } from './scene/Salju'
import { Siap } from './scene/Siap'
import { Terjun } from './scene/Terjun'
import { Sorot } from './scene/Sorot'
import { CAMERA } from './scene/stage'

const supported = hasWebGL(() => document.createElement('canvas'))

// Scene 2 is its own chunk and its own files: nothing of it loads until the chimney is wanted.
const Chimney = lazy(() => import('./chimney/Cerobong'))
// The rhythm pull lab: a separate, standalone preview at ?scene=rhythm. Not part of the main flow.
const RhythmLab = lazy(() => import('./rhythm/Lab'))

/** The scene threw while loading or running: say so through the loader, and underneath it if the loader is gone. */
function SceneFailed() {
  useEffect(() => loadEvents.failed('The 3D scene could not start.'), [])
  return <p className="notice">The valley failed to load. Try reloading.</p>
}

export default function App() {
  const stage = useStage()
  const debug = useMemo(() => readDebug(window.location.search), [])
  const [quality] = useState(() =>
    pickQuality({
      width: window.innerWidth,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      cores: navigator.hardwareConcurrency ?? 4,
    }),
  )

  // Resolution follows what this machine can hold: the cheapest thing to trade, and the least visible.
  const [dpr, setDpr] = useState(() => Math.min(quality.maxDpr, 1.5))

  if (debug.rhythm) {
    return (
      <Suspense fallback={null}>
        <RhythmLab />
      </Suspense>
    )
  }

  if (!supported) {
    return <p className="notice">This browser cannot show 3D yet. Try the latest Chrome or Safari.</p>
  }

  // `?scene=2` opens the chimney on its own, without the valley, the landing or the loader: for review.
  if (debug.scene2) {
    const leave = () => {
      window.location.search = ''
    }
    return (
      <Suspense fallback={null}>
        <Chimney open house={debug.house ?? 0} onLeave={leave} />
      </Suspense>
    )
  }

  return (
    <>
      <LoadBoundary fallback={<SceneFailed />}>
        <Canvas
          onContextMenu={(event) => event.preventDefault()}
          dpr={Math.min(dpr, window.devicePixelRatio)}
          shadows="percentage"
          frameloop={stage.stage === 'chimney' ? 'never' : 'always'}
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
          <Terjun />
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
            <Siap />
          </Suspense>
          <EffectComposer multisampling={0}>
            {quality.effects ? <Fokus /> : <></>}
            <Sorot steps={quality.effects ? 28 : 14} />
            <Lensa />
            <Bloom mipmapBlur luminanceThreshold={0.8} intensity={quality.effects ? 0.8 : 0.5} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            <Vignette offset={0.25} darkness={0.65} />
            <Nada />
            <SMAA />
          </EffectComposer>
        </Canvas>
      </LoadBoundary>
      <Intro />
      <Ambience />
      {/* The rooftop (3d-design/midnight) with the groove game; the old chimney claw is no longer in the flow. */}
      <Rooftop open={stage.stage === 'chimney'} house={stage.house} onLeave={leaveRooftop} />
      <DiveVeil />
      <OrbHint />
      <Tutorial />
      <InventoryButton />
      <Inventory />
    </>
  )
}
