/** The one live state of the globe ritual, read by everything in the scene each frame. */
import { Vector3 } from 'three'
import windowData from '../data/windows.json'
import { GATHER, idleMotion } from '../lib/motion'
import { idleRitual } from '../lib/ritual'

export const ORB_POSITION: [number, number, number] = [0, 1.62, 0.6]
export const ORB_RADIUS = 1

export const HOUSE_IDS = [...new Set((windowData as number[][]).map((row) => row[8]))]

export const live = {
  ritual: idleRitual(),
  held: false,
  /** Visitor asked their system for less motion. */
  calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  /** Where the globe is right now. */
  orb: new Vector3(...ORB_POSITION),
  /** The smooth, drawable version of the ritual (lib/motion.ts). */
  motion: idleMotion(),
}

/** Shared with the snow so the globe can draw it in. */
export const orbUniforms = {
  orbPosition: { value: new Vector3(...ORB_POSITION) },
  orbPull: { value: 0 },
  orbSpin: { value: 0 },
}

/** True while the roll owns the village lights. */
export const rolling = () => live.ritual.phase === 'rolling' || live.ritual.phase === 'stopping' || live.ritual.phase === 'locked'

/** Seconds into the echoes (negative before they begin). */
export const echoTime = () => (live.motion.release < 0 ? -1 : live.motion.release - GATHER)
