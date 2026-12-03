import { CanvasTexture, NoColorSpace, Vector3 } from 'three'
import rockData from '../data/rocks.json'
import windowData from '../data/windows.json'
import { LIGHTHOUSE_SPOT } from '../lib/lighthouse'

const SIZE = 1024
const SPAN = 40

/**
 * Soft darkening under everything that stands on the ground, painted once from the layout.
 * The canvas maps x/z of -20..20; it is flipped vertically on upload, so z is mirrored here.
 */
let painted: CanvasTexture | null = null

export function contactTexture() {
  if (painted) return painted
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, SIZE, SIZE)

  const scale = SIZE / SPAN
  const dab = (x: number, z: number, radius: number, strength: number) => {
    const cx = (x + SPAN / 2) * scale
    const cy = SIZE - (z + SPAN / 2) * scale
    const r = radius * scale
    const gradient = context.createRadialGradient(cx, cy, r * 0.35, cx, cy, r)
    gradient.addColorStop(0, `rgba(0,0,0,${strength})`)
    gradient.addColorStop(1, 'rgba(0,0,0,0)')
    context.fillStyle = gradient
    context.fillRect(cx - r, cy - r, r * 2, r * 2)
  }

  for (const [x, , z, size] of rockData as number[][]) dab(x, z, size * 1.5, 0.4)
  dab(LIGHTHOUSE_SPOT[0], LIGHTHOUSE_SPOT[1], 1.7, 0.5)
  // Windows trace the house fronts, so a dab under each one darkens the foot of the walls.
  for (const [x, , z] of windowData as number[][]) dab(x, z, 0.8, 0.3)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = NoColorSpace
  painted = texture
  return texture
}

/** Brightness of the left, middle and right stretch of the village, updated as lamps switch. */
export const villageLight = { value: new Vector3() }

const sortedX = (windowData as number[][]).map((pane) => pane[0]).sort((a, b) => a - b)
const thirds = [sortedX[Math.floor(sortedX.length / 3)], sortedX[Math.floor((sortedX.length * 2) / 3)]]

/** Which of the three stretches a window at this x belongs to. */
export const stretchOf = (x: number) => (x < thirds[0] ? 0 : x < thirds[1] ? 1 : 2)

let pools: CanvasTexture | null = null

/**
 * Warm light lying on the snow in front of the windows, one colour channel per stretch. Painted on
 * the ground, so unlike a lamp without shadows it can never shine through a hill or a rock.
 */
export function windowLightTexture() {
  if (pools) return pools
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')!
  context.fillStyle = '#000'
  context.fillRect(0, 0, 512, 512)
  context.globalCompositeOperation = 'lighter'
  const scale = 512 / SPAN
  for (const [x, , z, yaw] of windowData as number[][]) {
    const cx = (x + Math.sin(yaw) * 0.8 + SPAN / 2) * scale
    const cy = 512 - (z + Math.cos(yaw) * 0.8 + SPAN / 2) * scale
    const r = 1.5 * scale
    const color = [0, 0, 0]
    color[stretchOf(x)] = 255
    const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, r)
    gradient.addColorStop(0, `rgba(${color.join(',')},0.34)`)
    gradient.addColorStop(1, `rgba(${color.join(',')},0)`)
    context.fillStyle = gradient
    context.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
  pools = new CanvasTexture(canvas)
  pools.colorSpace = NoColorSpace
  return pools
}
