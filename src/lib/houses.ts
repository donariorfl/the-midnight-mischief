import windowData from '../data/windows.json'
import { CAMERA } from '../scene/stage'

const rows = windowData as number[][]

export const HOUSES = [...new Set(rows.map((row) => row[8]))]

/** The middle of a house's lit windows in the valley's world space. */
export function houseCentre(house: number): [number, number, number] {
  const mine = rows.filter((row) => row[8] === house)
  if (mine.length === 0) return [0, 2, 0]
  const sum = mine.reduce((a, row) => [a[0] + row[0], a[1] + row[1], a[2] + row[2]], [0, 0, 0])
  return [sum[0] / mine.length, sum[1] / mine.length, sum[2] / mine.length]
}

/** Where the camera ends up when it has closed in on a house: on the line back to its usual place. */
export function diveCamera(house: number, distance = 3.2): [number, number, number] {
  const target = houseCentre(house)
  const away = [CAMERA[0] - target[0], CAMERA[1] - target[1], CAMERA[2] - target[2]]
  const length = Math.hypot(away[0], away[1], away[2]) || 1
  return [
    target[0] + (away[0] / length) * distance,
    target[1] + (away[1] / length) * distance * 0.6,
    target[2] + (away[2] / length) * distance,
  ]
}
