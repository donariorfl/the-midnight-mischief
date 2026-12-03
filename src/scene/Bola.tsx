import { Html, RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  Group,
  MathUtils,
  PointLight,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
} from 'three'
import { usePointer } from '../lib/pointer'
import { moonDirection } from './materials'
import { live, ORB_POSITION, ORB_RADIUS } from './ritualState'
import { radialTexture } from './stage'

const FLAKES = 320

const glassMaterial = () =>
  new ShaderMaterial({
    uniforms: { moonDirection, charge: { value: 0 }, hover: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 moonDirection;
      uniform float charge;
      uniform float hover;
      varying vec3 vNormalWorld;
      varying vec3 vWorld;
      void main() {
        vec3 n = normalize(vNormalWorld);
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 r = reflect(-v, n);
        float rim = pow(1.0 - abs(dot(n, v)), 2.6);
        // What the glass mirrors: bright sky above, the snow below.
        vec3 mirrored = mix(vec3(0.55, 0.62, 0.85), vec3(0.12, 0.2, 0.42), smoothstep(-0.35, 0.35, r.y));
        float moon = pow(max(dot(r, moonDirection), 0.0), 60.0);
        float soft = pow(max(dot(r, normalize(vec3(-0.45, 0.65, 0.6))), 0.0), 180.0) * 2.2
          + pow(max(dot(r, normalize(vec3(0.55, 0.35, 0.75))), 0.0), 600.0) * 1.6;
        float edge = pow(1.0 - abs(dot(n, v)), 8.0);
        vec3 warm = vec3(1.0, 0.7, 0.35);
        vec3 color = mirrored * (rim * (1.15 + hover * 0.5)) + vec3(0.85, 0.92, 1.0) * (soft + moon * 1.4 + edge * 0.9)
          + warm * rim * charge * 2.2;
        float alpha = clamp(0.045 + rim * 0.75 + soft + moon + edge * 0.5, 0.0, 1.0);
        gl_FragColor = vec4(color / max(alpha, 0.35), alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  })

const flakeMaterial = () =>
  new ShaderMaterial({
    uniforms: { swirl: { value: 0 }, charge: { value: 0 }, pixelRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float swirl;
      uniform float charge;
      uniform float pixelRatio;
      attribute vec4 seed;
      void main() {
        float y = mod(seed.y - swirl * (0.05 + seed.w * 0.08), 1.0) * 1.7 - 0.85;
        float angle = seed.x * 6.2831853 + swirl * (0.35 + seed.w * 0.7);
        float room = sqrt(max(0.0, 0.84 - y * y));
        float radius = room * sqrt(seed.z);
        vec3 p = vec3(cos(angle) * radius, y, sin(angle) * radius);
        // The storm: flakes fling up and about as the charge builds.
        p += charge * 0.22 * vec3(sin(swirl * 3.1 + seed.x * 40.0), sin(swirl * 2.3 + seed.y * 40.0), cos(swirl * 2.7 + seed.z * 40.0));
        float reach = length(p);
        if (reach > 0.93) p *= 0.93 / reach;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (1.6 + seed.w * 2.6) * pixelRatio * 12.0 / -view.z;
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
  const red = <meshStandardMaterial color="#b81422" emissive="#5c040c" emissiveIntensity={0.7} roughness={0.42} />
  const green = <meshStandardMaterial color="#128a41" emissive="#043d1b" emissiveIntensity={0.8} roughness={0.35} metalness={0.15} />
  return (
    <group>
      <RoundedBox args={[0.62, 0.46, 0.62]} radius={0.035} smoothness={4}>
        {red}
      </RoundedBox>
      <RoundedBox args={[0.69, 0.14, 0.69]} radius={0.03} smoothness={4} position={[0, 0.27, 0]}>
        {red}
      </RoundedBox>
      {[0, Math.PI / 2].map((turn) => (
        <group key={turn} rotation={[0, turn, 0]}>
          <mesh>
            <boxGeometry args={[0.12, 0.47, 0.63]} />
            {green}
          </mesh>
          <mesh position={[0, 0.27, 0]}>
            <boxGeometry args={[0.12, 0.155, 0.705]} />
            {green}
          </mesh>
        </group>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.11, 0.42, 0]} rotation={[Math.PI / 2.4, side * 0.5, 0]} scale={[1, 0.65, 1]}>
          <torusGeometry args={[0.11, 0.032, 10, 28]} />
          {green}
        </mesh>
      ))}
      <mesh position={[0, 0.37, 0]}>
        <sphereGeometry args={[0.06, 16, 12]} />
        {green}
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
  const label = useRef<HTMLDivElement>(null)
  const hover = useRef(false)
  const pointer = usePointer()

  const parts = useMemo(() => {
    const seeds = Float32Array.from({ length: FLAKES * 4 }, () => Math.random())
    return {
      glass: glassMaterial(),
      flakes: flakeMaterial(),
      seeds,
      positions: new Float32Array(FLAKES * 3),
      glow: radialTexture([[0, 'rgba(255,232,196,1)'], [0.25, 'rgba(255,186,110,0.45)'], [1, 'rgba(255,150,80,0)']]),
      burst: radialTexture([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,226,170,0.7)'], [1, 'rgba(255,190,120,0)']]),
    }
  }, [])

  const setHover = (over: boolean) => {
    hover.current = over
    document.body.style.cursor = over ? 'pointer' : ''
  }

  useFrame((state, dt) => {
    if (!root.current || !body.current || !gift.current || !lamp.current) return
    const time = state.clock.elapsedTime
    const step = Math.min(dt, 0.05)
    const { charge, phase, since } = live.ritual
    const bursting = phase === 'burst'

    // Floats, leans toward the cursor, and trembles harder as it fills.
    const shake = bursting ? 0 : charge * charge * 0.045
    root.current.position.set(
      ORB_POSITION[0] + Math.sin(time * 41) * shake,
      ORB_POSITION[1] + Math.sin(time * 0.9) * 0.07 + Math.sin(time * 53) * shake,
      ORB_POSITION[2],
    )
    const lean = hover.current || live.held ? pointer.current : null
    root.current.rotation.z = MathUtils.damp(root.current.rotation.z, lean ? -lean.x * 0.25 : 0, 4, step)
    root.current.rotation.x = MathUtils.damp(root.current.rotation.x, lean ? -(lean.y + 0.35) * 0.18 : 0, 4, step)

    // Bursts into light, then grows back.
    const size = bursting ? Math.max(0, since < 0.18 ? 1 + since * 1.5 : since > 2.6 ? (since - 2.6) / 0.9 : 0) : 1 + charge * 0.08
    body.current.scale.setScalar(size)
    gift.current.rotation.y += step * (0.4 + charge * 5)
    gift.current.position.y = -0.2 + Math.sin(time * 1.4) * 0.03 + charge * 0.14

    parts.glass.uniforms.charge.value = bursting ? 0 : charge
    parts.glass.uniforms.hover.value = MathUtils.damp(parts.glass.uniforms.hover.value, hover.current ? 1 : 0, 6, step)
    parts.flakes.uniforms.swirl.value += step * (0.45 + charge * charge * 6)
    parts.flakes.uniforms.charge.value = charge
    parts.flakes.uniforms.pixelRatio.value = state.viewport.dpr

    const burstLight = bursting ? Math.exp(-since * 2.4) : 0
    lamp.current.intensity = bursting ? burstLight * 60 : 0.8 + charge * charge * 11 + (hover.current ? 0.7 : 0)
    if (halo.current) {
      halo.current.scale.setScalar(3 + charge * 2.2)
      ;(halo.current.material as SpriteMaterial).opacity = bursting ? 0 : 0.07 + charge * charge * 0.45
    }
    if (flash.current) {
      flash.current.visible = bursting
      flash.current.scale.setScalar(2 + since * 16)
      ;(flash.current.material as SpriteMaterial).opacity = burstLight
    }
    if (label.current) {
      const text = bursting ? '' : phase === 'charging' ? (charge >= 1 ? 'Lepas!' : 'Terus…') : 'Tahan'
      if (label.current.textContent !== text) label.current.textContent = text
      label.current.style.setProperty('--charge', String(charge))
    }
  })

  return (
    <group ref={root} position={ORB_POSITION}>
      <group ref={body}>
        <group ref={gift} position={[0, -0.2, 0]}>
          <Kado />
        </group>
        {/* Snow filling the bottom of the globe: the curve of the glass below, a soft drift on top. */}
        <mesh>
          <sphereGeometry args={[0.955, 40, 16, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.28]} />
          <meshStandardMaterial color="#c9d6f4" emissive="#1c2742" roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.612, 0]} scale={[1, 0.22, 1]}>
          <sphereGeometry args={[0.735, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#d6e2fb" emissive="#222e4c" roughness={0.75} />
        </mesh>
        <points frustumCulled={false} material={parts.flakes} renderOrder={2}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[parts.positions, 3]} />
            <bufferAttribute attach="attributes-seed" args={[parts.seeds, 4]} />
          </bufferGeometry>
        </points>
        <mesh material={parts.glass} renderOrder={3}>
          <sphereGeometry args={[ORB_RADIUS, 64, 48]} />
        </mesh>
      </group>

      <pointLight ref={lamp} position={[0, 0.35, 0.2]} color="#ffc486" intensity={0.8} distance={11} decay={1.6} />
      <sprite ref={halo} scale={3} renderOrder={1}>
        <spriteMaterial map={parts.glow} opacity={0.07} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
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

      <Html position={[0, -ORB_RADIUS - 0.32, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <div ref={label} className="tahan">
          Tahan
        </div>
      </Html>
    </group>
  )
}
