import { CanvasTexture, NoColorSpace } from 'three'
import rockData from '../data/rocks.json'
import windowData from '../data/windows.json'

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
  // Windows trace the house fronts, so a dab under each one darkens the foot of the walls.
  for (const [x, , z] of windowData as number[][]) dab(x, z, 0.8, 0.3)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = NoColorSpace
  painted = texture
  return texture
}
