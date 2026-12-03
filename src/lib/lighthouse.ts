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
  return facing > 0 ? facing ** 18 : 0
}

export const LAMP_HEIGHT = LIGHTHOUSE_HEIGHT * 0.7 + 0.52
/** The tower's foot is sunk this far into the snow. */
export const TOWER_SINK = 0.15
/** The lamp looks slightly down, so the beam crosses the village and, coming round, the viewer. */
const TILT = -0.115

/** Unit direction of one of the two identical beams: side 1 is the front, -1 the back. */
export function beamAxis(angle: number, side: 1 | -1): Vec3 {
  const length = Math.hypot(1, TILT)
  return [(side * Math.cos(angle)) / length, TILT / length, (-side * Math.sin(angle)) / length]
}
