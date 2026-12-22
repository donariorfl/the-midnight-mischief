/**
 * The scene side of the one-button rhythm game, as the rooftop scene (3d-design/midnight, `?rhythmHost`) offers it:
 * `window.rooftop`. The game only calls what is listed here. Spike A: ten strokes on the scene's existing
 * timeline. Nothing in it is final.
 *
 * Two clocks, both in seconds and both chosen by the HOST (the game):
 *  - `sceneTime` positions the scene's scripted timeline: the descent, the two tugs, the reveal windows. The host
 *    may hold it still or move it, as long as it never jumps.
 *  - `clock` is the continuous gameplay clock: it drives breathing and the strokes. A stroke's `start` is on it.
 * The scene is a pure function of one frame, so the same frame always gives the same pose.
 */

export type StrokeQuality = 'perfect' | 'good' | 'late' | 'miss'

/** One pull of one hand. `distance` is its share of the total climb; all strokes' distances add up to 1. */
export type SceneStroke = {
  start: number
  distance: number
  length: number
  hand: 'L' | 'R'
  quality: StrokeQuality
}

/** The whole state of the scene for one frame: the full history of strokes so far, not a delta. */
export type SceneFrame = {
  sceneTime: number
  clock: number
  strokes: SceneStroke[]
  /**
   * Optional, ignored by a scene that does not know it: the rope's strain 0..1 (1 = the hen is slipping), for slack and
   * limp motion that builds with misses. Never a hint about a reward.
   */
  strain?: number
  /** Optional: true keeps the hen out of sight (the haul is on, the prize not yet known); it appears already holding its prize. The scene applies it only once the hen is down in the shaft: its leap in is seen as usual. */
  conceal?: boolean
  /**
   * Optional: the fraction of the width (0..0.5) covered by a panel on the right. The scene slides its picture to the left by
   * that much, so what matters (the hen) stays in the open part. It eases there by itself.
   */
  inset?: number
}

/** Positions the scene reports each frame. `*Screen` are Three.js NDC (x, y in -1..1, y up; z is depth). */
export type SceneInfo = {
  hands?: number[]
  knot?: number[]
  handsScreen?: number[]
  knotScreen?: number[]
}

/** The scene's own timeline numbers, read once. */
export type SceneTiming = {
  /** The two count-in tugs of the scene (today 8.37 and 8.93). The beat spacing is taken from them. */
  signals: number[]
  /** Scene time of the first stroke (today 9.52): where the first note falls. */
  wait: number
  /** Where the haul is finished and the reveal has played (today 15.74). */
  finish: number
  /** Where the scene's own timeline ends (today 18.35). */
  end: number
}

export interface RooftopHost {
  setFrame(frame: SceneFrame): void
  getInfo(): SceneInfo
  /**
   * Optional: the address of the won item's model (a .glb). The scene loads it and shows it in the hen's feet from just
   * before the reveal; `null` puts the sack back. `meta.longest` is the item's longest side in real metres, so it is shown at real size next to the hen. A scene without it keeps carrying whatever it carries.
   */
  setLoot?(url: string | null, meta?: { longest?: number }): Promise<void> | void
  /** Optional: true while the won item is still loading, so the game can wait a moment before the hen is shown. */
  readonly lootPending?: boolean
  readonly timing: SceneTiming
}

/** NDC (y up) to CSS pixels of a canvas that fills the viewport. */
export function ndcToPixels(ndc: number[] | undefined, width: number, height: number): { x: number; y: number } | null {
  if (!ndc || ndc.length < 2 || !Number.isFinite(ndc[0]) || !Number.isFinite(ndc[1])) return null
  return { x: ((ndc[0] + 1) / 2) * width, y: ((1 - ndc[1]) / 2) * height }
}
