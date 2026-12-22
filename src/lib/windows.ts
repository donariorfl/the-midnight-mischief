const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Lamp brightness of one window. All windows are on while the valley is at rest; each keeps its own
 * strength and a slow candle shiver. Switching off belongs to the slot machine, not here.
 */
export function windowLevel(time: number, seed: number): number {
  const strength = 0.78 + hash(seed) * 0.18
  const shiver = 0.025 * Math.sin(time * 5.3 + seed) + 0.015 * Math.sin(time * 8.9 + seed * 2.1)
  return Math.min(1, strength + shiver)
}
