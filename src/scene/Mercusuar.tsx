import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, LatheGeometry, MathUtils, Vector2 } from 'three'
import { beamAxis, LAMP_HEIGHT, LIGHTHOUSE_HEIGHT, LIGHTHOUSE_SPOT, TOWER_SINK } from '../lib/lighthouse'
import { lighthouseSpeed, MAX_LIGHTHOUSE_SPEED } from '../lib/ritual'
import { tune } from '../lib/tuning'
import { beamUniforms, syncTuning } from './beamLight'
import { type Maps, snowyMaterial, tint, useMaps } from './materials'
import { live } from './ritualState'
import { groundAt } from './stage'

const SHAFT = LIGHTHOUSE_HEIGHT * 0.7
const GALLERY = SHAFT + 0.1
const LAMP = LAMP_HEIGHT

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
        <meshBasicMaterial color={new Color(0.9, 0.62, 0.3)} transparent opacity={0.5} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, LAMP, 0]} scale={[1, 1.35, 1]}>
        <sphereGeometry args={[0.13, 20, 14]} />
        <meshBasicMaterial color={new Color(9, 7.6, 5)} toneMapped={false} />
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

/** The lighthouse on the left ridge. Its light in the air is drawn by <Sorot />. */
export function Mercusuar() {
  const maps = useMaps()
  const [x, z] = LIGHTHOUSE_SPOT
  const y = groundAt(x, z) - TOWER_SINK

  // Accumulated with a capped step, so returning to a hidden tab does not jump the beam.
  const angle = useRef(0)
  const speed = useRef(1)

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05)
    // Spins up with the globe, and winds down gently afterwards.
    speed.current = MathUtils.damp(speed.current, lighthouseSpeed(live.ritual.charge), 7, step)
    angle.current = (angle.current + ((step * speed.current) / tune.putaran) * Math.PI * 2) % (Math.PI * 2)
    syncTuning(tune)
    // The beam still sweeps the air on the landing, but does not light the ground and rocks.
    beamUniforms.tunePermukaan.value = tune.permukaan * live.lights
    // Brighter and tighter as it spins up, so the speed is unmistakable.
    const drive = (speed.current - 1) / (MAX_LIGHTHOUSE_SPEED - 1)
    beamUniforms.tuneTerang.value = tune.terang * (1 + drive * 2.2)
    beamUniforms.tuneLebar.value = tune.lebar * (1 - drive * 0.3)
    beamUniforms.tuneInti.value = tune.inti * (1 + drive * 1.2)
    beamUniforms.beamOrigin.value.set(x, y + LAMP, z)
    beamUniforms.beamAxisA.value.set(...beamAxis(angle.current, 1, tune.miring))
    beamUniforms.beamAxisB.value.set(...beamAxis(angle.current, -1, tune.miring))
  })

  return (
    <group position={[x, y, z]}>
      <Menara maps={maps} />
    </group>
  )
}
