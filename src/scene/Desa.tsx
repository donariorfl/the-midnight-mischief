import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { DoubleSide, Mesh } from 'three'
import { villageLight, windowLightTexture } from './contact'
import { Jendela } from './Jendela'
import { type Maps, snowyMaterial, tint } from './materials'

/** Materials are chosen by the names given in the Blender build. */
function materialsFor(maps: Maps) {
  const glow = { map: windowLightTexture(), level: villageLight }
  const stone = (surface: Maps['dinding0'], color: string) =>
    snowyMaterial(
      maps,
      { map: surface.color, normalMap: surface.normal, roughnessMap: surface.rough, color: tint(color), side: DoubleSide },
      { from: 0.7, to: 0.95, glow, lantern: false },
    )
  return {
    Dinding0: stone(maps.dinding0, '#cdb69a'),
    Dinding1: stone(maps.dinding1, '#c2ad98'),
    Batu: stone(maps.dinding1, '#a9a4a2'),
    Atap: snowyMaterial(
      maps,
      { map: maps.atap.color, normalMap: maps.atap.normal, roughnessMap: maps.atap.rough, color: tint('#8a6a62'), side: DoubleSide },
      { from: 0.62, to: 0.9, lantern: false },
    ),
    Kayu: snowyMaterial(maps, { color: tint('#2a1c14'), roughness: 0.8 }, { from: 0.72, to: 0.95, lantern: false }),
    Salju: snowyMaterial(maps, { color: tint('#dfe8fb'), roughness: 0.55 }, { from: -2, to: -1, lantern: false }),
  }
}

export function Desa({ maps }: { maps: Maps }) {
  const { scene } = useGLTF('/models/desa.glb')
  const model = useMemo(() => {
    const copy = scene.clone(true)
    const materials = materialsFor(maps)
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const name = (object.material as { name: string }).name as keyof typeof materials
      object.material = materials[name] ?? materials.Batu
      object.castShadow = true
      object.receiveShadow = true
    })
    return copy
  }, [scene, maps])

  return (
    <>
      <primitive object={model} />
      <Jendela />
    </>
  )
}

useGLTF.preload('/models/desa.glb')
