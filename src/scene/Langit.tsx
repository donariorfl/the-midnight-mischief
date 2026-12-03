import { useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, BackSide, CanvasTexture, Color, PerspectiveCamera } from 'three'

export const HORIZON = '#2a3b5f'
const ZENITH = '#050914'
const MOON_DISTANCE = 60

const skyShader = {
  uniforms: { horizon: { value: new Color(HORIZON) }, zenith: { value: new Color(ZENITH) } },
  vertexShader: /* glsl */ `
    varying vec3 vDirection;
    void main() {
      vDirection = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 horizon;
    uniform vec3 zenith;
    varying vec3 vDirection;
    void main() {
      float t = smoothstep(-0.14, 0.1, vDirection.y);
      gl_FragColor = vec4(mix(horizon, zenith, t), 1.0);
      #include <colorspace_fragment>
    }
  `,
}

function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128)
  gradient.addColorStop(0, 'rgba(214,230,255,0.85)')
  gradient.addColorStop(0.2, 'rgba(150,185,255,0.35)')
  gradient.addColorStop(1, 'rgba(90,130,220,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)
  return new CanvasTexture(canvas)
}

export function Langit() {
  const glow = useMemo(glowTexture, [])
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const { width, height } = useThree((state) => state.size)

  // Keep the moon in the upper left on any screen shape.
  const halfHorizontal = Math.tan((camera.fov * Math.PI) / 360) * (width / height)
  const x = -MOON_DISTANCE * halfHorizontal * 0.55

  return (
    <>
      <fog attach="fog" args={[HORIZON, 17, 38]} />
      <mesh scale={100} renderOrder={-1}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial {...skyShader} side={BackSide} depthWrite={false} />
      </mesh>
      <group position={[x, 5, 12 - MOON_DISTANCE]}>
        <mesh>
          <circleGeometry args={[1.5, 48]} />
          <meshBasicMaterial color="#eef4ff" fog={false} toneMapped={false} />
        </mesh>
        <sprite scale={16} position={[0, 0, -0.5]}>
          <spriteMaterial map={glow} blending={AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
      </group>
    </>
  )
}
