/** Shape and quiet idle loop of the wolf on the ridge. Units: a 200 x 140 drawing, y down, paws at 130. */

import { cameraFov } from './camera'

export type Point = [number, number]
export type Pose = { head: number; tail: number; breath: number }

export const LOOP = 16

// Standing, facing right, head slightly low: tail, back, ears, muzzle, chest, near legs.
export const wolfOutline: Point[] = [
  // bushy hanging tail, rump and back
  [22, 112], [23, 98], [30, 84], [40, 70], [51, 61], [64, 59], [78, 62], [92, 59], [104, 50],
  // thick ruff up the neck, small ears, short deep muzzle
  [112, 43], [121, 40], [128, 33], [135, 28], [137, 21], [142, 17], [146, 25], [149, 28], [153, 21], [156, 29],
  [162, 33], [168, 38], [177, 40], [184, 42], [185, 48], [180, 51], [172, 52], [166, 56], [158, 57],
  // throat, deep chest and sturdy near foreleg
  [154, 64], [151, 74], [146, 83], [139, 92], [137, 104], [138, 118], [144, 125], [146, 131], [129, 131],
  [126, 123], [124, 108], [120, 96], [115, 92], [102, 91], [90, 86], [84, 85],
  // heavy thigh, hock and paw
  [82, 95], [75, 103], [73, 110], [79, 119], [87, 125], [90, 131], [73, 131], [66, 123], [56, 111], [55, 103],
  [57, 95], [50, 88], [45, 90], [38, 103], [30, 115],
]

/** The two legs on the far side, drawn behind the body. */
export const wolfFarLegs: Point[][] = [
  [[116, 82], [115, 100], [113, 115], [118, 126], [120, 131], [106, 131], [103, 123], [101, 104], [102, 86]],
  [[80, 80], [94, 94], [90, 108], [96, 120], [103, 130], [89, 131], [80, 121], [74, 108], [66, 92]],
]

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

export function wolfPose(time: number): Pose {
  const turn = (2 * Math.PI) / LOOP
  const at = ((time % LOOP) + LOOP) % LOOP
  // Once a loop the head rises toward the moon, holds, and settles.
  const lift = smooth((at - 9) / 1.8) * (1 - smooth((at - 13) / 2))
  return {
    head: 0.36 * lift + 0.035 * Math.sin(time * turn * 2),
    tail: 0.06 * Math.sin(time * turn * 3) + 0.02 * Math.sin(time * turn * 7),
    breath: 0.8 * Math.sin(time * turn * 5),
  }
}

function rotate([x, y]: Point, [px, py]: Point, angle: number): Point {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c]
}

/** Bends the neck and tail with soft falloff and swells the ribcage; legs never move. */
export function poseWolf(points: Point[], pose: Pose): Point[] {
  return points.map((point) => {
    const [x, y] = point
    const neck = y < 80 ? smooth((x - 108) / 36) : 0
    if (neck > 0) return rotate(point, [118, 70], -pose.head * neck)
    if (x < 52) return rotate(point, [52, 70], pose.tail * smooth((52 - x) / 30))
    const ribs = x > 60 && x < 130 && y < 95 ? Math.sin(((x - 60) / 70) * Math.PI) : 0
    return [x, y - pose.breath * ribs]
  })
}

/**
 * Where the wolf stands: toward the left edge of the frame, on the highest ground in that direction,
 * so it reads as a silhouette against the sky. Height scales with distance to keep its size on screen.
 */
export function ridgeSpot(
  aspect: number,
  eye: [number, number, number],
  heightAt: (x: number, z: number) => number,
): { position: [number, number, number]; height: number } {
  const halfHorizontal = Math.tan((cameraFov(aspect) * Math.PI) / 360) * aspect
  const slopeX = -0.82 * halfHorizontal
  let best = { slope: -Infinity, depth: 12 }
  for (let depth = 10; depth <= 28; depth += 0.25) {
    const slope = (heightAt(eye[0] + slopeX * depth, eye[2] - depth) - eye[1]) / depth
    if (slope > best.slope) best = { slope, depth }
  }
  const x = eye[0] + slopeX * best.depth
  const z = eye[2] - best.depth
  return { position: [x, heightAt(x, z), z], height: best.depth * 0.095 }
}
