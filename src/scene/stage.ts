import { CanvasTexture, DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat } from 'three'
import heightData from '../data/height.json'
import { type HeightMap, sampleHeight } from '../lib/ground'

export const CAMERA: [number, number, number] = [0, 4.1, 12]
export const TARGET: [number, number, number] = [0, 3.0, 0]

const map = heightData as HeightMap
export const groundAt = (x: number, z: number) => sampleHeight(map, x, z)

/** Bare ground height as a texture. u follows x, v follows z, both over -half..half. */
export function groundTexture() {
  const { size, ground } = heightData
  const data = Uint16Array.from(ground, (h) => DataUtils.toHalfFloat(h))
  const texture = new DataTexture(data, size, size, RedFormat, HalfFloatType)
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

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
