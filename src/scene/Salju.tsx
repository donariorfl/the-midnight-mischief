import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, Points, ShaderMaterial } from 'three'
import { advanceTime, createSnow, stepSnow } from '../lib/snow'

const BOUNDS = { halfWidth: 18, top: 12, floor: 0 }

const vertexShader = /* glsl */ `
  uniform float time;
  uniform float pixelRatio;
  attribute float flakeSize;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.x += sin(time * 0.6 + position.z * 1.7) * 0.25;
    p.z += cos(time * 0.5 + position.x * 1.3) * 0.2;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    float depth = -view.z;
    gl_PointSize = min(flakeSize * pixelRatio * 60.0 / depth, 22.0 * pixelRatio);
    // Flakes right in front of the lens read as soft, faint bokeh.
    vAlpha = mix(0.25, 0.9, smoothstep(1.0, 7.0, depth)) * (1.0 - smoothstep(22.0, 34.0, depth));
    gl_Position = projectionMatrix * view;
  }
`

const fragmentShader = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float alpha = smoothstep(0.5, 0.1, d) * vAlpha;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(0.88, 0.93, 1.0, alpha);
  }
`

export function Salju({ count }: { count: number }) {
  const points = useRef<Points>(null)
  const material = useRef<ShaderMaterial>(null)
  const pixelRatio = useThree((state) => state.viewport.dpr)

  const flakes = useMemo(() => {
    const snow = createSnow(count, BOUNDS, Math.random)
    const sizes = Float32Array.from({ length: count }, () => 0.6 + Math.random() ** 3 * 2.2)
    return { ...snow, sizes }
  }, [count])
  const uniforms = useMemo(() => ({ time: { value: 0 }, pixelRatio: { value: 1 } }), [])

  useFrame((_, dt) => {
    if (!points.current || !material.current) return
    stepSnow(flakes.positions, flakes.speeds, dt, BOUNDS)
    ;(points.current.geometry.attributes.position as BufferAttribute).needsUpdate = true
    material.current.uniforms.time.value = advanceTime(material.current.uniforms.time.value, dt)
    material.current.uniforms.pixelRatio.value = pixelRatio
  })

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry key={count}>
        <bufferAttribute attach="attributes-position" args={[flakes.positions, 3]} />
        <bufferAttribute attach="attributes-flakeSize" args={[flakes.sizes, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
        depthWrite={false}
      />
    </points>
  )
}
