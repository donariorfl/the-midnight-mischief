/** Where the frame time goes, and when it is worth spending. */

const CAMERA_Z = 12

/** Detail only reads on rocks that are both big and close to the camera. */
export function isDetailed(size: number, x: number, z: number): boolean {
  return size >= 0.8 && Math.hypot(x, CAMERA_Z - z) < 22
}

/** A cube shadow costs six renders, so only redo it when the light really moved. */
export function shouldRefreshShadow(moved: number, framesSince: number): boolean {
  return moved > 0.02 && framesSince >= 2
}

export function nextDpr(current: number, direction: 'up' | 'down', max: number): number {
  const next = current + (direction === 'up' ? 0.25 : -0.25)
  return Math.min(max, Math.max(1, next))
}
