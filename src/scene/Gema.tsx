import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, Group, Mesh, PointLight, ShaderMaterial, Vector3 } from 'three'
import { ECHO_LIFE, ECHOES, echoPulse } from '../lib/echo'
import { ECHO_STYLES, echoChoice } from '../lib/echoStyles'
import { Kado } from './Kado'
import { echoTime, live, ORB_POSITION } from './ritualState'

const ghostMaterial = () =>
  new ShaderMaterial({
    uniforms: { opacity: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vView;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vView = view.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float opacity;
      varying vec3 vNormalView;
      varying vec3 vView;
      void main() {
        // Only the outline survives: a memory of the gift, not another gift.
        float rim = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vView))), 1.6);
        vec3 color = mix(vec3(1.0, 0.2, 0.18), vec3(0.75, 0.85, 1.0), rim * 0.7);
        gl_FragColor = vec4(color * (0.2 + rim * 0.9) * opacity, 1.0);
      }
    `,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  })

/** Ghosts of the gift ringing outward, and the light that beats with them. */
export function Gema() {
  const ghosts = useRef<(Group | null)[]>([])
  const light = useRef<PointLight>(null)
  const origin = useMemo(() => new Vector3(), [])
  const running = useRef(false)
  const warmup = useRef(0)
  const materials = useMemo(() => ECHOES.map(ghostMaterial), [])

  useFrame(() => {
    warmup.current += 1
    const since = echoTime()
    const active = since >= 0 && since < ECHOES.at(-1)!.at + ECHO_LIFE
    if (active && !running.current) origin.copy(live.orb)
    running.current = active

    ECHOES.forEach(({ at, strength }, i) => {
      const ghost = ghosts.current[i]
      if (!ghost) return
      const age = since - at
      // Drawn invisibly for the first moments, so the shader is built now and not at the first release.
      const warming = warmup.current < 90
      ghost.visible = warming || (active && ECHO_STYLES[echoChoice.style].gift && age >= 0 && age < ECHO_LIFE)
      if (!ghost.visible) return
      if (warming) {
        ghost.position.set(...ORB_POSITION)
        materials[i].uniforms.opacity.value = 0
        return
      }
      ghost.position.copy(origin)
      ghost.scale.setScalar(1.1 + (1 - Math.exp(-age * 2)) * 3.2)
      ghost.rotation.y = 0.5 + at * 1.5 + age * 0.35
      materials[i].uniforms.opacity.value = i % 2 ? 0 : strength * (1 - age / ECHO_LIFE) ** 2 * Math.min(1, age / 0.18) * 0.42
    })
    if (light.current) {
      light.current.position.copy(origin)
      light.current.intensity = active ? echoPulse(since) * 4 : 0
    }
  })

  return (
    <>
      {ECHOES.map((_, i) => (
        <group
          key={i}
          visible={false}
          renderOrder={6}
          ref={(group) => {
            ghosts.current[i] = group
            group?.traverse((object) => {
              if (object instanceof Mesh) {
                object.material = materials[i]
                object.renderOrder = 6
              }
            })
          }}
        >
          <Kado />
        </group>
      ))}
      <pointLight ref={light} color="#e6d4ff" intensity={0} distance={20} decay={1.5} />
    </>
  )
}
