/** Where the wolf stands and when it howls. */

export const LOOP = 18

/** Fixed place on the left ridge (world x, z) and height, so resizing the window never moves it. */
export const WOLF_SPOT: [number, number] = [-7.25, -15]
export const WOLF_HEIGHT = 1.5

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
