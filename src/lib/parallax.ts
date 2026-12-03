const REACH_X = 0.55
const REACH_Y = 0.25

const clamp = (value: number) => Math.min(1, Math.max(-1, value))

/** How far the camera leans for a pointer in -1..1 screen space (y up). */
export function parallaxOffset(ndc: { x: number; y: number } | null, reducedMotion: boolean) {
  if (!ndc || reducedMotion) return { x: 0, y: 0 }
  return { x: clamp(ndc.x) * REACH_X, y: clamp(ndc.y) * REACH_Y }
}
