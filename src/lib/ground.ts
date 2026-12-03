export type HeightMap = { size: number; half: number; heights: number[] }

/** Bilinear height at world x/z. Rows of the map follow z, columns follow x. */
export function sampleHeight(map: HeightMap, x: number, z: number): number {
  const last = map.size - 1
  const cell = (value: number) => Math.min(last, Math.max(0, ((value + map.half) / (2 * map.half)) * last))
  const col = cell(x)
  const row = cell(z)
  const c = Math.min(last - 1, Math.floor(col))
  const r = Math.min(last - 1, Math.floor(row))
  const at = (i: number, j: number) => map.heights[j * map.size + i]
  const tx = col - c
  const tz = row - r
  const near = at(c, r) * (1 - tx) + at(c + 1, r) * tx
  const far = at(c, r + 1) * (1 - tx) + at(c + 1, r + 1) * tx
  return near * (1 - tz) + far * tz
}

type Vec3 = [number, number, number]

/** First point where a ray dips under the ground, or null if it never does. */
export function marchRay(
  origin: Vec3,
  direction: Vec3,
  heightAt: (x: number, z: number) => number,
  maxDistance = 60,
): Vec3 | null {
  const point = (t: number): Vec3 => [
    origin[0] + direction[0] * t,
    origin[1] + direction[1] * t,
    origin[2] + direction[2] * t,
  ]
  const under = (t: number) => {
    const [x, y, z] = point(t)
    return y <= heightAt(x, z)
  }
  const STEP = 0.25
  for (let t = STEP; t <= maxDistance; t += STEP) {
    if (!under(t)) continue
    let low = t - STEP
    let high = t
    for (let i = 0; i < 8; i++) {
      const middle = (low + high) / 2
      if (under(middle)) high = middle
      else low = middle
    }
    return point(high)
  }
  return null
}
