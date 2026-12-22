import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
  UniformsLib,
  UniformsUtils,
} from 'three'
import windowData from '../data/windows.json'
import { windowLevel } from '../lib/windows'
import { HOUSE_IDS, live, rolling } from './ritualState'
import { radialTexture } from './stage'
import { stretchOf, villageLight } from './contact'
import { moonDirection } from './materials'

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
  varying vec3 vWorld;
  varying float vFogDepth;
  void main() {
    vUv = uv;
    vLevel = level;
    vArched = arched;
    vSeed = seed;
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 view = viewMatrix * world;
    vFogDepth = -view.z;
    gl_Position = projectionMatrix * view;
  }
`

const paneFragment = /* glsl */ `
  varying vec2 vUv;
  varying float vLevel;
  varying float vArched;
  varying float vSeed;
  varying vec3 vWorld;
  varying float vFogDepth;
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  uniform vec3 moonDirection;
  void main() {
    if (vArched > 0.5 && vUv.y > 0.7 && length((vUv - vec2(0.5, 0.7)) * vec2(2.0, 3.33)) > 1.0) discard;
    float r = fract(vSeed * 0.13731);
    // A lamp low in the room, curtains at the sides, and now and then someone standing there.
    float lamp = 1.0 - smoothstep(0.0, 0.85, length((vUv - vec2(0.25 + r * 0.5, 0.38)) * vec2(1.0, 0.8)));
    float curtain = smoothstep(0.16, 0.05, min(vUv.x, 1.0 - vUv.x)) * step(0.4, r);
    float person = step(0.82, r) * smoothstep(0.2, 0.14, length((vUv - vec2(0.62, 0.34)) * vec2(1.0, 0.55)));
    vec3 warm = mix(vec3(0.85, 0.27, 0.04), vec3(1.0, 0.68, 0.28), lamp) * (0.75 + lamp * 1.9);
    warm *= 1.0 - curtain * 0.55 - person * 0.8;
    // Unlit glass: the night sky reflected, shaded under the lintel, never a flat black hole.
    float sheen = smoothstep(0.1, 1.0, vUv.y * 0.8 + vUv.x * 0.3 + (r - 0.5) * 0.5);
    vec3 glass = mix(vec3(0.035, 0.05, 0.085), vec3(0.085, 0.13, 0.23), sheen);
    float recess = smoothstep(0.0, 0.2, min(min(vUv.x, 1.0 - vUv.x), 1.0 - vUv.y));
    glass *= 0.65 + 0.35 * recess;
    vec3 color = mix(glass, warm * 1.55, vLevel);
    // Same haze as the walls; lamps punch through most of it.
    float haze = smoothstep(fogNear, fogFar, vFogDepth) * (1.0 - 0.7 * vLevel);
    float towardMoon = pow(max(dot(normalize(vWorld - cameraPosition), moonDirection), 0.0), 8.0);
    vec3 scatter = vec3(0.05, 0.095, 0.2) * towardMoon;
    gl_FragColor = vec4(mix(color, fogColor + scatter, haze), 1.0);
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
    gl_FragColor = vec4(vec3(1.0, 0.46, 0.14) * glow * vLevel * 0.28, 1.0);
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

export function Jendela() {
  const glass = useRef<InstancedMesh>(null)
  const halo = useRef<InstancedMesh>(null)
  const levels = useMemo(() => new Float32Array(panes.length), [])
  const beacon = useRef<Sprite>(null)
  const flare = useMemo(
    () => radialTexture([[0, 'rgba(255,214,150,0.9)'], [0.35, 'rgba(255,160,70,0.35)'], [1, 'rgba(255,140,50,0)']]),
    [],
  )
  // The middle of each house, from its windows, pulled a little toward the camera.
  const centres = useMemo(
    () =>
      new Map(
        HOUSE_IDS.map((id) => {
          const own = panes.filter((pane) => pane[8] === id)
          const mean = (axis: number) => own.reduce((sum, pane) => sum + pane[axis], 0) / own.length
          return [id, new Vector3(mean(0), mean(1), mean(2) + 0.9)]
        }),
      ),
    [],
  )
  const houseLight = useMemo(() => new Map(HOUSE_IDS.map((id) => [id, 1])), [])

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
      paneMaterial: new ShaderMaterial({
        vertexShader: paneVertex,
        fragmentShader: paneFragment,
        // The renderer fills the fog uniforms from the scene.
        fog: true,
        uniforms: { ...UniformsUtils.clone(UniformsLib.fog), moonDirection },
      }),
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

  useFrame((state, dt) => {
    const time = state.clock.elapsedTime
    const step = Math.min(dt, 0.05)
    // While rolling the whole village is dark except the one house the light is on.
    const spinning = rolling()
    const chosen = HOUSE_IDS[live.ritual.lit]
    for (const id of HOUSE_IDS) {
      const target = !spinning ? 1 : id === chosen ? 1.45 : 0
      const now = houseLight.get(id)!
      // Snaps on, lingers a moment going off: that trail is what makes it read as movement.
      houseLight.set(id, MathUtils.damp(now, target, target > now ? 30 : 11, step))
    }
    panes.forEach((pane, i) => {
      levels[i] = windowLevel(time, pane[7]) * houseLight.get(pane[8])!
    })
    const glow = beacon.current
    if (glow) {
      const centre = chosen === undefined ? undefined : centres.get(chosen)
      if (spinning && centre) glow.position.copy(centre)
      const material = glow.material as SpriteMaterial
      material.opacity = MathUtils.damp(material.opacity, spinning && centre ? (live.ritual.phase === 'locked' ? 0.85 + 0.15 * Math.sin(time * 5) : 0.85) : 0, 18, step)
      glow.scale.setScalar(live.ritual.phase === 'locked' ? 5 : 3.8)
    }
    paneGeometry.attributes.level.needsUpdate = true
    haloGeometry.attributes.level.needsUpdate = true
    const sum = [0, 0, 0]
    const count = [0, 0, 0]
    panes.forEach((pane, i) => {
      const stretch = stretchOf(pane[0])
      sum[stretch] += levels[i]
      count[stretch] += 1
    })
    // The lit windows themselves stay on; the warm spill they lay on the snow waits for the lights.
    villageLight.value.set(sum[0] / count[0], sum[1] / count[1], sum[2] / count[2]).multiplyScalar(live.lights)
  })

  return (
    <>
      <instancedMesh ref={glass} args={[paneGeometry, paneMaterial, panes.length]} />
      <instancedMesh ref={halo} args={[haloGeometry, haloMaterial, panes.length]} />
      <sprite ref={beacon}>
        <spriteMaterial map={flare} opacity={0} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
    </>
  )
}
