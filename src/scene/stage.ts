import { CanvasTexture } from 'three'
import heightData from '../data/height.json'
import { type HeightMap, sampleHeight } from '../lib/ground'

export const CAMERA: [number, number, number] = [0, 5.5, 12]
export const TARGET: [number, number, number] = [0, 2.5, 0]

const map = heightData as HeightMap
export const groundAt = (x: number, z: number) => sampleHeight(map, x, z)

export function radialTexture(stops: [number, string][], size = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const half = size / 2
  const gradient = context.createRadialGradient(half, half, 0, half, half, half)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)
  return new CanvasTexture(canvas)
}
