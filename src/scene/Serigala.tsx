import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { type Point, poseWolf, ridgeSpot, wolfFarLegs, wolfOutline, wolfPose } from '../lib/wolf'
import { CAMERA, groundAt } from './stage'

const SCALE = 5
const WIDTH = 200 * SCALE
const HEIGHT = 140 * SCALE
// Share of the drawing the animal itself fills, paws to ear tips.
const BODY = (131 - 13) / 140
const PAWS = 129 / 140

/** A closed curve through the points, with a ragged coat along the edge. */
function trace(context: CanvasRenderingContext2D, points: Point[], fur: number) {
  const path = new Path2D()
  const n = points.length
  const at = (i: number) => points[(i + n) % n]
  let strand = 0
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    if (i === 0) path.moveTo(p1[0] * SCALE, p1[1] * SCALE)
    const steps = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.6))
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      // Catmull-Rom, kept a little taut so ears and paws stay crisp.
      const curve = (k: 0 | 1) => {
        const m1 = (p2[k] - p0[k]) * 0.4
        const m2 = (p3[k] - p1[k]) * 0.4
        const t2 = t * t
        const t3 = t2 * t
        return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2
      }
      let x = curve(0)
      let y = curve(1)
      // Same strand every frame, so the coat does not boil.
      const noise = Math.sin(++strand * 91.7) * 43758.5453
      const tuft = (noise - Math.floor(noise)) * (y < 100 ? fur : fur * 0.25)
      const length = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1
      if (strand % 2) {
        x += ((p2[1] - p1[1]) / length) * tuft
        y -= ((p2[0] - p1[0]) / length) * tuft
      }
      path.lineTo(x * SCALE, y * SCALE)
    }
  }
  path.closePath()
  return path
}

function draw(context: CanvasRenderingContext2D, time: number) {
  const pose = wolfPose(time)
  const body = trace(context, poseWolf(wolfOutline, pose), 2.2)
  const legs = wolfFarLegs.map((leg) => trace(context, leg, 0.4))

  context.clearRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = '#18213a'
  for (const leg of legs) context.fill(leg)

  // Moonlight catches the upper edge on the side facing the moon.
  context.fillStyle = '#6f86bd'
  context.fill(body)
  context.save()
  context.clip(body)
  context.filter = `blur(${SCALE * 1.4}px)`
  context.translate(-SCALE * 0.9, SCALE * 2.2)
  // Not pure black: night air sits between us and the animal, darker toward the belly.
  const coat = context.createLinearGradient(0, SCALE * 30, 0, SCALE * 120)
  coat.addColorStop(0, '#1b2542')
  coat.addColorStop(1, '#0c1223')
  context.fillStyle = coat
  context.fill(body)
  context.restore()
}

/** A wolf watching the valley from the left ridge, barely moving. */
export function Serigala() {
  const { width, height } = useThree((state) => state.size)
  const aspect = width / height
  const context = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    return canvas.getContext('2d')!
  }, [])
  const texture = useMemo(() => {
    const made = new CanvasTexture(context.canvas)
    made.colorSpace = SRGBColorSpace
    made.anisotropy = 4
    return made
  }, [context])
  const drawn = useRef(-1)

  useFrame((state) => {
    // 30 redraws a second is plenty for something this slow.
    const tick = Math.floor(state.clock.elapsedTime * 30)
    if (tick === drawn.current) return
    drawn.current = tick
    draw(context, tick / 30)
    texture.needsUpdate = true
  })

  // Narrow screens have no free ridge: the village fills the frame there.
  if (aspect < 1.2) return null

  const spot = ridgeSpot(aspect, CAMERA, groundAt)
  const tall = spot.height / BODY
  const wide = tall * (WIDTH / HEIGHT)
  const [x, y, z] = spot.position

  return (
    <mesh position={[x, y + tall * (PAWS - 0.5) - 0.05, z]}>
      <planeGeometry args={[wide, tall]} />
      <meshBasicMaterial map={texture} transparent alphaTest={0.02} />
    </mesh>
  )
}
