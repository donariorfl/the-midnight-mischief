const HEIGHT = 2.5
const REACH_X = 8
const REACH_Z = 6

const clamp = (value: number) => Math.min(1, Math.max(-1, value))

/** ndc is -1..1 with y up. Pointing higher on screen pushes the light deeper into the valley. */
export function pointerToLight(ndc: { x: number; y: number } | null) {
  if (!ndc) return { x: 0, y: HEIGHT, z: 0 }
  return { x: clamp(ndc.x) * REACH_X, y: HEIGHT, z: 0 - clamp(ndc.y) * REACH_Z }
}
