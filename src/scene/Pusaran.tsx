import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, ShaderMaterial } from 'three'
import { orbUniforms } from './ritualState'

const STREAMS = 300
const TRAIL = 7

/** Snow torn off the ground and spiralling into the globe, in streaks you cannot miss. */
export function Pusaran() {
  const pixelRatio = useThree((state) => state.viewport.dpr)
  const { seeds, trail, positions, material } = useMemo(() => {
    const seeds = new Float32Array(STREAMS * TRAIL * 4)
    const trail = new Float32Array(STREAMS * TRAIL)
    for (let i = 0; i < STREAMS; i++) {
      const own = [Math.random(), Math.random(), Math.random(), Math.random()]
      for (let k = 0; k < TRAIL; k++) {
        seeds.set(own, (i * TRAIL + k) * 4)
        trail[i * TRAIL + k] = k / TRAIL
      }
    }
    const material = new ShaderMaterial({
      uniforms: { ...orbUniforms, pixelRatio: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform vec3 orbPosition;
        uniform float orbPull;
        uniform float orbSpin;
        uniform float pixelRatio;
        attribute vec4 seed;
        attribute float trail;
        varying float vAlpha;
        void main() {
          float t = fract(seed.z + orbSpin * (0.35 + seed.w * 0.45) - trail * 0.045);
          float e = t * t;
          float radius = mix(3.0 + seed.y * 5.0, 0.9, e);
          float angle = seed.x * 6.2831853 + e * 6.5;
          vec3 start = vec3(0.0, mix(-1.5, 1.6, seed.w * seed.w), 0.0);
          vec3 p = orbPosition + vec3(cos(angle) * radius, mix(start.y, 0.0, e), sin(angle) * radius * 0.75);
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          vAlpha = orbPull * smoothstep(0.0, 0.18, t) * (1.0 - smoothstep(0.86, 1.0, t)) * (1.0 - trail);
          gl_PointSize = (1.8 + seed.y * 3.2) * (1.0 - trail * 0.55) * pixelRatio * 21.0 / -view.z;
          gl_Position = projectionMatrix * view;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vec3(2.1, 1.85, 1.6) * a, 1.0);
        }
      `,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    return { seeds, trail, positions: new Float32Array(STREAMS * TRAIL * 3), material }
  }, [])

  useFrame(() => {
    material.uniforms.pixelRatio.value = pixelRatio
  })

  return (
    <points material={material} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-seed" args={[seeds, 4]} />
        <bufferAttribute attach="attributes-trail" args={[trail, 1]} />
      </bufferGeometry>
    </points>
  )
}
