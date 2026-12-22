import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { loadEvents } from '../lib/loadState'

/**
 * Mounted last, inside the Suspense that holds the models and textures: it only commits once those have
 * arrived, which is the "scene mounted" signal. It then asks the GPU to build every shader of the mounted
 * scene and counts the frames drawn afterwards, which also builds the post-processing passes. All of it
 * happens behind the loader, so the first frame the visitor sees is not the one that compiles.
 */
export function Siap() {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)

  useEffect(() => {
    let alive = true
    loadEvents.sceneMounted()
    gl.compileAsync(scene, camera).then(
      () => alive && loadEvents.compiled(),
      (error: unknown) => {
        console.error('Shader compile failed:', error)
        if (alive) loadEvents.failed('shader compile failed')
      },
    )
    return () => {
      alive = false
    }
  }, [gl, scene, camera])

  useFrame(() => loadEvents.frameDrawn())
  return null
}
