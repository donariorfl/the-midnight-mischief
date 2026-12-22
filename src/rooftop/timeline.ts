/**
 * Scene time as a function of game time, for a haul longer than the scene's own. The scene's timeline was made
 * for ten strokes: it waits at `wait` for the pulling, and its reveal windows start around `revealAt`. The host
 * chooses scene time, so for a long haul the scene waits at `wait` through the body of the run (exactly what it
 * does while it waits for a press), eases up to `revealAt` over `ramp` seconds, and then plays on in real time so the
 * last pulls and the reveal happen as the scene designed them.
 *
 * The curve is continuous and monotone, and its speed is continuous too (it eases from 0 to 1), so nothing jumps.
 * Game time here is the clock with holds taken out, and it matches scene time before `wait`.
 */
export type TimelineSpec = {
  wait: number
  /** Scene time at which the scene's reveal motion begins (a little before its camera change at 13.11). */
  revealAt: number
  /** Game time of the last pull. */
  lastNote: number
  /** Scene time of the last pull in the scene's own design (today about 14.56). */
  lastNoteScene: number
  /** Seconds of easing between waiting and real time. */
  ramp: number
}

export function sceneTimeAt(g: number, s: TimelineSpec): number {
  if (g <= s.wait) return g
  // Real time begins here: the last stretch plays at the scene's own pace.
  const gL = s.lastNote - (s.lastNoteScene - s.revealAt)
  if (g >= gL) return s.revealAt + (g - gL)
  const R = Math.min(s.ramp, gL - s.wait)
  const g0 = gL - R
  if (g <= g0) return s.wait
  // Cubic Hermite from (g0, wait) with speed 0 to (gL, revealAt) with speed 1.
  const u = (g - g0) / R
  const D = s.revealAt - s.wait
  return s.wait + (-2 * u ** 3 + 3 * u ** 2) * D + (u ** 3 - u ** 2) * R
}

/** The ramp can only be monotone if it is not too short for the distance it covers. */
export function rampIsMonotone(s: TimelineSpec): boolean {
  const D = s.revealAt - s.wait
  return s.ramp >= 0 && s.ramp <= 3 * D
}
