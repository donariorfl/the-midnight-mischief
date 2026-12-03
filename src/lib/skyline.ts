import { cameraFov } from './camera'

/** Rise over run from the eye to the highest ground in one horizontal direction (unit vector x/z). */
export function skylineSlope(
  eye: [number, number, number],
  dirX: number,
  dirZ: number,
  heightAt: (x: number, z: number) => number,
  maxDistance: number,
): number {
  let best = -Infinity
  for (let d = 4; d <= maxDistance; d += 0.25) {
    best = Math.max(best, (heightAt(eye[0] + dirX * d, eye[2] + dirZ * d) - eye[1]) / d)
  }
  return best
}

// Houses start about 13 degrees left of centre, so the moon keeps further out than that.
const CLEAR_OF_VILLAGE = Math.tan((16 * Math.PI) / 180)

/** World x for the moon at a given distance: upper left, but never behind a roof. */
export function moonX(aspect: number, distance: number): number {
  const halfHorizontal = Math.tan((cameraFov(aspect) * Math.PI) / 360) * aspect
  return -distance * Math.max(halfHorizontal * 0.52, CLEAR_OF_VILLAGE)
}
