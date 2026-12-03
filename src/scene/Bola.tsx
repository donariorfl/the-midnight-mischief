import { Html, RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, Group, LatheGeometry, MathUtils, Mesh, PointLight, ShaderMaterial, Sprite, SpriteMaterial, Vector2, Vector3 } from 'three'
import { usePointer } from '../lib/pointer'
import { live, ORB_POSITION, ORB_RADIUS } from './ritualState'
import { groundAt, radialTexture } from './stage'

const FLAKES = 520
/** How close the cursor has to be, in world units, before the globe is drawn to it, and how far it goes. */
const MAGNET_REACH = 3.6
const MAGNET_PULL = 0.5

const flakeMaterial = () =>
  new ShaderMaterial({
    uniforms: { swirl: { value: 0 }, charge: { value: 0 }, pixelRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float swirl;
      uniform float charge;
      uniform float pixelRatio;
      attribute vec4 seed;
      void main() {
        float y = mod(seed.y - swirl * (0.05 + seed.w * 0.08), 1.0) * 1.55 - 0.65;
        float angle = seed.x * 6.2831853 + swirl * (0.35 + seed.w * 0.7);
        float room = sqrt(max(0.0, 0.84 - y * y));
        float radius = room * sqrt(seed.z);
        vec3 p = vec3(cos(angle) * radius, y, sin(angle) * radius);
        // The storm: flakes fling up and about as the charge builds.
        p += charge * 0.22 * vec3(sin(swirl * 3.1 + seed.x * 40.0), sin(swirl * 2.3 + seed.y * 40.0), cos(swirl * 2.7 + seed.z * 40.0));
        float reach = length(p);
        if (reach > 0.93) p *= 0.93 / reach;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (1.0 + seed.w * seed.w * 3.6) * pixelRatio * 12.0 / -view.z;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float charge;
      void main() {
        float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
        if (a < 0.02) discard;
        gl_FragColor = vec4(mix(vec3(0.95, 0.97, 1.0), vec3(1.7, 1.45, 1.1), charge), a * 0.9);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  })

/** Red box, green ribbon. */
function Kado() {
  const red = <meshStandardMaterial color="#b81422" emissive="#5c040c" emissiveIntensity={0.7} roughness={0.32} metalness={0.1} />
  const green = <meshStandardMaterial color="#128a41" emissive="#043d1b" emissiveIntensity={0.8} roughness={0.28} metalness={0.25} />
  return (
    <group>
      <RoundedBox args={[0.58, 0.43, 0.58]} radius={0.035} smoothness={4}>
        {red}
      </RoundedBox>
      <RoundedBox args={[0.65, 0.13, 0.65]} radius={0.03} smoothness={4} position={[0, 0.255, 0]}>
        {red}
      </RoundedBox>
      {[0, Math.PI / 2].map((turn) => (
        <group key={turn} rotation={[0, turn, 0]}>
          <mesh>
            <boxGeometry args={[0.11, 0.44, 0.59]} />
            {green}
          </mesh>
          <mesh position={[0, 0.255, 0]}>
            <boxGeometry args={[0.11, 0.145, 0.665]} />
            {green}
          </mesh>
        </group>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.105, 0.39, 0]} rotation={[Math.PI / 2.4, side * 0.5, 0]} scale={[1, 0.65, 1]}>
          <torusGeometry args={[0.105, 0.03, 10, 28]} />
          {green}
        </mesh>
      ))}
      <mesh position={[0, 0.345, 0]}>
        <sphereGeometry args={[0.057, 16, 12]} />
        {green}
      </mesh>
    </group>
  )
}

/** Turned dark wood with two brass rings. */
function Alas() {
  const wood = useMemo(
    () =>
      new LatheGeometry(
        [[0, -1.2], [0.86, -1.2], [0.88, -1.14], [0.8, -1.1], [0.76, -1.02], [0.79, -0.94], [0.72, -0.86], [0.66, -0.8], [0.58, -0.78]].map(
          ([x, y]) => new Vector2(x, y),
        ),
        56,
      ),
    [],
  )
  const brass = <meshStandardMaterial color="#c79a52" emissive="#2e1f08" roughness={0.28} metalness={0.85} />
  return (
    <group>
      <mesh geometry={wood}>
        <meshStandardMaterial color="#4a2616" emissive="#140804" roughness={0.38} metalness={0.15} />
      </mesh>
      <mesh position={[0, -0.815, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.65, 0.028, 12, 64]} />
        {brass}
      </mesh>
      <mesh position={[0, -1.13, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.85, 0.022, 12, 64]} />
        {brass}
      </mesh>
    </group>
  )
}

export function Bola() {
  const root = useRef<Group>(null)
  const body = useRef<Group>(null)
  const gift = useRef<Group>(null)
  const lamp = useRef<PointLight>(null)
  const halo = useRef<Sprite>(null)
  const flash = useRef<Sprite>(null)
  const shade = useRef<Mesh>(null)
  const label = useRef<HTMLDivElement>(null)
  const hover = useRef(false)
  const size = useRef(1)
  const magnet = useMemo(() => ({ offset: new Vector2(), ray: new Vector3(), hit: new Vector3() }), [])
  const pointer = usePointer()

  const parts = useMemo(
    () => ({
      flakes: flakeMaterial(),
      seeds: Float32Array.from({ length: FLAKES * 4 }, () => Math.random()),
      positions: new Float32Array(FLAKES * 3),
      glow: radialTexture([[0, 'rgba(255,232,196,1)'], [0.25, 'rgba(255,186,110,0.45)'], [1, 'rgba(255,150,80,0)']]),
      burst: radialTexture([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,226,170,0.7)'], [1, 'rgba(255,190,120,0)']]),
      shadow: radialTexture([[0, 'rgba(8,14,36,0.7)'], [0.6, 'rgba(8,14,36,0.3)'], [1, 'rgba(8,14,36,0)']]),
    }),
    [],
  )

  const setHover = (over: boolean) => {
    hover.current = over
    document.body.style.cursor = over ? 'pointer' : ''
  }

  useFrame((state, dt) => {
    if (!root.current || !body.current || !gift.current || !lamp.current) return
    const time = state.clock.elapsedTime
    const step = Math.min(dt, 0.05)
    const { charge, phase, since } = live.ritual
    const gone = phase === 'stopping' || phase === 'locked'

    // Drawn a little toward a cursor that comes near.
    let pullX = 0
    let pullY = 0
    const ndc = pointer.current
    if (ndc && !live.calm) {
      const camera = state.camera
      magnet.ray.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize()
      magnet.hit.copy(camera.position).addScaledVector(magnet.ray, (ORB_POSITION[2] - camera.position.z) / magnet.ray.z)
      const dx = magnet.hit.x - ORB_POSITION[0]
      const dy = magnet.hit.y - ORB_POSITION[1]
      const near = Math.max(0, 1 - Math.hypot(dx, dy) / MAGNET_REACH)
      const strength = near * 0.55 * Math.min(1, MAGNET_PULL / Math.max(Math.hypot(dx, dy) * near * 0.55, 1e-4))
      pullX = dx * strength
      pullY = dy * strength
    }
    magnet.offset.x = MathUtils.damp(magnet.offset.x, pullX, 3.5, step)
    magnet.offset.y = MathUtils.damp(magnet.offset.y, pullY, 3.5, step)

    // Floats, and trembles harder as it fills.
    const shake = phase === 'rolling' ? charge * charge * 0.05 : 0
    root.current.position.set(
      ORB_POSITION[0] + magnet.offset.x + Math.sin(time * 41) * shake,
      ORB_POSITION[1] + magnet.offset.y + Math.sin(time * 0.9) * 0.07 + Math.sin(time * 53) * shake,
      ORB_POSITION[2],
    )
    root.current.rotation.z = MathUtils.damp(root.current.rotation.z, -magnet.offset.x * 0.35, 4, step)

    // Bursts into light on release; grows back once the village wakes.
    if (phase === 'stopping' && since < 0.15) size.current = 1.05 + since * 1.8
    else size.current = MathUtils.damp(size.current, gone ? 0 : 1 + (phase === 'rolling' ? charge * 0.09 : 0), gone ? 18 : 5, step)
    body.current.scale.setScalar(size.current)
    live.orb.copy(root.current.position)
    live.orbSize = size.current < 0.04 ? 0 : size.current

    gift.current.rotation.y += step * (0.4 + (phase === 'rolling' ? charge * 5 : 0))
    gift.current.position.y = -0.16 + Math.sin(time * 1.4) * 0.03 + (phase === 'rolling' ? charge * 0.14 : 0)

    parts.flakes.uniforms.swirl.value += step * (0.45 + (phase === 'rolling' ? charge * charge * 6 : 0))
    parts.flakes.uniforms.charge.value = phase === 'rolling' ? charge : 0
    parts.flakes.uniforms.pixelRatio.value = state.viewport.dpr

    const burstLight = phase === 'stopping' ? Math.exp(-since * 2.4) : 0
    lamp.current.intensity =
      burstLight * 55 + (gone ? 0 : 0.8 + (phase === 'rolling' ? charge * charge * 4.5 : 0) + (hover.current ? 0.7 : 0))
    if (halo.current) {
      halo.current.scale.setScalar(3 + charge * 2.2)
      ;(halo.current.material as SpriteMaterial).opacity = gone ? 0 : 0.05 + (phase === 'rolling' ? charge * charge * 0.16 : 0)
    }
    if (flash.current) {
      flash.current.visible = burstLight > 0.02
      flash.current.scale.setScalar(2 + since * 16)
      ;(flash.current.material as SpriteMaterial).opacity = burstLight
    }
    if (shade.current) shade.current.scale.setScalar(Math.max(0.001, size.current) * (1 - magnet.offset.y * 0.3))
    if (shade.current) shade.current.position.x = ORB_POSITION[0] + magnet.offset.x
    if (label.current) {
      const text = phase === 'rolling' ? 'Release to stop' : phase === 'idle' || phase === 'draining' ? 'Hold' : ''
      if (label.current.textContent !== text) label.current.textContent = text
      label.current.style.setProperty('--charge', String(phase === 'rolling' ? charge : 0))
    }
  })

  return (
    <>
      <mesh
        ref={shade}
        position={[ORB_POSITION[0], groundAt(ORB_POSITION[0], ORB_POSITION[2]) + 0.04, ORB_POSITION[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={1}
      >
        <planeGeometry args={[2.8, 2.4]} />
        <meshBasicMaterial map={parts.shadow} transparent depthWrite={false} />
      </mesh>

      <group ref={root} position={ORB_POSITION}>
        <group ref={body}>
          <group ref={gift} position={[0, -0.16, 0]}>
            <Kado />
          </group>
          {/* Snow filling the bottom of the globe. */}
          <mesh>
            <sphereGeometry args={[0.955, 40, 16, 0, Math.PI * 2, Math.PI * 0.7, Math.PI * 0.3]} />
            <meshStandardMaterial color="#c9d6f4" emissive="#1c2742" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.562, 0]} scale={[1, 0.23, 1]}>
            <sphereGeometry args={[0.772, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#d6e2fb" emissive="#222e4c" roughness={0.75} />
          </mesh>
          <points frustumCulled={false} material={parts.flakes} renderOrder={2}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[parts.positions, 3]} />
              <bufferAttribute attach="attributes-seed" args={[parts.seeds, 4]} />
            </bufferGeometry>
          </points>
          <Alas />
        </group>

        <pointLight ref={lamp} position={[0, 0.35, 0.2]} color="#ffc486" intensity={0.8} distance={11} decay={1.6} />
        <sprite ref={halo} scale={3} renderOrder={1}>
          <spriteMaterial map={parts.glow} opacity={0.05} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </sprite>
        <sprite ref={flash} visible={false} renderOrder={4}>
          <spriteMaterial map={parts.burst} blending={AdditiveBlending} depthWrite={false} depthTest={false} toneMapped={false} />
        </sprite>

        {/* A roomier target than the glass itself, easy to hit with a thumb. */}
        <mesh
          onPointerOver={() => setHover(true)}
          onPointerOut={() => setHover(false)}
          onPointerDown={(event) => {
            event.stopPropagation()
            live.held = true
          }}
        >
          <sphereGeometry args={[ORB_RADIUS * 1.2, 16, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <Html position={[0, -ORB_RADIUS - 0.66, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div ref={label} className="tahan">
            Hold
          </div>
        </Html>
      </group>
    </>
  )
}
