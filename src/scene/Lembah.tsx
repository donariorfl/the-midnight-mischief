import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { Mesh, MeshStandardMaterial } from 'three'

const URL = '/models/lembah.glb'

/** The baked moonlight lives in emissiveMap, so live lights can only add on top of it. */
export function Lembah() {
  const { nodes } = useGLTF(URL)
  const { geometry, material } = useMemo(() => {
    const mesh = nodes.Lembah as Mesh
    const baked = (mesh.material as MeshStandardMaterial).emissiveMap
    return {
      geometry: mesh.geometry,
      material: new MeshStandardMaterial({
        color: '#a9b4cc',
        // Dims the bake to night level so the live light stands out.
        emissive: '#66789f',
        emissiveMap: baked,
        roughness: 0.85,
      }),
    }
  }, [nodes])

  return <mesh geometry={geometry} material={material} />
}

useGLTF.preload(URL)
