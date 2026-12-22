import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { DoubleSide, Mesh } from 'three'
import { OCCLUDER_LAYER } from './beamLight'
import { villageLight, windowLightTexture } from './contact'
import { Jendela } from './Jendela'
import { type Maps, snowyMaterial, tint } from './materials'
import { groundTexture } from './stage'
import { asset } from '../lib/asset'

/** Materials are chosen by the names given in the Blender build. */
function materialsFor(maps: Maps) {
  const glow = { map: windowLightTexture(), level: villageLight, ground: groundTexture() }
  const stone = (surface: Maps['dinding0'], color: string) =>
    snowyMaterial(
      maps,
      { map: surface.color, normalMap: surface.normal, roughnessMap: surface.rough, color: tint(color), side: DoubleSide },
      { from: 0.7, to: 0.95, glow, lantern: false, moonlit: true },
    )
  return {
    Dinding0: stone(maps.dinding0, '#b4b2b8'),
    Dinding1: stone(maps.dinding1, '#a6a9b4'),
    Batu: stone(maps.dinding1, '#a9a4a2'),
    Atap: snowyMaterial(
      maps,
      { map: maps.atap.color, normalMap: maps.atap.normal, roughnessMap: maps.atap.rough, color: tint('#6f6a78'), side: DoubleSide },
      { from: 0.62, to: 0.9, lantern: false, moonlit: true },
    ),
    Kayu: snowyMaterial(maps, { color: tint('#2a1c14'), roughness: 0.8 }, { from: 0.72, to: 0.95, lantern: false, moonlit: true }),
    Salju: snowyMaterial(maps, { color: tint('#aeb9d4'), roughness: 0.55 }, { from: -2, to: -1, lantern: false, moonlit: true }),
  }
}

export function Desa({ maps }: { maps: Maps }) {
  const { scene } = useGLTF(asset('/models/desa.glb'))
  const model = useMemo(() => {
    const copy = scene.clone(true)
    const materials = materialsFor(maps)
    copy.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const name = (object.material as { name: string }).name as keyof typeof materials
      object.material = materials[name] ?? materials.Batu
      object.castShadow = true
      object.layers.enable(OCCLUDER_LAYER)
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

useGLTF.preload(asset('/models/desa.glb'))
