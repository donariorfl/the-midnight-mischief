/** The globe is gone in a blink; what remains is its echo, ringing out in fading waves. */

export const ECHOES = [
  { at: 0, strength: 1 },
  { at: 0.16, strength: 0.72 },
  { at: 0.37, strength: 0.52 },
  { at: 0.66, strength: 0.37 },
  { at: 1.05, strength: 0.26 },
]

/** How long one echo stays visible. */
export const ECHO_LIFE = 1.5

/** A thump on every echo, for light and camera. */
export function echoPulse(since: number): number {
  // Swells in over a few frames, then dies away: felt, never snapped.
  return ECHOES.reduce((sum, { at, strength }) => {
    const age = since - at
    return age <= 0 ? sum : sum + strength * 1.3 * (1 - Math.exp(-age * 14)) * Math.exp(-age * 6)
  }, 0)
}

/** Radius of one echo ring of a given age, from the full on-screen radius of the globe. */
export function echoRadius(globeRadius: number, age: number): number {
  return globeRadius * (1 + 7 * (1 - Math.exp(-age * 1.9)))
}
