/** Distances from the camera, in world units: blurred completely, and where focus begins. */
export const BLUR_FULL = 6
export const BLUR_NONE = 9.5

/** 0 = sharp, 1 = widest blur. Only the near side blurs; the village stays readable. */
export function nearBlur(distance: number): number {
  return Math.min(1, Math.max(0, (BLUR_NONE - distance) / (BLUR_NONE - BLUR_FULL)))
}
