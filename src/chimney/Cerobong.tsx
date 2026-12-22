import { useGLTF } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  NoToneMapping,
  PMREMGenerator,
  PointLight,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  ANCHOR,
  createSim,
  fire,
  flightPoint,
  giftAttachPoint,
  GIFTS,
  type Input,
  pickGift,
  reset,
  type Sim,
  step,
  TUNING,
} from '../lib/chimney'
import { HOUSES } from '../lib/houses'
import { readDebug } from '../lib/stage'
import { CHIMNEY_URLS } from './assets'
import { Hud } from './Hud'
import { CLAW_CLOSED, CLAW_OPEN, houseLook, type LightPreset } from './presets'
import { createRopeGeometry, type Point, updateRope } from './rope'
import './chimney.css'

const DT = 1 / 120
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const CAMERA_START = new Vector3(-0.9, 9.5, 1.0)
const LOOK_BASE = new Vector3(0.1, 0, -0.1)

/** What the player is doing right now, shared between the DOM listeners and the frame loop. */
export type Controls = {
  mouse: { x: number; y: number }
  pressed: boolean
  keys: Set<string>
  /** A click waiting to be turned into a throw. */
  click: boolean
  hover: number
  floor: Vector3 | null
}

type Props = { house: number; open: boolean; onLeave: () => void }

const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

