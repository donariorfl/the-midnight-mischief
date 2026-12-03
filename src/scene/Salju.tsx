import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, Points, ShaderMaterial } from 'three'
import { advanceTime, createSnow, flakeFade, stepSnow } from '../lib/snow'
import { beamCommon, beamUniforms } from './beamLight'
import { orbUniforms } from './ritualState'
import { groundAt } from './stage'

const BOUNDS = { halfWidth: 18, top: 12, floor: -0.5 }

const vertexShader = /* glsl */ `
  ${beamCommon}
  uniform vec3 orbPosition;
  uniform float orbPull;
  uniform float orbSpin;
  varying float vLit;
  uniform float time;
  uniform float pixelRatio;
  attribute float flakeSize;
  attribute float fade;
  varying float vAlpha;
  varying float vSoft;
  varying float vAngle;
  void main() {
    float seed = position.x * 12.9 + position.z * 78.2;
    // Slow gusts shared by all flakes, plus a private flutter for each.
    float gust = sin(time * 0.23 + position.z * 0.12) * 0.6 + sin(time * 0.61 + position.x * 0.2) * 0.25;
    vec3 p = position;
    p.x += gust + sin(time * 0.9 + seed) * 0.18;
    p.z += cos(time * 0.7 + seed * 1.3) * 0.16;
    // The globe draws the falling snow in, swirling, while it is held.
    if (orbPull != 0.0) {
      vec3 away = p - orbPosition;
      float k = orbPull * exp(-length(away) * 0.045);
      float turn = max(k, 0.0) * (orbSpin + 2.5);
      away.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * away.xz;
      p = orbPosition + away * (1.0 - 0.92 * k);
    }
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    // Flakes inside a beam blaze: this is what makes the light feel like it is around us.
    vLit = min(1.0, (beamReach(p, beamAxisA, beamMatrixA, beamMapA, tuneSebar) + beamReach(p, beamAxisB, beamMatrixB, beamMapB, tuneSebar)) * 3.0 * tuneButiran);
    float depth = -view.z;
    float size = flakeSize * pixelRatio * 52.0 / max(depth, 0.1) * (1.0 + vLit * 0.6);
    // Sub-pixel flakes twinkle as they move, so keep a minimum size and fade them instead.
    float smallest = 1.6 * pixelRatio;
    float faint = clamp(size / smallest, 0.0, 1.0);
    gl_PointSize = clamp(size, smallest, 34.0 * pixelRatio);
    // Out-of-focus flakes near the lens: bigger, softer, fainter.
    vSoft = 1.0 - smoothstep(2.0, 8.0, depth);
    vAlpha = fade * faint * mix(0.85, 0.3, vSoft) * smoothstep(0.6, 2.2, depth) * (1.0 - smoothstep(24.0, 36.0, depth));
    vAngle = seed + time * 0.4;
    gl_Position = projectionMatrix * view;
  }
`

const fragmentShader = /* glsl */ `
  varying float vLit;
  varying float vAlpha;
  varying float vSoft;
  varying float vAngle;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    q = mat2(cos(vAngle), -sin(vAngle), sin(vAngle), cos(vAngle)) * q;
    // A soft, slightly oval clump that tumbles, rather than a perfect dot.
    float d = length(q * vec2(1.0, 1.35));
    float alpha = smoothstep(0.48, mix(0.08, 0.0, vSoft), d) * min(1.0, vAlpha * (1.0 + vLit * 1.6));
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(mix(vec3(0.82, 0.88, 1.0), vec3(2.6, 2.3, 1.7), vLit), alpha);
    #include <colorspace_fragment>
  }
`

export function Salju({ count }: { count: number }) {
  const points = useRef<Points>(null)
  const material = useRef<ShaderMaterial>(null)
  const pixelRatio = useThree((state) => state.viewport.dpr)

  const flakes = useMemo(() => {
    const snow = createSnow(count, BOUNDS, Math.random)
    const sizes = Float32Array.from({ length: count }, () => 0.5 + Math.random() ** 4 * 2.4)
    // Heavier flakes fall faster, which reads as depth.
    for (let i = 0; i < count; i++) snow.speeds[i] *= 0.65 + sizes[i] * 0.28
    return { ...snow, sizes, fades: new Float32Array(count) }
  }, [count])
  const uniforms = useMemo(() => ({ time: { value: 0 }, pixelRatio: { value: 1 }, ...beamUniforms, ...orbUniforms }), [])

  useFrame((_, dt) => {
    if (!points.current || !material.current) return
    stepSnow(flakes.positions, flakes.speeds, dt, BOUNDS)
    for (let i = 0; i < count; i++) {
      const x = flakes.positions[i * 3]
      const y = flakes.positions[i * 3 + 1]
      const z = flakes.positions[i * 3 + 2]
      flakes.fades[i] = flakeFade(y, groundAt(x, z), BOUNDS.top)
    }
    const attributes = points.current.geometry.attributes
    ;(attributes.position as BufferAttribute).needsUpdate = true
    ;(attributes.fade as BufferAttribute).needsUpdate = true
    material.current.uniforms.time.value = advanceTime(material.current.uniforms.time.value, dt)
    material.current.uniforms.pixelRatio.value = pixelRatio
  })

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry key={count}>
        <bufferAttribute attach="attributes-position" args={[flakes.positions, 3]} />
        <bufferAttribute attach="attributes-flakeSize" args={[flakes.sizes, 1]} />
        <bufferAttribute attach="attributes-fade" args={[flakes.fades, 1]} />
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
