export type Bounds = { halfWidth: number; top: number; floor: number }

const MAX_STEP = 0.05

export function createSnow(count: number, bounds: Bounds, random: () => number) {
  const positions = new Float32Array(count * 3)
  const speeds = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (random() * 2 - 1) * bounds.halfWidth
    positions[i * 3 + 1] = bounds.floor + random() * (bounds.top - bounds.floor)
    positions[i * 3 + 2] = (random() * 2 - 1) * bounds.halfWidth
    speeds[i] = 0.4 + random() * 0.9
  }
  return { positions, speeds }
}

/** Moves flakes down in place. dt is capped so returning to a background tab does not teleport them. */
export function stepSnow(positions: Float32Array, speeds: Float32Array, dt: number, bounds: Bounds): void {
  const step = Math.min(dt, MAX_STEP)
  for (let i = 0; i < speeds.length; i++) {
    let y = positions[i * 3 + 1] - speeds[i] * step
    if (y < bounds.floor) y += bounds.top - bounds.floor
    positions[i * 3 + 1] = y
  }
}

/** Clock for the sideways sway, capped like the fall so hidden tabs do not cause a jump. */
export function advanceTime(time: number, dt: number): number {
  return time + Math.min(dt, MAX_STEP)
}

const smooth = (value: number) => {
  const t = Math.min(1, Math.max(0, value))
  return t * t * (3 - 2 * t)
}

/** Opacity of a flake: fades in at the top and dissolves as it lands, so nothing pops. */
export function flakeFade(y: number, ground: number, top: number): number {
  return smooth((y - ground) / 0.7) * smooth((top - y) / 2)
}
