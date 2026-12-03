import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Bone, Box3, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Raycaster, Vector3 } from 'three'
import { howlTime, idlePose, WOLF_HEIGHT, WOLF_SPOT } from '../lib/wolf'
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

    const named = (...prefixes: string[]) => prefixes.map(find)

    return {
      pose,
      scale,
      yaw,
      foot: box.min.y * scale,
      length: clip.duration,
      neck: named('Neck1', 'Neck3', 'Head'),
      tail: named('Tail1', 'Tail2', 'Tail3'),
      chest: find('Chest'),
      head: find('Head'),
      pelvis: find('Pelvis'),
    }
  }, [scene, animations])

  const world = useThree((state) => state.scene)
  const body = useRef<Group>(null)
  const scratch = useMemo(
    () => ({ turn: new Quaternion(), parent: new Quaternion(), up: new Vector3(0, 1, 0), forward: new Vector3(), side: new Vector3(), a: new Vector3() }),
    [],
  )

  // Stand on whatever is really there (rock or snow), found by dropping rays at chest and hips.
  useLayoutEffect(() => {
    const group = body.current
    if (!group) return
    const [x, z] = WOLF_SPOT
    const solid: Object3D[] = []
    world.traverse((object) => {
      if ((object as Mesh).isMesh && object.receiveShadow && !group.getObjectById(object.id)) solid.push(object)
    })
    const ray = new Raycaster()
    const surface = (px: number, pz: number) => {
      ray.set(new Vector3(px, 30, pz), new Vector3(0, -1, 0))
      return ray.intersectObjects(solid, false)[0]?.point.y ?? groundAt(px, pz)
    }
    const reach = WOLF_HEIGHT * 0.38
    // The wolf faces mostly along +x.
    const front = surface(x + reach, z)
    const back = surface(x - reach, z)
    group.position.set(x, (front + back) / 2 - 0.05, z)
    // Lean only a little with the slope; an animal keeps its body fairly level.
    group.rotation.z = Math.max(-0.2, Math.min(0.2, Math.atan2(front - back, reach * 2) * 0.7))
  }, [world, wolf])

  /** Turns a bone about an axis given in world space, on top of its posed rotation. */
  const twist = (bone: Bone, axis: Vector3, angle: number) => {
    bone.parent!.getWorldQuaternion(scratch.parent)
    scratch.turn.setFromAxisAngle(scratch.a.copy(axis).applyQuaternion(scratch.parent.clone().invert()), angle)
    bone.quaternion.premultiply(scratch.turn)
  }

  useFrame((state) => {
    const time = state.clock.elapsedTime
    // Re-pose from the clip every frame so the idle motion on top never accumulates.
    wolf.pose(howlTime(time, wolf.length))
    const idle = idlePose(time, wolf.length)
    wolf.head.getWorldPosition(scratch.forward).sub(wolf.pelvis.getWorldPosition(scratch.a))
    scratch.forward.y = 0
    scratch.side.crossVectors(scratch.up, scratch.forward.normalize()).normalize()
    for (const bone of wolf.neck) {
      twist(bone, scratch.side, idle.nod / wolf.neck.length)
      twist(bone, scratch.up, idle.look / wolf.neck.length)
    }
    for (const bone of wolf.tail) twist(bone, scratch.side, idle.tail / 2)
    wolf.chest.scale.setScalar(1 + idle.breath)
  })

  return (
    <group ref={body}>
      <group rotation={[0, wolf.yaw, 0]}>
        <group position={[0, -wolf.foot, 0]} scale={wolf.scale}>
          <primitive object={scene} />
        </group>
      </group>
    </group>
  )
}

useGLTF.preload(URL)
