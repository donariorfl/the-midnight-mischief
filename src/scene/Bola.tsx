import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, Group, type Material, MathUtils, Mesh, MeshBasicMaterial, PointLight, ShaderMaterial, Sprite, SpriteMaterial, Vector2, Vector3 } from 'three'
import { usePointer } from '../lib/pointer'
import { Kado } from './Kado'
import { live, ORB_POSITION, ORB_RADIUS } from './ritualState'
import { groundAt, radialTexture } from './stage'

const FLAKES = 520
/** How close the cursor has to be, in world units, before the globe is drawn to it, and how far it goes. */
const MAGNET_REACH = 3.6
const MAGNET_PULL = 0.5

const flakeMaterial = () =>
  new ShaderMaterial({
    uniforms: { swirl: { value: 0 }, charge: { value: 0 }, pixelRatio: { value: 1 }, solid: { value: 1 } },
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
      uniform float solid;
      void main() {
        float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
        if (a < 0.02) discard;
        gl_FragColor = vec4(mix(vec3(0.95, 0.97, 1.0), vec3(1.7, 1.45, 1.1), charge), a * 0.9 * solid);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  })

export function Bola() {
  const root = useRef<Group>(null)
  const body = useRef<Group>(null)
  const gift = useRef<Group>(null)
  const lamp = useRef<PointLight>(null)
  const halo = useRef<Sprite>(null)
  const shade = useRef<Mesh>(null)
  const label = useRef<HTMLDivElement>(null)
  const hover = useRef(false)
  const magnet = useMemo(() => ({ offset: new Vector2(), ray: new Vector3(), hit: new Vector3() }), [])
  const pointer = usePointer()

  const parts = useMemo(
    () => ({
      flakes: flakeMaterial(),
      seeds: Float32Array.from({ length: FLAKES * 4 }, () => Math.random()),
      positions: new Float32Array(FLAKES * 3),
      glow: radialTexture([[0, 'rgba(255,232,196,1)'], [0.25, 'rgba(255,186,110,0.45)'], [1, 'rgba(255,150,80,0)']]),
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
    const { phase } = live.ritual
    const { energy, solid, size: scale } = live.motion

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
    const shake = energy * energy * 0.05 * solid
    root.current.position.set(
      ORB_POSITION[0] + magnet.offset.x + Math.sin(time * 41) * shake,
      ORB_POSITION[1] + magnet.offset.y + Math.sin(time * 0.9) * 0.07 + Math.sin(time * 53) * shake,
      ORB_POSITION[2],
    )
    root.current.rotation.z = MathUtils.damp(root.current.rotation.z, -magnet.offset.x * 0.35, 4, step)

    body.current.scale.setScalar(scale)
    body.current.visible = solid > 0.01
    live.orb.copy(root.current.position)

    // Melting: everything in the globe thins out while the gift turns into light.
    body.current.traverse((object) => {
      const material = (object as Mesh).material as (Material & { emissiveIntensity?: number }) | undefined
      if (!material || material instanceof ShaderMaterial) return
      material.transparent = true
      material.opacity = solid
      if (material.emissiveIntensity !== undefined) {
        material.userData.glow ??= material.emissiveIntensity
        material.emissiveIntensity = (material.userData.glow as number) + (1 - solid) * 5
      }
    })

    gift.current.rotation.y += step * (0.4 + energy * 5)
    gift.current.position.y = -0.16 + Math.sin(time * 1.4) * 0.03 + energy * 0.14

    parts.flakes.uniforms.swirl.value += step * (0.45 + energy * energy * 6)
    parts.flakes.uniforms.charge.value = energy
    parts.flakes.uniforms.solid.value = solid
    parts.flakes.uniforms.pixelRatio.value = state.viewport.dpr

    // Brightest just as it melts, then gone with it.
    const melting = solid * (1 - solid)
    lamp.current.intensity = (0.8 + energy * energy * 4.5 + (hover.current ? 0.7 : 0)) * solid + melting * 16
    if (halo.current) {
      halo.current.scale.setScalar(3 + energy * 2.2 + (1 - solid) * 2.5)
      ;(halo.current.material as SpriteMaterial).opacity = (0.05 + energy * energy * 0.16) * solid + melting * 1.1
    }
    if (shade.current) {
      shade.current.scale.setScalar(scale * (1 - magnet.offset.y * 0.3))
      shade.current.position.x = ORB_POSITION[0] + magnet.offset.x
      ;(shade.current.material as MeshBasicMaterial).opacity = solid
    }
    if (label.current) {
      // The words stay put while fading, so nothing blinks.
      const away = phase === 'stopping' || phase === 'locked'
      const text = phase === 'rolling' ? 'Release to stop' : 'Hold'
      if (!away && label.current.textContent !== text) label.current.textContent = text
      label.current.dataset.away = away ? 'yes' : ''
      label.current.style.setProperty('--charge', String(energy))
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
        </group>

        <pointLight ref={lamp} position={[0, 0.35, 0.2]} color="#ffc486" intensity={0.8} distance={11} decay={1.6} />
        <sprite ref={halo} scale={3} renderOrder={1}>
          <spriteMaterial map={parts.glow} opacity={0.05} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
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

        <Html position={[0, -ORB_RADIUS - 0.4, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div ref={label} className="tahan">
            Hold
          </div>
        </Html>
      </group>
    </>
  )
}
