import { useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, BackSide, CanvasTexture, Color } from 'three'
import { moonX, skylineSlope } from '../lib/skyline'
import { moonDirection } from './materials'
import { CAMERA, groundAt, radialTexture } from './stage'

export const HORIZON = '#233352'
const ZENITH = '#04070f'
const MOON_DISTANCE = 60

const skyUniforms = {
  horizon: { value: new Color(HORIZON) },
  zenith: { value: new Color(ZENITH) },
  moonDirection,
}

const skyVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`

const skyFragment = /* glsl */ `
  uniform vec3 horizon;
  uniform vec3 zenith;
  uniform vec3 moonDirection;
  varying vec3 vWorld;
  void main() {
    vec3 direction = normalize(vWorld - cameraPosition);
    vec3 color = mix(horizon, zenith, smoothstep(-0.14, 0.12, direction.y));
    float facing = max(dot(direction, moonDirection), 0.0);
    color += vec3(0.16, 0.27, 0.5) * pow(facing, 14.0) + vec3(0.25, 0.36, 0.55) * pow(facing, 90.0);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`

/** A moon disc with faint seas and a soft edge. */
function moonTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')!
  context.filter = 'blur(2px)'
  context.fillStyle = '#f4f7ff'
  context.beginPath()
  context.arc(128, 128, 122, 0, Math.PI * 2)
  context.fill()
  context.globalCompositeOperation = 'source-atop'
  context.filter = 'blur(12px)'
  context.fillStyle = 'rgba(135,155,200,0.42)'
  for (const [x, y, r] of [[88, 92, 34], [150, 74, 20], [112, 150, 26], [170, 140, 38], [70, 150, 16]]) {
    context.beginPath()
    context.arc(x, y, r, 0, Math.PI * 2)
    context.fill()
  }
  return new CanvasTexture(canvas)
}

export function Langit({ shadowSize }: { shadowSize: number }) {
  const moon = useMemo(moonTexture, [])
  const halo = useMemo(
    () => radialTexture([[0, 'rgba(200,220,255,0.75)'], [0.18, 'rgba(130,170,255,0.28)'], [1, 'rgba(80,120,220,0)']]),
    [],
  )
  const { width, height } = useThree((state) => state.size)

  const x = moonX(width / height, MOON_DISTANCE)
  // Sit the moon's centre on the ridge in its direction, so the land hides the lower half.
  const run = Math.hypot(x, MOON_DISTANCE)
  const slope = skylineSlope(CAMERA, x / run, -MOON_DISTANCE / run, groundAt, 34)
  const position: [number, number, number] = [x, CAMERA[1] + slope * run, CAMERA[2] - MOON_DISTANCE]
  moonDirection.value.set(position[0], position[1] - CAMERA[1], position[2] - CAMERA[2]).normalize()

  return (
    <>
      <fog attach="fog" args={[HORIZON, 15, 40]} />
      <mesh scale={100} renderOrder={1}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial
          uniforms={skyUniforms}
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
          side={BackSide}
          depthWrite={false}
        />
      </mesh>
      <group position={position}>
        <sprite scale={6.2}>
          <spriteMaterial map={moon} color={[1.5, 1.55, 1.7]} depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
        <sprite scale={20}>
          <spriteMaterial map={halo} blending={AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
        <sprite scale={40} position={[0, -2, -0.5]}>
          <spriteMaterial map={halo} opacity={0.3} blending={AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
      </group>
      {/* Key light: low and from the moon's side, so every drift and stone throws a long shadow. */}
      <directionalLight
        name="bulan"
        position={[-14, 17, -5]}
        color="#a8c2ff"
        intensity={2.2}
        castShadow
        shadow-autoUpdate={false}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={3}
      />
      <hemisphereLight args={['#4a66a4', '#222a44', 1.6]} />
    </>
  )
}
