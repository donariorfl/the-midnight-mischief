import { cameraFov } from './camera'

type Vec3 = [number, number, number]

/** World position for a moon whose centre lies exactly on the top edge of the frame, left of centre. */
export function moonPosition(aspect: number, eye: Vec3, target: Vec3, distance: number): Vec3 {
  const pitch = Math.atan2(target[1] - eye[1], eye[2] - target[2])
  const halfVertical = Math.tan((cameraFov(aspect) * Math.PI) / 360)
  // Depth is measured along the tilted view axis, so convert the horizontal distance first.
  const rise = distance * Math.tan(pitch + Math.atan(halfVertical))
  const depth = distance * Math.cos(pitch) + rise * Math.sin(pitch)
  return [-0.55 * halfVertical * aspect * depth, eye[1] + rise, eye[2] - distance]
}
