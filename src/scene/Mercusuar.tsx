import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
} from 'three'
import { beamAngle, beamFlare, LIGHTHOUSE_HEIGHT, LIGHTHOUSE_SPOT } from '../lib/lighthouse'
import { beam, type Maps, snowyMaterial, tint, useMaps } from './materials'
import { groundAt, radialTexture } from './stage'

const SHAFT = LIGHTHOUSE_HEIGHT * 0.7
const GALLERY = SHAFT + 0.1
const LAMP = GALLERY + 0.42
const BEAM_LENGTH = 17

const beamShader = {
  vertexShader: /* glsl */ `
    varying float vAlong;
    varying vec3 vNormalView;
    varying vec3 vView;
    void main() {
      // The cone's far end is the top of the cylinder it was made from.
      vAlong = uv.y;
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vView = view.xyz;
      vNormalView = normalMatrix * normal;
      gl_Position = projectionMatrix * view;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float strength;
    varying float vAlong;
    varying vec3 vNormalView;
    varying vec3 vView;
    void main() {
      // Thickest through the middle of the cone, vanishing at its edges and far end.
      float through = pow(abs(dot(normalize(vNormalView), normalize(vView))), 2.4);
      float fade = pow(1.0 - vAlong, 1.6) * smoothstep(0.0, 0.03, vAlong);
      gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * through * fade * strength, 1.0);
    }
  `,
}

function beamMesh(length: number, spread: number) {
  const geometry = new CylinderGeometry(spread, 0.14, length, 40, 24, true)
  // Lay the cone along +x with its narrow end at the lamp.
  geometry.rotateZ(-Math.PI / 2)
  geometry.translate(length / 2, 0, 0)
  return geometry
}

const beamMaterial = (strength: number) =>
  new ShaderMaterial({
    ...beamShader,
    uniforms: { strength: { value: strength } },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  })

function Menara({ maps }: { maps: Maps }) {
  const parts = useMemo(() => {
    const night = { moonlit: true, lantern: false } as const
    const stone = snowyMaterial(
      maps,
      { map: maps.dinding1.color, normalMap: maps.dinding1.normal, color: tint('#c9cdd8'), roughness: 0.9 },
      { from: 0.72, to: 0.95, ...night },
    )
    const iron = snowyMaterial(maps, { color: tint('#171a24'), roughness: 0.6 }, { from: 0.6, to: 0.9, ...night })
    // A gently waisted tower with a flared foot.
    const profile = [
      [0.86, -0.7], [0.78, 0], [0.64, 0.25], [0.57, SHAFT * 0.35], [0.46, SHAFT * 0.72], [0.4, SHAFT - 0.12], [0.5, SHAFT],
    ].map(([r, y]) => new Vector2(r, y))
    const shaft = new LatheGeometry(profile, 40)
    const uv = shaft.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4)
    return { stone, iron, shaft }
  }, [maps])

  const { stone, iron, shaft } = parts
  const posts = Array.from({ length: 14 }, (_, i) => (i / 14) * Math.PI * 2)
  const mullions = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2)

  return (
    <group>
      <mesh geometry={shaft} material={stone} castShadow receiveShadow />
      {[0.3, 0.55, 0.8].map((h, i) => (
        <mesh key={h} position={[Math.sin(i * 0.5 - 0.3) * 0.5 * (1 - h * 0.25), SHAFT * h, Math.cos(i * 0.5 - 0.3) * 0.53 * (1 - h * 0.25)]}>
          <boxGeometry args={[0.1, 0.2, 0.06]} />
          <meshBasicMaterial color={[3, 2, 0.9]} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, GALLERY - 0.04, 0]} material={stone} castShadow>
        <cylinderGeometry args={[0.66, 0.56, 0.12, 32]} />
      </mesh>
      {posts.map((a) => (
        <mesh key={a} position={[Math.sin(a) * 0.62, GALLERY + 0.14, Math.cos(a) * 0.62]} material={iron}>
          <boxGeometry args={[0.025, 0.26, 0.025]} />
        </mesh>
      ))}
      <mesh position={[0, GALLERY + 0.27, 0]} rotation={[Math.PI / 2, 0, 0]} material={iron}>
        <torusGeometry args={[0.62, 0.018, 6, 40]} />
      </mesh>
      <mesh position={[0, LAMP, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.52, 24]} />
        <meshBasicMaterial color={new Color(2.6, 2.1, 1.3)} toneMapped={false} />
      </mesh>
      {mullions.map((a) => (
        <mesh key={a} position={[Math.sin(a) * 0.31, LAMP, Math.cos(a) * 0.31]} material={iron}>
          <boxGeometry args={[0.03, 0.54, 0.03]} />
        </mesh>
      ))}
      <mesh position={[0, LAMP + 0.3, 0]} material={iron}>
        <cylinderGeometry args={[0.42, 0.42, 0.07, 24]} />
      </mesh>
      <mesh position={[0, LAMP + 0.33, 0]} scale={[1, 0.85, 1]} material={iron} castShadow>
        <sphereGeometry args={[0.38, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position={[0, LAMP + 0.76, 0]} material={iron}>
        <cylinderGeometry args={[0.015, 0.03, 0.3, 8]} />
      </mesh>
    </group>
  )
}

/** The lighthouse on the left ridge, sweeping its beam across the valley. */
export function Mercusuar() {
  const maps = useMaps()
  const rotor = useRef<Group>(null)
  const flare = useRef<Sprite>(null)
  const light = useMemo(
    () => ({
      main: beamMesh(BEAM_LENGTH, 1.5),
      core: beamMesh(BEAM_LENGTH * 0.8, 0.6),
      back: beamMesh(BEAM_LENGTH * 0.45, 0.8),
      soft: beamMaterial(0.2),
      bright: beamMaterial(0.26),
      faint: beamMaterial(0.09),
      glow: radialTexture([[0, 'rgba(255,244,222,1)'], [0.16, 'rgba(255,214,160,0.45)'], [1, 'rgba(255,180,110,0)']]),
    }),
    [],
  )
  const toCamera = useMemo(() => new Vector3(), [])

  const [x, z] = LIGHTHOUSE_SPOT
  const y = groundAt(x, z) - 0.15

  useFrame((state) => {
    const angle = beamAngle(state.clock.elapsedTime)
    if (rotor.current) rotor.current.rotation.y = angle
    // The cone points along +x before turning.
    const direction: [number, number, number] = [Math.cos(angle), 0, -Math.sin(angle)]
    beam.origin.value.set(x, y + LAMP, z)
    beam.direction.value.set(...direction)
    if (flare.current) {
      toCamera.copy(state.camera.position).sub(beam.origin.value).setY(0)
      const amount = beamFlare(direction, toCamera.toArray())
      flare.current.scale.setScalar(2.2 + amount * 7)
      ;(flare.current.material as SpriteMaterial).opacity = 0.7 + amount * 0.3
    }
  })

  return (
    <group position={[x, y, z]}>
      <Menara maps={maps} />
      <group ref={rotor} position={[0, LAMP, 0]}>
        <group rotation={[0, 0, -0.025]}>
          <mesh geometry={light.main} material={light.soft} />
          <mesh geometry={light.core} material={light.bright} />
        </group>
        <mesh geometry={light.back} material={light.faint} rotation={[0, Math.PI, 0]} />
      </group>
      <sprite ref={flare} position={[0, LAMP, 0]} scale={2.2}>
        <spriteMaterial map={light.glow} blending={AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
    </group>
  )
}
