import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { Mesh, MeshStandardMaterial } from 'three'
import { valleyMaterial } from './salju-material'

const URL = '/models/lembah.glb'

/** Ground and rocks keep their exported transforms; only the materials are swapped. */
export function Lembah() {
  const { scene } = useGLTF(URL)
  const model = useMemo(() => {
    const copy = scene.clone(true)
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.material = valleyMaterial((object.material as MeshStandardMaterial).emissiveMap)
      // Only rocks throw live shadows; the ground's own shading is already baked.
      object.castShadow = object.name.startsWith('Batu')
      object.receiveShadow = true
    })
    return copy
  }, [scene])

  return <primitive object={model} />
}

useGLTF.preload(URL)
