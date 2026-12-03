const FADE = 0.45

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/**
 * Lamp brightness of one window at a moment in time. Every window keeps its own rhythm: each slot of
 * a few seconds it is either lit or dark, crossfading at the start of the slot, with a little candle
 * shiver while lit.
 */
export function windowLevel(time: number, seed: number): number {
  const slot = 6 + hash(seed) * 16
  const odds = 0.15 + hash(seed + 1) * 0.75
  const local = time / slot + hash(seed + 2)
  const index = Math.floor(local)
  const lit = (i: number) => (hash(seed * 13.37 + i * 7.77) < odds ? 1 : 0)
  const blend = smooth(Math.min(1, ((local - index) * slot) / FADE))
  const level = lit(index - 1) * (1 - blend) + lit(index) * blend
  const shiver = 0.88 + 0.07 * Math.sin(time * 5.3 + seed) + 0.05 * Math.sin(time * 8.9 + seed * 2.1)
  return level * shiver
}
