import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
} from 'three'
import windowData from '../data/windows.json'
import { windowLevel } from '../lib/windows'

// x, y, z, yaw, width, height, arched, seed
const panes = windowData as number[][]

const paneVertex = /* glsl */ `
  attribute float level;
  attribute float arched;
  attribute float seed;
  varying vec2 vUv;
  varying float vLevel;
  varying float vArched;
  varying float vSeed;
  void main() {
    vUv = uv;
    vLevel = level;
    vArched = arched;
    vSeed = seed;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`

const paneFragment = /* glsl */ `
  varying vec2 vUv;
  varying float vLevel;
  varying float vArched;
  varying float vSeed;
  void main() {
    if (vArched > 0.5 && vUv.y > 0.7 && length((vUv - vec2(0.5, 0.7)) * vec2(2.0, 3.33)) > 1.0) discard;
    float r = fract(vSeed * 0.13731);
    // A lamp low in the room, curtains at the sides, and now and then someone standing there.
    float lamp = 1.0 - smoothstep(0.0, 0.85, length((vUv - vec2(0.25 + r * 0.5, 0.38)) * vec2(1.0, 0.8)));
    float curtain = smoothstep(0.16, 0.05, min(vUv.x, 1.0 - vUv.x)) * step(0.4, r);
    float person = step(0.82, r) * smoothstep(0.2, 0.14, length((vUv - vec2(0.62, 0.34)) * vec2(1.0, 0.55)));
    vec3 warm = mix(vec3(0.85, 0.27, 0.04), vec3(1.0, 0.68, 0.28), lamp) * (0.75 + lamp * 1.9);
    warm *= 1.0 - curtain * 0.55 - person * 0.8;
    vec3 glass = vec3(0.008, 0.014, 0.035) + vec3(0.03, 0.055, 0.11) * smoothstep(0.35, 1.0, vUv.y - vUv.x * 0.4);
    gl_FragColor = vec4(mix(glass, warm * 1.9, vLevel), 1.0);
  }
`

const haloVertex = /* glsl */ `
  attribute float level;
  varying vec2 vUv;
  varying float vLevel;
  void main() {
    vUv = uv;
    vLevel = level;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`

const haloFragment = /* glsl */ `
  varying vec2 vUv;
  varying float vLevel;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float glow = pow(max(0.0, 1.0 - d), 2.2);
    gl_FragColor = vec4(vec3(1.0, 0.46, 0.14) * glow * vLevel * 0.42, 1.0);
  }
`

function place(mesh: InstancedMesh, out: number, scale: (w: number, h: number) => [number, number]) {
  const dummy = new Object3D()
  panes.forEach(([x, y, z, yaw, w, h], i) => {
    dummy.position.set(x + Math.sin(yaw) * out, y, z + Math.cos(yaw) * out)
    dummy.rotation.set(0, yaw, 0)
    dummy.scale.set(...scale(w, h), 1)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
}

/** Warm light spilling onto walls and snow, one lamp per stretch of the village. */
const clusters = (() => {
  const sorted = panes.map((pane, i) => ({ pane, i })).sort((a, b) => a.pane[0] - b.pane[0])
  const size = Math.ceil(sorted.length / 3)
  return Array.from({ length: 3 }, (_, c) => sorted.slice(c * size, (c + 1) * size)).filter((group) => group.length)
})()

export function Jendela() {
  const glass = useRef<InstancedMesh>(null)
  const halo = useRef<InstancedMesh>(null)
  const lamps = useRef<(PointLight | null)[]>([])
  const levels = useMemo(() => new Float32Array(panes.length), [])

  const { paneGeometry, haloGeometry, paneMaterial, haloMaterial } = useMemo(() => {
    const withLevel = () => {
      const geometry = new PlaneGeometry(1, 1)
      geometry.setAttribute('level', new InstancedBufferAttribute(levels, 1))
      return geometry
    }
    const pane = withLevel()
    pane.setAttribute('arched', new InstancedBufferAttribute(Float32Array.from(panes, (p) => p[6]), 1))
    pane.setAttribute('seed', new InstancedBufferAttribute(Float32Array.from(panes, (p) => p[7]), 1))
    return {
      paneGeometry: pane,
      haloGeometry: withLevel(),
      paneMaterial: new ShaderMaterial({ vertexShader: paneVertex, fragmentShader: paneFragment }),
      haloMaterial: new ShaderMaterial({
        vertexShader: haloVertex,
        fragmentShader: haloFragment,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    }
  }, [levels])

  useLayoutEffect(() => {
    if (glass.current) place(glass.current, 0.008, (w, h) => [w, h])
    if (halo.current) place(halo.current, 0.16, (w, h) => [w * 4.5, h * 3.2])
  }, [])

  useFrame((state) => {
    const time = state.clock.elapsedTime
    panes.forEach((pane, i) => {
      levels[i] = windowLevel(time, pane[7])
    })
    paneGeometry.attributes.level.needsUpdate = true
    haloGeometry.attributes.level.needsUpdate = true
    clusters.forEach((group, c) => {
      const lamp = lamps.current[c]
      if (lamp) lamp.intensity = (group.reduce((sum, { i }) => sum + levels[i], 0) / group.length) * 16
    })
  })

  return (
    <>
      <instancedMesh ref={glass} args={[paneGeometry, paneMaterial, panes.length]} />
      <instancedMesh ref={halo} args={[haloGeometry, haloMaterial, panes.length]} />
      {clusters.map((group, c) => {
        const mean = (axis: number) => group.reduce((sum, { pane }) => sum + pane[axis], 0) / group.length
        return (
          <pointLight
            key={c}
            ref={(light) => {
              lamps.current[c] = light
            }}
            position={[mean(0), mean(1), mean(2) + 1.5]}
            color="#ff9a3c"
            distance={9}
            decay={1.6}
          />
        )
      })}
    </>
  )
}
