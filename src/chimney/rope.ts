import { BufferAttribute, BufferGeometry } from 'three'

/**
 * The rope as a tube that is rebuilt every frame along a sagging curve from the hands to the hook.
 * UVs follow the 3D track's note: u = around, v = metres along / 0.12 (the twist lives in the normal map);
 * vertex colour carries the same soot falloff as the walls so the rope sits in the same light.
 */
export const ROPE_RADIUS = 0.02
export const ROPE_PITCH = 0.12
const SEGMENTS = 48
const SIDES = 10

export type Point = [number, number, number]

export function createRopeGeometry() {
  const rings = SEGMENTS + 1
  const geometry = new BufferGeometry()
  const count = rings * (SIDES + 1)
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3), 3))
  const index: number[] = []
  for (let i = 0; i < SEGMENTS; i++) {
    for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j
      const b = a + SIDES + 1
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  geometry.setIndex(index)
  return geometry
}

/** A point on a quadratic curve; `sag` pulls the middle down (m) and `sway` sideways. */
export function ropePoint(top: Point, eye: Point, sag: number, sway: [number, number], t: number): Point {
  const mx = (top[0] + eye[0]) / 2 + sway[0]
  const my = (top[1] + eye[1]) / 2 - sag
  const mz = (top[2] + eye[2]) / 2 + sway[1]
  const u = 1 - t
  return [
    u * u * top[0] + 2 * u * t * mx + t * t * eye[0],
    u * u * top[1] + 2 * u * t * my + t * t * eye[1],
    u * u * top[2] + 2 * u * t * mz + t * t * eye[2],
  ]
}

/** The same soot falloff as the walls: high rope is darker. */
export const sootAt = (y: number) => 1 - 0.62 * Math.min(1, Math.max(0, (y - 0.8) / 7.5)) ** 0.75

const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const norm = (a: Point): Point => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Rewrites the tube along the curve. Returns the rope's length in metres. */
export function updateRope(
  geometry: BufferGeometry,
  top: Point,
  eye: Point,
  sag: number,
  sway: [number, number],
): number {
  const position = geometry.getAttribute('position') as BufferAttribute
  const normal = geometry.getAttribute('normal') as BufferAttribute
  const uv = geometry.getAttribute('uv') as BufferAttribute
  const color = geometry.getAttribute('color') as BufferAttribute
  const points: Point[] = []
  for (let i = 0; i <= SEGMENTS; i++) points.push(ropePoint(top, eye, sag, sway, i / SEGMENTS))
  const along: number[] = [0]
  for (let i = 1; i <= SEGMENTS; i++) {
    along.push(
      along[i - 1] +
        Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]),
    )
  }
  let reference: Point = [1, 0, 0]
  for (let i = 0; i <= SEGMENTS; i++) {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(SEGMENTS, i + 1)]
    const tangent = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
    // Carry one frame down the rope so the tube does not twist on itself.
    let side = cross(tangent, reference)
    if (Math.hypot(...side) < 1e-4) side = cross(tangent, [0, 0, 1])
    side = norm(side)
    const up = norm(cross(side, tangent))
    reference = up
    const k = sootAt(points[i][1])
    for (let j = 0; j <= SIDES; j++) {
      const angle = (j / SIDES) * Math.PI * 2
      const nx = Math.cos(angle) * side[0] + Math.sin(angle) * up[0]
      const ny = Math.cos(angle) * side[1] + Math.sin(angle) * up[1]
      const nz = Math.cos(angle) * side[2] + Math.sin(angle) * up[2]
      const v = i * (SIDES + 1) + j
      position.setXYZ(
        v,
        points[i][0] + nx * ROPE_RADIUS,
        points[i][1] + ny * ROPE_RADIUS,
        points[i][2] + nz * ROPE_RADIUS,
      )
      normal.setXYZ(v, nx, ny, nz)
      uv.setXY(v, j / SIDES, along[i] / ROPE_PITCH)
      color.setXYZ(v, k, k * 0.97, k * 0.93)
    }
  }
  position.needsUpdate = normal.needsUpdate = uv.needsUpdate = color.needsUpdate = true
  geometry.computeBoundingSphere()
  return along[SEGMENTS]
}
