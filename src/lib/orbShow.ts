/**
 * What happens after "Enter", as one timeline on seconds since Enter. Everything is a smooth function of
 * that single clock, so nothing can jump: the colour returns outward from the globe's spot, a warm light
 * gathers there first, the snow leans in toward it, the camera breathes in and settles, and only then does
 * the glass condense around the gift.
 */
export type Entrance = {
  /** 0..1: how far the colour has spread from the globe. */
  reveal: number
  /** 0..1: the warm light at the globe's place, which leads the glass. */
  light: number
  /** 0..1: the glass and its gift. */
  body: number
  /** 0..1: the moon, the cursor lamp, the window spill and the lighthouse on surfaces, off on the landing. */
  lights: number
  /** Snow drawn toward the globe on the way in, peaking mid-way and gone again. */
  pull: number
  /** 0..1..0: a slow breath of the camera toward the globe. */
  dolly: number
}

export const ENTRANCE_SECONDS = 5.4
const CALM_SECONDS = 0.5

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const smooth = (t: number) => t * t * (3 - 2 * t)
/** 0 at both ends, 1 in the middle, with zero slope at the ends. */
const bump = (u: number) => Math.sin(Math.PI * clamp01(u)) ** 2

export const NOT_ENTERED: Entrance = { reveal: 0, light: 0, body: 0, lights: 0, pull: 0, dolly: 0 }

export function entrance(entered: boolean, sinceEntered: number, calm: boolean): Entrance {
  if (!entered) return NOT_ENTERED
  const t = sinceEntered
  if (calm) {
    const all = smooth(clamp01(t / CALM_SECONDS))
    return { reveal: all, light: all, body: all, lights: all, pull: 0, dolly: 0 }
  }
  return {
    reveal: smooth(clamp01((t - 0.25) / 4.6)),
    light: smooth(clamp01((t - 0.4) / 1.6)),
    body: smooth(clamp01((t - 1.5) / 2.2)),
    // The valley's own light comes back while the colour is still spreading, a little behind it.
    lights: smooth(clamp01((t - 0.7) / 3.6)),
    pull: 0.4 * bump((t - 0.6) / 2.8),
    dolly: bump(t / ENTRANCE_SECONDS),
  }
}
