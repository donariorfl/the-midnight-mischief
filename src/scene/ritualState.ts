/** The one live state of the globe ritual, read by everything in the scene each frame. */
import { Vector3 } from 'three'
import { idleRitual } from '../lib/ritual'

export const ORB_POSITION: [number, number, number] = [0, 1.5, 0.6]
export const ORB_RADIUS = 1

export const live = {
  ritual: idleRitual(),
  held: false,
  /** Rank in which each house goes dark; reshuffled for every hold. */
  order: [] as number[],
}

/** Shared with the falling snow so the globe can draw it in. */
export const orbUniforms = {
  orbPosition: { value: new Vector3(...ORB_POSITION) },
  orbPull: { value: 0 },
  orbSpin: { value: 0 },
}
