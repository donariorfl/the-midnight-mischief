import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three'
import { beamUniforms, OCCLUDER_LAYER, occluders } from './beamLight'

/** Each frame, looks down one of the beams and records what is in its way. */
export function OklusiSorot() {
  const frame = useRef(0)
  const { camera, material, aim } = useMemo(() => {
    const made = new PerspectiveCamera(20, 1, 1.4, 60)
    made.layers.set(OCCLUDER_LAYER)
    return { camera: made, material: new MeshBasicMaterial({ colorWrite: false }), aim: new Vector3() }
  }, [])

  useFrame(({ gl, scene }) => {
    const side = frame.current++ % 2
    const axis = side ? beamUniforms.beamAxisB.value : beamUniforms.beamAxisA.value
    camera.position.copy(beamUniforms.beamOrigin.value)
    camera.lookAt(aim.copy(camera.position).add(axis))
    camera.updateMatrixWorld()
    ;(side ? beamUniforms.beamMatrixB : beamUniforms.beamMatrixA).value.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    )

    // Leave the other shadow maps alone: they must not be redrawn with only these objects.
    const shadows = gl.shadowMap.autoUpdate
    const pending = gl.shadowMap.needsUpdate
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = false
    scene.overrideMaterial = material
    gl.setRenderTarget(occluders[side])
    gl.clear()
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    scene.overrideMaterial = null
    gl.shadowMap.autoUpdate = shadows
    gl.shadowMap.needsUpdate = pending
  })

  return null
}
