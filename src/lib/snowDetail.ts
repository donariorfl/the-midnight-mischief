/**
 * Clean fresh snow as a seamless tile: soft clumps, faint wind ripples and fine grain.
 * Made here because every scanned snow surface has footprints or twigs that repeat visibly.
 * RGBA bytes: R/G are the surface tilt in x/y, B is the broad height, A is opaque.
 */

const hash = (x: number, y: number, seed: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return n - Math.floor(n)
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/** Value noise that repeats every periodX by periodY cells. */
function noise(u: number, v: number, periodX: number, periodY: number, seed: number) {
  const x = u * periodX
  const y = v * periodY
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = smooth(x - ix)
  const fy = smooth(y - iy)
  const corner = (cx: number, cy: number) => hash((ix + cx) % periodX, (iy + cy) % periodY, seed)
  const near = corner(0, 0) * (1 - fx) + corner(1, 0) * fx
  const far = corner(0, 1) * (1 - fx) + corner(1, 1) * fx
  return near * (1 - fy) + far * fy - 0.5
}

export function snowDetail(size: number): Uint8Array {
  const height = new Float32Array(size * size)
  const broad = new Float32Array(size * size)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size
      const v = j / size
      const clumps = noise(u, v, 5, 5, 1) + noise(u, v, 11, 11, 2) * 0.5
      broad[j * size + i] = clumps
      // Heights are in texels, so the tilt looks the same at any texture size.
      height[j * size + i] =
        size *
        (clumps * 0.02 +
          noise(u, v, 7, 19, 3) * 0.008 +
          noise(u, v, 31, 31, 4) * 0.004 +
          noise(u, v, 64, 64, 5) * 0.0016)
    }
  }

  const wrap = (n: number) => (n + size) % size
  const data = new Uint8Array(size * size * 4)
  const byte = (value: number) => Math.round(Math.min(255, Math.max(0, value)))
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const dx = (height[j * size + wrap(i + 1)] - height[j * size + wrap(i - 1)]) / 2
      const dy = (height[wrap(j + 1) * size + i] - height[wrap(j - 1) * size + i]) / 2
      const length = Math.hypot(dx, dy, 1)
      const at = (j * size + i) * 4
      data[at] = byte(127.5 - (dx / length) * 127.5)
      data[at + 1] = byte(127.5 - (dy / length) * 127.5)
      data[at + 2] = byte(127.5 + broad[j * size + i] * 200)
      data[at + 3] = 255
    }
  }
  return data
}
