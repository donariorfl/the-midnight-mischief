import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { Bone, Box3, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import { howlTime, LOOP, WOLF_HEIGHT, WOLF_SPOT } from '../lib/wolf'
import { ignoreLantern, tint } from './materials'
import { groundAt } from './stage'

const URL = '/models/serigala.glb'

/** The wolf on the left ridge: standing, breathing, now and then howling at the moon. */
export function Serigala() {
  const { scene, animations } = useGLTF(URL)

  const wolf = useMemo(() => {
    const clip = animations[0]
    const bones = new Map<string, Bone>()
    scene.traverse((object) => {
      if (object instanceof Bone) bones.set(object.name, object)
      if (!(object instanceof Mesh)) return
      const material = (object.material as MeshStandardMaterial).clone()
      // Backlit at night: the coat keeps its detail but stays deep.
      material.color = tint('#aab4d0')
      material.roughness = 0.95
      material.metalness = 0
      ignoreLantern(material)
      object.material = material
      object.frustumCulled = false
    })

    const tracks = clip.tracks.flatMap((track) => {
      const [name, property] = track.name.split('.')
      const bone = bones.get(name)
      if (!bone || (property !== 'quaternion' && property !== 'position' && property !== 'scale')) return []
      const interpolant = (track as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant()
      return [{ bone, property: property as 'quaternion' | 'position' | 'scale', interpolant }]
    })
    const pose = (time: number) => {
      for (const { bone, property, interpolant } of tracks) bone[property].fromArray(interpolant.evaluate(time) as number[])
    }
    pose(0)
    scene.updateMatrixWorld(true)

    // Size and heading come from the skeleton, so they do not depend on how the file was authored.
    const box = new Box3()
    const point = new Vector3()
    for (const bone of bones.values()) box.expandByPoint(bone.getWorldPosition(point))
    const find = (prefix: string) => [...bones.values()].find((bone) => bone.name.startsWith(prefix))!
    const forward = find('Head').getWorldPosition(new Vector3()).sub(find('Pelvis').getWorldPosition(new Vector3()))
    const scale = WOLF_HEIGHT / (box.max.y - box.min.y)
    // Side on to the camera, facing the valley with the nose turned a little toward the moon.
    const yaw = Math.atan2(1, -0.35) - Math.atan2(forward.x, forward.z)

    const breathing = ['Spine2', 'Chest', 'Tail1', 'Tail2', 'Tail3'].map((prefix) => {
      const bone = find(prefix)
      return { bone, tail: prefix.startsWith('Tail') }
    })

    return { pose, scale, yaw, foot: box.min.y * scale, length: clip.duration, breathing }
  }, [scene, animations])

  const sway = useMemo(() => new Quaternion(), [])
  const axis = useMemo(() => new Vector3(0, 0, 1), [])

  useFrame((state) => {
    const time = state.clock.elapsedTime
    // Re-pose from the clip every frame so the small idle motion on top never accumulates.
    wolf.pose(howlTime(time, wolf.length))
    const turn = (2 * Math.PI * time) / LOOP
    for (const { bone, tail } of wolf.breathing) {
      if (tail) bone.quaternion.multiply(sway.setFromAxisAngle(axis, 0.05 * Math.sin(turn * 4)))
      else bone.scale.setScalar(1 + 0.012 * Math.sin(turn * 6))
    }
  })

  const [x, z] = WOLF_SPOT
  // Lean only part of the way: an animal keeps its body level and lets its legs take the slope.
  const e = 0.4
  const slope = new Vector3(
    groundAt(x - e, z) - groundAt(x + e, z),
    2 * e,
    groundAt(x, z - e) - groundAt(x, z + e),
  ).normalize()
  const lean = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), slope).slerp(new Quaternion(), 0.65)

  return (
    <group position={[x, groundAt(x, z) - 0.07, z]} quaternion={lean}>
      <group rotation={[0, wolf.yaw, 0]}>
        <group position={[0, -wolf.foot, 0]} scale={wolf.scale}>
          <primitive object={scene} />
        </group>
      </group>
    </group>
  )
}

useGLTF.preload(URL)
