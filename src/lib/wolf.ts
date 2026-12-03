/** Where the wolf stands and when it howls. */

export const LOOP = 18

/** Fixed place on the left ridge (world x, z) and height, so resizing the window never moves it. */
export const WOLF_SPOT: [number, number] = [-12.25, -15.25]
export const WOLF_HEIGHT = 1.1

const HOWL_AT = 10
const HOWL_SPEED = 0.85

/**
 * Position inside the howl clip at a moment in time. The clip begins and ends in the same standing
 * pose, so resting at 0 between howls is seamless.
 */
export function howlTime(time: number, clipLength: number): number {
  const at = ((time % LOOP) + LOOP) % LOOP
  const into = (at - HOWL_AT) * HOWL_SPEED
  return into > 0 && into <= clipLength ? into : 0
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/** Offsets laid over the standing pose, in radians (breath is a share of chest size). */
export type Idle = { nod: number; look: number; tail: number; breath: number }

export function idlePose(time: number, clipLength: number): Idle {
  const at = ((time % LOOP) + LOOP) % LOOP
  const turn = (2 * Math.PI * at) / LOOP
  const howlEnd = HOWL_AT + clipLength / HOWL_SPEED
  // 1 while resting, 0 while the howl clip drives the body.
  const rest = Math.max(1 - smooth((at - (HOWL_AT - 1.2)) / 1.2), smooth((at - howlEnd) / 0.9))
  // A look down toward the village, then back toward the viewer's side.
  const glance = smooth((at - 1.5) / 1.4) * (1 - smooth((at - 5) / 1.6))
  const peek = smooth((at - 5.8) / 1.2) * (1 - smooth((at - 8) / 1))
  return {
    nod: rest * (0.3 * glance + 0.05 * Math.sin(turn * 3)),
    look: rest * (-0.22 * glance + 0.34 * peek),
    tail: rest * (0.2 * Math.sin(turn * 5) + 0.06 * Math.sin(turn * 11)),
    breath: 0.035 * Math.sin(turn * 6),
  }
}