function World({
  simRef,
  controls,
  preset,
  slowOk,
}: {
  simRef: React.MutableRefObject<Sim>
  controls: Controls
  preset: LightPreset
  /** Debug: keep the simulation in real time even when rendering is slow (headless, busy machine). */
  slowOk: boolean
}) {
  const shaft = useGLTF(CHIMNEY_URLS[0])
  const giftsGltf = useGLTF(CHIMNEY_URLS[1])
  const hookGltf = useGLTF(CHIMNEY_URLS[2])
  const ropeGltf = useGLTF(CHIMNEY_URLS[3])
  const { gl, scene, camera, size } = useThree()
  const hearth = useRef<PointLight>(null)
  const ring = useRef<Mesh>(null)

  // Each gift hangs from a pivot at its grip point, so it swings about the rope's end.
  const parts = useMemo(() => {
    const giftsRoot = giftsGltf.scene.clone(true)
    const pivots = GIFTS.map((spec) => {
      const node = giftsRoot.getObjectByName(`Gift_${spec.name}`)!
      const pivot = new Group()
      pivot.position.set(spec.slot[0], spec.attachY, spec.slot[1])
      node.position.set(0, -spec.attachY, 0)
      node.parent?.remove(node)
      pivot.add(node)
      node.traverse((o) => {
        if (o instanceof Mesh) {
          o.castShadow = !o.name.includes('ContactShadow')
          o.receiveShadow = true
        }
      })
      return { pivot, node, contact: node.getObjectByName(`Gift_${spec.name}__ContactShadow`) ?? null, lifted: false }
    })
    const hook = hookGltf.scene.clone(true)
    hook.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = false
    })
    const claws = [0, 1, 2, 3].map((i) => hook.getObjectByName(`Hook_Claw_${i}`)!)
    const ropeMaterial = (
      (ropeGltf.scene.getObjectByName('Rope_Segment_1m') as Mesh).material as MeshStandardMaterial
    ).clone()
    ropeMaterial.vertexColors = true
    const geometry = createRopeGeometry()
    const rope = new Mesh(geometry, ropeMaterial)
    rope.frustumCulled = false
    rope.castShadow = false
    rope.receiveShadow = true
    return { pivots, hook, claws, rope, geometry }
  }, [giftsGltf, hookGltf, ropeGltf])

  useEffect(() => {
    shaft.scene.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = false
        o.receiveShadow = true
      }
    })
    // A dim environment so steel and ribbon do not go black, as the 3D track advises.
    const pmrem = new PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.07
    return () => {
      scene.environment = null
      env.dispose()
      pmrem.dispose()
    }
  }, [gl, scene, shaft])

  const embers = useMemo(() => {
    let found: MeshStandardMaterial | null = null
    shaft.scene.traverse((o) => {
      if (o instanceof Mesh && (o.material as Material).name === 'MI_Floor_Embers')
        found = o.material as MeshStandardMaterial
    })
    return found as MeshStandardMaterial | null
  }, [shaft])
  const embersBase = useRef(embers?.emissiveIntensity ?? 1)

  const tmp = useMemo(
    () => ({
      ray: new Raycaster(),
      ndc: new Vector2(),
      v: new Vector3(),
      q: new Quaternion(),
      down: new Vector3(0, -1, 0),
      dir: new Vector3(),
      look: new Vector3().copy(LOOK_BASE),
      cam: new Vector3().copy(CAMERA_START),
      top: [0, 0, 0] as Point,
      eye: [0, 0, 0] as Point,
      acc: 0,
      shake: 0,
      lastKnock: -1,
      latchedAt: -1,
      clawNow: CLAW_OPEN,
      swayX: 0,
      swayZ: 0,
      flash: 0,
    }),
    [],
  )

  useFrame((state, delta) => {
    const sim = simRef.current
    const dt = Math.min(delta, slowOk ? 0.5 : 0.05)

    // --- input: hands from the mouse (or keys), haul from the button (or Space) ---
    const keyX =
      (controls.keys.has('ArrowRight') || controls.keys.has('KeyD') ? 1 : 0) -
      (controls.keys.has('ArrowLeft') || controls.keys.has('KeyA') ? 1 : 0)
    const keyY =
      (controls.keys.has('ArrowUp') || controls.keys.has('KeyW') ? 1 : 0) -
      (controls.keys.has('ArrowDown') || controls.keys.has('KeyS') ? 1 : 0)
    const usingKeys = keyX !== 0 || keyY !== 0
    const input: Input = {
      hands: usingKeys ? [keyX, keyY] : [controls.mouse.x, controls.mouse.y],
      haul: controls.pressed || controls.keys.has('Space'),
    }

    // --- aim: where the mouse points on the floor, and which gift that is ---
    tmp.ndc.set(controls.mouse.x, controls.mouse.y)
    tmp.ray.setFromCamera(tmp.ndc, camera)
    const o = tmp.ray.ray.origin
    const d = tmp.ray.ray.direction
    if (d.y < -1e-4) {
      const s = -o.y / d.y
      controls.floor = (controls.floor ?? new Vector3()).set(o.x + d.x * s, 0, o.z + d.z * s)
      controls.hover = pickGift([controls.floor.x, 0, controls.floor.z])
    } else {
      controls.floor = null
      controls.hover = -1
    }
    if (controls.click) {
      controls.click = false
      if (sim.phase === 'aim' && controls.floor) {
        fire(sim, controls.hover, [controls.floor.x, 0, controls.floor.z])
      }
    }

    // --- physics, in small fixed steps so it is the same on any machine ---
    tmp.acc += dt
    while (tmp.acc >= DT) {
      tmp.acc -= DT
      step(sim, DT, input)
    }
    if (sim.knock && sim.knock.at !== tmp.lastKnock) {
      tmp.lastKnock = sim.knock.at
      // A knock shakes the view a little; not for visitors who asked for less motion.
      if (!calm) tmp.shake = Math.min(1, tmp.shake + Math.min(1, sim.knock.speed * 0.35))
    }
    if (sim.phase === 'busted') tmp.flash = Math.min(1, tmp.flash + dt * 4)
    else tmp.flash = Math.max(0, tmp.flash - dt * 2)

    // --- the gifts: the grabbed one hangs along the rope from its grip point ---
    const grabbed = sim.gift
    const holding = sim.phase === 'latched' || sim.phase === 'success' || sim.phase === 'busted'
    parts.pivots.forEach((entry, i) => {
      const spec = GIFTS[i]
      if (i === grabbed && holding) {
        entry.pivot.position.set(sim.p[0], sim.p[1], sim.p[2])
        tmp.dir.set(sim.p[0] - sim.hands[0], sim.p[1] - sim.hands[1], sim.p[2] - sim.hands[2]).normalize()
        tmp.q.setFromUnitVectors(tmp.down, tmp.dir)
        entry.pivot.quaternion.slerp(tmp.q, 1 - Math.exp(-14 * dt))
        const lifted = sim.p[1] - spec.attachY > 0.25
        if (lifted !== entry.lifted) {
          entry.lifted = lifted
          // Lifted objects must not cast the hearth's shadow: it magnifies into a dark block on the walls.
          entry.node.traverse((m) => {
            if (m instanceof Mesh && !m.name.includes('ContactShadow')) m.castShadow = !lifted
          })
          if (entry.contact) entry.contact.visible = !lifted
        }
      } else {
        const base = giftAttachPoint(i)
        entry.pivot.position.set(base[0], base[1], base[2])
        entry.pivot.quaternion.identity()
        if (entry.lifted) {
          entry.lifted = false
          entry.node.traverse((m) => {
            if (m instanceof Mesh && !m.name.includes('ContactShadow')) m.castShadow = true
          })
          if (entry.contact) entry.contact.visible = true
        }
      }
    })

    // --- the hook ---
    const hook = parts.hook
    let claw = CLAW_OPEN
    if (holding && grabbed >= 0) {
      const pivot = parts.pivots[grabbed].pivot
      if (hook.parent !== pivot) {
        pivot.add(hook)
        hook.position.set(0, 0.45, 0)
        hook.quaternion.identity()
        tmp.latchedAt = state.clock.elapsedTime
      }
      const closed = CLAW_CLOSED[grabbed][0]
      claw = mix(CLAW_OPEN, closed, smooth((state.clock.elapsedTime - tmp.latchedAt) / 0.3))
      hook.rotation.y = GIFTS[grabbed].yaw
    } else {
      if (hook.parent !== scene) {
        scene.add(hook)
        tmp.latchedAt = -1
      }
      let at: Point
      if (sim.phase === 'flying') {
        at = flightPoint(sim.flight)
        // Tilts toward where it is going, like a thrown thing.
        hook.rotation.set((sim.flight.to[2] - sim.hands[2]) * 0.02, 0, -(sim.flight.to[0] - sim.hands[0]) * 0.02)
      } else if (sim.phase === 'missed') {
        const t = smooth(sim.flight.t)
        at = [
          mix(sim.flight.to[0], sim.hands[0], t),
          mix(sim.flight.to[1] + 0.45, sim.hands[1] - 0.8, t),
          mix(sim.flight.to[2], sim.hands[2], t),
        ]
        hook.rotation.set(0, 0, 0)
      } else {
        // Waiting: it dangles a little below the hands and sways with them.
        tmp.swayX += ((sim.hands[0] - ANCHOR[0]) * 0.3 - tmp.swayX) * (1 - Math.exp(-4 * dt))
        tmp.swayZ += ((sim.hands[2] - ANCHOR[2]) * 0.3 - tmp.swayZ) * (1 - Math.exp(-4 * dt))
        at = [sim.hands[0] - tmp.swayX * 0.4, sim.hands[1] - 0.75, sim.hands[2] - tmp.swayZ * 0.4]
        hook.rotation.set(
          Math.sin(state.clock.elapsedTime * 1.3) * 0.03,
          0,
          Math.cos(state.clock.elapsedTime * 1.1) * 0.03,
        )
      }
      hook.position.set(at[0], at[1], at[2])
    }
    parts.claws.forEach((c) => (c.rotation.z = -claw))

    // --- the rope, from the hands to the hook's eye ---
    hook.getWorldPosition(tmp.v)
    tmp.top[0] = sim.hands[0]
    tmp.top[1] = sim.hands[1]
    tmp.top[2] = sim.hands[2]
    tmp.eye[0] = tmp.v.x
    tmp.eye[1] = tmp.v.y
    tmp.eye[2] = tmp.v.z
    const chord = Math.hypot(tmp.eye[0] - tmp.top[0], tmp.eye[1] - tmp.top[1], tmp.eye[2] - tmp.top[2])
    let sag = 0.05
    if (sim.phase === 'latched' || sim.phase === 'success' || sim.phase === 'busted')
      sag = Math.max(0, sim.length - chord) * 0.9 + 0.015
    else if (sim.phase === 'flying') sag = 0.5 * (1 - sim.flight.t)
    else if (sim.phase === 'missed') sag = 0.35 * (1 - sim.flight.t) + 0.2
    updateRope(parts.geometry, tmp.top, tmp.eye, sag, [sim.v[0] * 0.03, sim.v[2] * 0.03])

    // --- hover ring on the floor under the gift being aimed at ---
    if (ring.current) {
      const show = sim.phase === 'aim' && controls.hover >= 0
      ring.current.visible = show
      if (show) {
        const base = giftAttachPoint(controls.hover)
        ring.current.position.set(base[0], 0.03, base[2])
        const pulse = 1 + Math.sin(state.clock.elapsedTime * 5) * 0.05
        ring.current.scale.setScalar(GIFTS[controls.hover].radius * 1.7 * pulse)
      }
    }

    // --- the light: the house's colour, its flicker, and a flash when the owner switches the lights on ---
    if (hearth.current) {
      const t = state.clock.elapsedTime
      const flicker =
        1 + preset.flicker * (Math.sin(t * 17) * 0.5 + Math.sin(t * 31 + 1) * 0.3) + preset.pulse * Math.sin(t * 2.4)
      hearth.current.intensity = 18 * preset.intensity * flicker + tmp.flash * 60
      hearth.current.position.set(Math.sin(t * 0.6) * preset.drift, 1.45, Math.cos(t * 0.5) * preset.drift)
    }
    if (embers)
      embers.emissiveIntensity =
        embersBase.current *
        (0.85 + 0.15 * Math.sin(state.clock.elapsedTime * 9) * Math.sin(state.clock.elapsedTime * 3.3))

    // --- the camera: from just under the opening, leaning a little with the mouse and toward the gift ---
    tmp.shake *= Math.exp(-6 * dt)
    const follow = holding && grabbed >= 0 ? 0.35 : 0
    const targetLook = tmp.v.set(
      mix(LOOK_BASE.x, sim.p[0], follow),
      mix(LOOK_BASE.y, Math.min(sim.p[1], 6), follow),
      mix(LOOK_BASE.z, sim.p[2], follow),
    )
    tmp.look.lerp(targetLook, 1 - Math.exp(-2.5 * dt))
    tmp.cam.set(CAMERA_START.x + controls.mouse.x * 0.12, CAMERA_START.y + controls.mouse.y * 0.06, CAMERA_START.z)
    camera.position.set(
      tmp.cam.x + Math.sin(state.clock.elapsedTime * 63) * 0.02 * tmp.shake,
      tmp.cam.y + Math.sin(state.clock.elapsedTime * 71) * 0.02 * tmp.shake,
      tmp.cam.z,
    )
    camera.lookAt(tmp.look)
    void size
  })

  return (
    <>
      <primitive object={shaft.scene} />
      {parts.pivots.map((entry, i) => (
        <primitive key={i} object={entry.pivot} />
      ))}
      <primitive object={parts.rope} />
      <pointLight
        ref={hearth}
        position={[0, 1.45, 0]}
        color={preset.color}
        intensity={18}
        decay={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={14}
        shadow-bias={-0.0008}
        shadow-normalBias={0.04}
        shadow-intensity={0.88}
      />
      {/* An unshadowed warm fill rising from the hearth floor, and a dim hemisphere: the 3D track's recipe. */}
      <pointLight color="#ff6a2a" intensity={0.9} distance={7} decay={2} position={[0, 0.25, 0]} />
      <hemisphereLight args={['#1a2236', '#3a1a0c', 0.18]} />
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.82, 1, 48]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={0.55} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  )
}

