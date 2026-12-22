/** The one live state of the globe ritual, read by everything in the scene each frame. */
import { Vector3 } from 'three'
import windowData from '../data/windows.json'
import { idleMotion } from '../lib/motion'
import { idleRitual } from '../lib/ritual'

export const ORB_POSITION: [number, number, number] = [0, 1.62, 0.6]
export const ORB_RADIUS = 1
/** How long the picture takes to come up out of the dark and into focus once the loader starts to open. */
export const ARRIVE_SECONDS = 4.2

export const HOUSE_IDS = [...new Set((windowData as number[][]).map((row) => row[8]))]

export const live = {
  ritual: idleRitual(),
  held: false,
  /** The visitor pressed "Enter the experience"; the globe ignores input before that. */
  entered: false,
  /** The glass and its gift, 0 on the landing and easing to 1 after Enter (lib/orbShow.ts). */
  orbShow: 0,
  /** The warm light at the globe's place, which leads the glass. */
  orbLight: 0,
  /** The valley's own lighting on surfaces: off on the landing, back after Enter. */
  lights: 0,
  /** How far the colour has spread out from the globe, 0 on the landing. */
  reveal: 0,
  /** Snow leaning toward the globe during the entrance. */
  introPull: 0,
  /** The dive toward the house the light locked on: 0 in the valley, 1 as scene 2 takes over (lib/stage.ts). */
  dive: 0,
  diveHouse: -1,
  /** The camera's slow breath toward the globe during the entrance. */
  dolly: 0,
  /** The picture arriving out of the loader: 0 dark and out of focus, 1 settled. Starts when the loader begins to open. */
  arrive: 0,
  arriving: false,
  /** Seconds since Enter, for that fade. */
  sinceEntered: 0,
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
