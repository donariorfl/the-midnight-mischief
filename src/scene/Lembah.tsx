import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Fragment, useLayoutEffect, useMemo, useRef } from 'react'
import {
  DirectionalLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three'
import rockData from '../data/rocks.json'
import { isDetailed } from '../lib/budget'
import { contactTexture } from './contact'
import { Desa } from './Desa'
import { groundMaterial, type Maps, snowyMaterial, tint, useMaps } from './materials'

const VARIANTS = 5
const rocks = rockData as number[][]

function Tanah({ maps }: { maps: Maps }) {
  const { scene } = useGLTF('/models/tanah.glb')
  const model = useMemo(() => {
    const copy = scene.clone(true)
    const material = groundMaterial(maps, contactTexture())
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.material = material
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

  const { geometry, material } = useMemo(() => {
    const scanned = source.material as MeshStandardMaterial
    const copy = source.geometry.clone()
    copy.setAttribute('groundHeight', new InstancedBufferAttribute(Float32Array.from(mine, (rock) => rock[1]), 1))
    return {
      geometry: copy,
      material: snowyMaterial(
        maps,
        { map: scanned.map, normalMap: scanned.normalMap, color: tint('#c3cbdd'), roughness: 0.9 },
        { from: 0.62, to: 0.95, drift: true },
      ),
    }
  }, [source, maps, mine])

  useLayoutEffect(() => {
    if (!mesh.current) return
    source.updateWorldMatrix(true, false)
    const place = new Matrix4()
    const turn = new Quaternion()
    const up = new Vector3(0, 1, 0)
    mine.forEach(([x, ground, z, size, squash, yaw], i) => {
      turn.setFromAxisAngle(up, yaw)
      place.compose(new Vector3(x, ground + size * squash * 0.2, z), turn, new Vector3(size, size * squash, size))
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
  const { nodes } = useGLTF('/models/batu.glb')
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

for (const url of ['/models/tanah.glb', '/models/batu.glb']) useGLTF.preload(url)