/** Scene 2: the view down the chimney, five gifts, a hook on a rope. Loads its own files when opened. */
export default function Cerobong({ house, open, onLeave }: Props) {
  const debug = useMemo(() => readDebug(window.location.search), [])
  const index = Math.max(0, HOUSES.indexOf(house))
  const look = useMemo(() => houseLook(house >= 0 ? index : 0), [house, index])
  const difficulty = debug.difficulty ?? look.difficulty
  const simRef = useRef<Sim>(createSim(Math.floor(Math.random() * 1000) + 1, difficulty))
  const [round, setRound] = useState(0)

  const controls = useMemo<Controls>(
    () => ({ mouse: { x: 0, y: 0 }, pressed: false, keys: new Set(), click: false, hover: -1, floor: null }),
    [],
  )

  useEffect(() => {
    // Debug starts: a pre-set noise level, or a gift already hooked.
    if (debug.noise !== null) simRef.current.noise = Math.min(0.95, Math.max(0, debug.noise))
  }, [debug])

  useEffect(() => {
    const move = (e: PointerEvent) => {
      controls.mouse.x = (e.clientX / window.innerWidth) * 2 - 1
      controls.mouse.y = 1 - (e.clientY / window.innerHeight) * 2
    }
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return
      controls.pressed = true
      controls.click = true
    }
    const up = () => (controls.pressed = false)
    const keyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      controls.keys.add(e.code)
      const n = Number(e.key)
      if (n >= 1 && n <= 5 && simRef.current.phase === 'aim') fire(simRef.current, n - 1)
      if (e.code === 'KeyR') {
        reset(simRef.current)
        setRound((r) => r + 1)
      }
      if (e.code === 'Escape') onLeave()
    }
    const keyUp = (e: KeyboardEvent) => controls.keys.delete(e.code)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
    }
  }, [controls, onLeave])

  // Debug: ?gift=N throws the hook at that gift as soon as the scene is up.
  useEffect(() => {
    if (debug.gift === null) return
    const timer = setInterval(() => {
      if (simRef.current.phase === 'aim' && debug.gift! >= 0 && debug.gift! < GIFTS.length) {
        fire(simRef.current, debug.gift!)
        clearInterval(timer)
      }
    }, 300)
    return () => clearInterval(timer)
  }, [debug, round])

  return (
    <div className="chimney" data-open={open}>
      <Canvas
        shadows="percentage"
        dpr={Math.min(window.devicePixelRatio, 1.5)}
        camera={{ position: CAMERA_START.toArray(), fov: 56, near: 0.05, far: 60 }}
        gl={{ toneMapping: NoToneMapping, antialias: false, stencil: false, powerPreference: 'high-performance' }}
        onCreated={({ camera }) => camera.lookAt(LOOK_BASE)}
      >
        <color attach="background" args={['#050302']} />
        <World key={round} simRef={simRef} controls={controls} preset={look.preset} slowOk={debug.panel} />
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={0.8} intensity={0.7} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette offset={0.25} darkness={0.75} />
          <SMAA />
        </EffectComposer>
      </Canvas>
      <Hud
        simRef={simRef}
        controls={controls}
        house={house}
        difficulty={difficulty}
        debug={debug.panel}
        onRetry={() => {
          reset(simRef.current)
          simRef.current.difficulty = difficulty
          setRound((r) => r + 1)
        }}
        onLeave={onLeave}
      />
    </div>
  )
}

export { TUNING }
