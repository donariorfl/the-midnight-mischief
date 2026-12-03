/** Where the lighthouse stands and how its beam turns. */

export const LIGHTHOUSE_SPOT: [number, number] = [-10.5, -15.5]
export const LIGHTHOUSE_HEIGHT = 4.3
type Vec3 = [number, number, number]

/** 0..1: how directly the beam looks into the lens. Sharp, so it reads as a brief blink. */
export function beamFlare(direction: Vec3, toCamera: Vec3, sharpness = 18): number {
  const length = Math.hypot(...toCamera) * Math.hypot(...direction)
  const facing = (direction[0] * toCamera[0] + direction[1] * toCamera[1] + direction[2] * toCamera[2]) / length
  return facing > 0 ? facing ** sharpness : 0
}

export const LAMP_HEIGHT = LIGHTHOUSE_HEIGHT * 0.7 + 0.52
/** The tower's foot is sunk this far into the snow. */
export const TOWER_SINK = 0.15
/**
 * Unit direction of one beam: side 1 is the front, -1 the back. The two are always opposite, so they
 * read as one straight line through the lamp. tilt is rise over run for the front beam.
 */
export function beamAxis(angle: number, side: 1 | -1, tilt = 0): Vec3 {
  const length = side * Math.hypot(1, tilt)
  const flat = (value: number) => value || 0
  return [flat(Math.cos(angle) / length), flat(tilt / length), flat(-Math.sin(angle) / length)]
}
