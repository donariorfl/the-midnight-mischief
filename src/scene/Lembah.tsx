import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Fragment, useLayoutEffect, useMemo, useRef } from 'react'
import {
  DirectionalLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three'
import rockData from '../data/rocks.json'
import { isDetailed } from '../lib/budget'
import { OCCLUDER_LAYER } from './beamLight'
import { contactTexture, villageLight, windowLightTexture } from './contact'
import { Desa } from './Desa'
import { groundMaterial, type Maps, snowyMaterial, tint, useMaps } from './materials'
import { groundTexture } from './stage'
import { asset } from '../lib/asset'

const VARIANTS = 5
const rocks = rockData as number[][]

function Tanah({ maps }: { maps: Maps }) {
  const { scene } = useGLTF(asset('/models/tanah.glb'))
  const model = useMemo(() => {
    const copy = scene.clone(true)
    const material = groundMaterial(maps, contactTexture(), windowLightTexture(), villageLight)
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.material = material
      object.layers.enable(OCCLUDER_LAYER)
      object.receiveShadow = true
      object.castShadow = true
    })
    return copy
  }, [scene, maps])
  return <primitive object={model} />
}

/** All rocks of one scanned shape, drawn in a single call. */
function Kumpulan({ variant, detailed, source, maps }: { variant: number; detailed: boolean; source: Mesh; maps: Maps }) {
  const mesh = useRef<InstancedMesh>(null)
  const mine = useMemo(
    () => rocks.filter(([x, , z, size, , , v]) => v === variant && isDetailed(size, x, z) === detailed),
    [variant, detailed],
  )

  const geometry = source.geometry
  const material = useMemo(() => {
    const scanned = source.material as MeshStandardMaterial
    return snowyMaterial(
      maps,
      { map: scanned.map, normalMap: scanned.normalMap, color: tint('#d3dbec'), roughness: 0.9 },
      { from: 0.42, to: 0.95, drift: { ground: groundTexture(), contact: contactTexture() } },
    )
  }, [source, maps])

  useLayoutEffect(() => {
    if (!mesh.current) return
    source.updateWorldMatrix(true, false)
    const place = new Matrix4()
    const turn = new Quaternion()
    const up = new Vector3(0, 1, 0)
    const tilt = new Quaternion()
    const normal = new Vector3()
    mine.forEach(([x, base, z, size, squash, yaw, , nx, ny, nz], i) => {
      normal.set(nx, ny, nz)
      // Spin first, then lay the rock onto the slope.
      turn.setFromAxisAngle(up, yaw).premultiply(tilt.setFromUnitVectors(up, normal))
      const centre = new Vector3(x, base, z).addScaledVector(normal, size * squash * 0.45)
      place.compose(centre, turn, new Vector3(size, size * squash, size))
      // The exporter stores a dequantising transform on the node; keep it under each placement.
      mesh.current!.setMatrixAt(i, place.multiply(source.matrixWorld))
    })
    mesh.current.instanceMatrix.needsUpdate = true
    mesh.current.computeBoundingSphere()
  }, [mine, source])

  // Pebbles are too small for their live shadows to be seen.
  return <instancedMesh ref={mesh} args={[geometry, material, mine.length]} castShadow={variant !== 4} receiveShadow />
}

function Batu({ maps }: { maps: Maps }) {
  const { nodes } = useGLTF(asset('/models/batu.glb'))
  return (
    <>
      {Array.from({ length: VARIANTS }, (_, i) => (
        <Fragment key={i}>
          <Kumpulan variant={i} detailed source={nodes[`Batu${i}`] as Mesh} maps={maps} />
          <Kumpulan variant={i} detailed={false} source={nodes[`Batu${i}Jauh`] as Mesh} maps={maps} />
        </Fragment>
      ))}
    </>
  )
}

/** Moon shadows never move, so render them once everything has arrived. */
function BekukanBayangan() {
  const scene = useThree((state) => state.scene)
  const frames = useRef(0)
  useFrame(() => {
    if (frames.current > 4) return
    frames.current += 1
    const moon = scene.getObjectByName('bulan') as DirectionalLight | undefined
    if (moon) moon.shadow.needsUpdate = true
  })
  return null
}

export function Lembah() {
  const maps = useMaps()
  return (
    <>
      <Tanah maps={maps} />
      <Batu maps={maps} />
      <Desa maps={maps} />
      <BekukanBayangan />
    </>
  )
}

for (const url of [asset('/models/tanah.glb'), asset('/models/batu.glb')]) useGLTF.preload(url)
