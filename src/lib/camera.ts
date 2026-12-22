const BASE_FOV = 40
const BASE_ASPECT = 1.2
const MAX_FOV = 70

/** Vertical fov in degrees. Below BASE_ASPECT it widens so the centre of the valley stays in view. */
export function cameraFov(aspect: number): number {
  if (aspect >= BASE_ASPECT) return BASE_FOV
  const half = Math.atan((Math.tan((BASE_FOV / 2) * (Math.PI / 180)) * BASE_ASPECT) / aspect)
  return Math.min(MAX_FOV, (2 * half * 180) / Math.PI)
}
