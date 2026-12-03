import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Object3D,
  PointLight,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three'
import { burstClock } from '../lib/burst'
import { Kado } from './Kado'
import { live, ORB_RADIUS } from './ritualState'
import { groundAt, radialTexture } from './stage'

const SHARDS = 260
const SPARKS = 900
const LASTS = 2.6

const random = (min: number, max: number) => min + Math.random() * (max - min)

function directions(count: number) {
  return Array.from({ length: count }, () => {
    const y = random(-0.7, 1)
    const a = random(0, Math.PI * 2)
    const r = Math.sqrt(1 - y * y)
    return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
  })
}

/** One jagged sliver of glass. */
function shardGeometry() {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.09, -0.05, 0, 0.11, -0.02, 0.01, -0.01, 0.12, -0.01]), 3))
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), 3))
  geometry.computeVertexNormals()
  return geometry
}

const shardMaterial = () =>
  new ShaderMaterial({
    uniforms: { opacity: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 corner;
      varying vec3 vCorner;
      varying vec3 vNormalWorld;
      varying vec3 vWorld;
      void main() {
        vCorner = corner;
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float opacity;
      varying vec3 vCorner;
      varying vec3 vNormalWorld;
      varying vec3 vWorld;
      void main() {
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 n = normalize(vNormalWorld);
        float facing = abs(dot(n, v));
        // Flashes as each sliver tumbles through the light.
        vec3 r = reflect(-v, n);
        float glint = pow(abs(dot(r, normalize(vec3(-0.4, 0.7, 0.55)))), 24.0);
        // Glass is nearly clear across its face: what shows is the broken edge and the glint.
        // Only one side of a sliver catches a line of light; the face holds a faint sweep of reflection.
        float edge = 1.0 - smoothstep(0.0, 0.06, vCorner.z);
        float sweep = pow(vCorner.x, 2.0) * 0.28;
        vec3 color = vec3(0.5, 0.68, 1.0) * (0.07 + sweep * 1.3 + (1.0 - facing) * 0.26 + edge * 0.8) + vec3(1.0, 0.94, 0.84) * glint * (1.8 + edge * 2.6);
        gl_FragColor = vec4(color * opacity, 1.0);
      }
    `,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  })

const sparkMaterial = () =>
  new ShaderMaterial({
    uniforms: { time: { value: 0 }, pixelRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float pixelRatio;
      attribute vec3 heading;
      attribute vec2 seed;
      varying float vAlpha;
      varying float vWarm;
      void main() {
        // Thrown hard, slowed by the air, then sinking.
        float travel = (1.0 - exp(-time * 2.6)) / 2.6;
        vec3 p = position + heading * (3.0 + seed.x * 9.0) * travel + vec3(0.0, -0.9 * time * time * seed.y, 0.0);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        vAlpha = max(0.0, 1.0 - time / (0.9 + seed.y * 1.6));
        vWarm = seed.x;
        gl_PointSize = (1.2 + seed.y * 3.4) * pixelRatio * 16.0 / -view.z;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vWarm;
      void main() {
        float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(1.2, 1.6, 2.4), vec3(2.8, 1.9, 0.9), vWarm) * a, 1.0);
      }
    `,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  })

/** The globe coming apart: glass, sparks, and the gift thrown skyward. */
export function Pecahan() {
  const group = useRef<Group>(null)
  const shards = useRef<InstancedMesh>(null)
  const gift = useRef<Group>(null)
  const trail = useRef<(Sprite | null)[]>([])
  const light = useRef<PointLight>(null)
  const origin = useMemo(() => new Vector3(), [])
  const running = useRef(false)
  const pixelRatio = useThree((state) => state.viewport.dpr)

  const parts = useMemo(() => {
    const pieces = directions(SHARDS).map((dir) => ({
      dir,
      speed: random(2.2, 7.5),
      // Long slivers and chunky bits, a few big ones: never two alike.
      size: 0.35 + Math.random() ** 3 * 2.2,
      stretch: new Vector3(random(0.3, 1.1), random(0.7, 2.3), 1),
      spin: new Vector3(random(-9, 9), random(-9, 9), random(-9, 9)),
      turn: new Vector3(random(0, 6), random(0, 6), random(0, 6)),
    }))
    const heading = new Float32Array(SPARKS * 3)
    const start = new Float32Array(SPARKS * 3)
    directions(SPARKS).forEach((dir, i) => {
      dir.toArray(heading, i * 3)
      dir.clone().multiplyScalar(random(0, ORB_RADIUS)).toArray(start, i * 3)
    })
    return {
      pieces,
      heading,
      start,
      seeds: Float32Array.from({ length: SPARKS * 2 }, () => Math.random()),
      shard: shardGeometry(),
      glass: shardMaterial(),
      sparks: sparkMaterial(),
      dummy: new Object3D(),
      glow: radialTexture([[0, 'rgba(255,244,220,1)'], [0.3, 'rgba(255,196,120,0.5)'], [1, 'rgba(255,160,80,0)']]),
    }
  }, [])

  /** Where the thrown gift is: up and away toward the village. */
  const flight = (t: number, out: Vector3) => {
    const e = Math.min(1, t / 1.5)
    return out.set(origin.x, origin.y, origin.z).add(new Vector3(0, e * 5.5 - e * e * 1.2, -e * e * 11))
  }

  useFrame(() => {
    const { phase, since } = live.ritual
    const active = phase === 'stopping' && since < LASTS
    if (!group.current || !shards.current) return
    if (active && !running.current) origin.copy(live.orb)
    running.current = active
    group.current.visible = active
    if (!active) return

    const t = burstClock(since)
    const { dummy } = parts
    const travel = (1 - Math.exp(-t * 2.1)) / 2.1
    parts.pieces.forEach((piece, i) => {
      dummy.position
        .copy(origin)
        .addScaledVector(piece.dir, ORB_RADIUS + piece.speed * travel)
        .setY(origin.y + piece.dir.y * (ORB_RADIUS + piece.speed * travel) - 2.4 * t * t)
      // Slivers that reach the snow stay on it.
      dummy.position.y = Math.max(dummy.position.y, groundAt(dummy.position.x, dummy.position.z) + 0.04)
      dummy.rotation.set(piece.turn.x + piece.spin.x * t, piece.turn.y + piece.spin.y * t, piece.turn.z + piece.spin.z * t)
      dummy.scale.copy(piece.stretch).multiplyScalar(piece.size)
      dummy.updateMatrix()
      shards.current!.setMatrixAt(i, dummy.matrix)
    })
    shards.current.instanceMatrix.needsUpdate = true
    parts.glass.uniforms.opacity.value = Math.max(0, 1 - Math.max(0, since - 1.1) / 1.4)

    parts.sparks.uniforms.time.value = t
    parts.sparks.uniforms.pixelRatio.value = pixelRatio

    if (gift.current) {
      gift.current.visible = since < 1.55
      flight(t, gift.current.position)
      gift.current.rotation.set(t * 5, t * 9, t * 3)
      gift.current.scale.setScalar(since < 0.2 ? 1 + since * 1.5 : Math.max(0.01, 1.3 - t * 0.55))
    }
    trail.current.forEach((sprite, i) => {
      if (!sprite) return
      const behind = t - i * 0.055
      sprite.visible = behind > 0.05 && since < 1.8
      if (!sprite.visible) return
      flight(behind, sprite.position)
      sprite.scale.setScalar(1.5 - i * 0.13)
      ;(sprite.material as SpriteMaterial).opacity = (1 - i / 10) * 0.4 * Math.max(0, 1 - Math.max(0, since - 1.2) / 0.6)
    })
    if (light.current) {
      light.current.position.copy(origin)
      light.current.intensity = 14 * Math.exp(-since * 4)
    }
  })

  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={shards} args={[parts.shard, parts.glass, SHARDS]} frustumCulled={false} renderOrder={5} />
      <points material={parts.sparks} frustumCulled={false} position={origin} renderOrder={5}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[parts.start, 3]} />
          <bufferAttribute attach="attributes-heading" args={[parts.heading, 3]} />
          <bufferAttribute attach="attributes-seed" args={[parts.seeds, 2]} />
        </bufferGeometry>
      </points>
      <group ref={gift}>
        <Kado />
      </group>
      {Array.from({ length: 10 }, (_, i) => (
        <sprite
          key={i}
          ref={(sprite) => {
            trail.current[i] = sprite
          }}
          renderOrder={6}
        >
          <spriteMaterial map={parts.glow} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
      <pointLight ref={light} color="#ffd9ac" intensity={0} distance={18} decay={1.5} />
    </group>
  )
}
