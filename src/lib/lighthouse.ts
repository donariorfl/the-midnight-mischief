/** Where the lighthouse stands and how its beam turns. */

export const LIGHTHOUSE_SPOT: [number, number] = [-10.5, -15.5]
export const LIGHTHOUSE_HEIGHT = 4.3
export const TURN_SECONDS = 11

export function beamAngle(time: number): number {
  return (time / TURN_SECONDS) * Math.PI * 2
}

type Vec3 = [number, number, number]

/** 0..1: how directly the beam looks into the lens. Sharp, so it reads as a brief blink. */
export function beamFlare(direction: Vec3, toCamera: Vec3): number {
  const length = Math.hypot(...toCamera) * Math.hypot(...direction)
  const facing = (direction[0] * toCamera[0] + direction[1] * toCamera[1] + direction[2] * toCamera[2]) / length
  return facing > 0 ? facing ** 40 : 0
}
