/**
 * Living soot. The cursor does not stamp holes: it drags a small body of smoke. That body has momentum
 * (it lags the cursor, overshoots a little and settles), and sheds puffs that differ from each other in
 * size, shape, strength, how fast they bite, how long they linger and which way they drift. Some are
 * sharp bites, some are only a veil of fog, and fast strokes throw off thin tendrils to the side. Nothing
 * repeats exactly, so the trail reads as drifting soot rather than a brush.
 *
 * This file is the maths and is deterministic given its random source (tests inject one);
 * src/soot.ts paints it. Times are in seconds, lengths in px of the element being touched.
 */

export type Kind = 'bite' | 'veil'

export type Puff = {
  kind: Kind
  x: number
  y: number
  born: number
  life: number
  radius: number
  power: number
  /** Direction of travel when it was shed, radians; the puff is stretched along it. */
  angle: number
  /** 1 = round; above 1 = a streak along `angle`. */
  stretch: number
  /** 0..1, individual: attack, how it lets go, its sway. */
  seed: number
  /** Own drift in px/s, on top of the rising and the wind. */
  vx: number
  vy: number
  /** How much more it spreads over its life. */
  grow: number
}

export type Brush = {
  /** Mean distance between sheds; the actual gap varies about 40% either way. */
  spacing: number
  /** The smoke body must move faster than this (px/s) to shed anything: a resting mouse stays quiet. */
  minSpeed: number
  /** Speed (px/s) at which a shed reaches its full size, strength and stretch. */
  fullSpeed: number
  radius: number
  power: number
  life: number
  /** Puffs of each kind kept alive at once, oldest first out. */
  max: number
  /** How far outside the element the cursor still counts as touching it. */
  reach: number
  /** How far a puff rises over its life. */
  rise: number
  /** How readily fast strokes throw tendrils off to the side, 0..1. */
  tendrils: number
  /** Spring stiffness of the smoke body toward the cursor; lower = lazier. */
  follow: number
}

export const HEADLINE_BRUSH: Brush = {
  spacing: 13,
  minSpeed: 90,
  fullSpeed: 1100,
  radius: 30,
  power: 1,
  life: 2.8,
  max: 34,
  reach: 60,
  rise: 26,
  tendrils: 0.8,
  follow: 70,
}
export const COPY_BRUSH: Brush = {
  spacing: 9,
  minSpeed: 130,
  fullSpeed: 1100,
  radius: 13,
  power: 0.5,
  life: 1.9,
  max: 14,
  reach: 36,
  rise: 9,
  tendrils: 0.3,
  follow: 90,
}

/** The three small diamonds under the headline: the same soot at their own scale. */
export const DOTS_BRUSH: Brush = {
  spacing: 5,
  minSpeed: 130,
  fullSpeed: 1100,
  radius: 7,
  power: 0.9,
  life: 1.7,
  max: 10,
  reach: 40,
  rise: 5,
  tendrils: 0.15,
  follow: 90,
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const smooth = (t: number) => {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

const age = (p: Puff, now: number) => (now - p.born) / p.life

/** Depth: bites quickly or slowly depending on the puff, lets go at its own pace, with a faint unsteadiness. */
export function puffStrength(p: Puff, now: number): number {
  const u = age(p, now)
  if (u <= 0 || u >= 1) return 0
  const attack = mix(0.09, 0.22, p.seed)
  const release = mix(0.7, 1.7, p.seed)
  const body = (1 - smooth((u - attack) / (1 - attack))) ** release
  const waver = 1 + 0.09 * Math.sin(u * 11 + p.seed * 17) * (1 - u)
  return p.power * smooth(u / attack) * body * waver
}

/** Spreads as it thins, some far more than others. */
export function puffRadius(p: Puff, now: number): number {
  return p.radius * (0.85 + p.grow * smooth(age(p, now)))
}

export type Wind = { x: number; y: number }

/** Smoke rises, is pushed by the slow wind and its own drift, and curls a little around where it began. */
export function puffPosition(p: Puff, now: number, rise: number, wind: Wind): { x: number; y: number } {
  const seconds = Math.max(0, now - p.born)
  const u = clamp(age(p, now), 0, 1)
  const curl = (p.seed - 0.5) * 2 * p.radius * 0.35 * smooth(u)
  return {
    x: p.x + (p.vx + wind.x) * seconds + Math.sin(p.seed * 40 + u * 4) * curl,
    y: p.y + (p.vy + wind.y) * seconds - rise * (0.5 + p.seed) * smooth(u) + Math.cos(p.seed * 40 + u * 4) * curl,
  }
}

/** A slowly changing breeze, px/s. */
export function windAt(now: number): Wind {
  return { x: Math.sin(now * 0.37) * 5 + Math.sin(now * 0.91 + 1) * 2, y: Math.cos(now * 0.23) * 2.5 - 1.5 }
}

export type Random = () => number

type Head = { x: number; y: number; vx: number; vy: number }

export class Trail {
  puffs: Puff[] = []
  private head: Head | null = null
  /** The cursor left and came back elsewhere: the body starts there instead of racing across the gap. */
  private detached = false
  private target = { x: 0, y: 0 }
  private clock = 0
  private owed = 0
  private pathLength = 0
  private phase: [number, number]

  constructor(
    private brush: Brush,
    private random: Random = Math.random,
  ) {
    this.phase = [random() * 6.28, random() * 6.28]
  }

  /** The cursor is at (x, y): the smoke body is drawn toward it, with some lag and overshoot. */
  aim(x: number, y: number, now: number): void {
    this.target = { x, y }
    if (!this.head || this.detached) {
      this.head = { x, y, vx: 0, vy: 0 }
      this.clock = now
      this.owed = 0
      this.detached = false
    }
  }

  /** The cursor left: the body keeps its momentum and settles where it is; the next aim starts afresh. */
  release(): void {
    if (this.head && !this.detached) {
      this.target = { x: this.head.x + this.head.vx * 0.12, y: this.head.y + this.head.vy * 0.12 }
      this.detached = true
    }
  }

  /** Whether the smoke body is still travelling and may shed more. */
  get moving(): boolean {
    return !!this.head && Math.hypot(this.head.vx, this.head.vy) > this.brush.minSpeed * 0.5
  }

  /** Advances the smoke body to `now`, shedding puffs along the way it moved. */
  step(now: number): void {
    const head = this.head
    if (!head) return
    let dt = clamp(now - this.clock, 0, 0.1)
    this.clock = now
    const { follow, spacing, minSpeed, fullSpeed } = this.brush
    const damping = 2 * 0.55 * Math.sqrt(follow)
    while (dt > 0) {
      const h = Math.min(dt, 1 / 120)
      dt -= h
      head.vx += (follow * (this.target.x - head.x) - damping * head.vx) * h
      head.vy += (follow * (this.target.y - head.y) - damping * head.vy) * h
      const dx = head.vx * h
      const dy = head.vy * h
      const speed = Math.hypot(head.vx, head.vy)
      this.pathLength += Math.hypot(dx, dy)
      head.x += dx
      head.y += dy
      if (speed < minSpeed) {
        this.owed = 0
        continue
      }
      this.owed += Math.hypot(dx, dy)
      const gap = spacing * mix(0.6, 1.4, this.random())
      if (this.owed >= gap) {
        this.owed -= gap
        this.shed(head.x, head.y, Math.atan2(head.vy, head.vx), speed, now - dt)
      }
    }
    this.puffs.length > 0 && this.trim()
  }

  private shed(x: number, y: number, angle: number, speed: number, now: number): void {
    const { radius, power, life, tendrils, fullSpeed } = this.brush
    const r = this.random
    const fast = clamp(speed / fullSpeed, 0, 1)
    // The width breathes along the stroke, as smoke does, rather than being constant.
    const breath =
      0.5 +
      0.5 *
        (Math.sin(this.pathLength * 0.021 + this.phase[0]) * 0.6 +
          Math.sin(this.pathLength * 0.057 + this.phase[1]) * 0.4)
    const size = radius * mix(0.45, 1.25, fast) * mix(0.55, 1.35, breath) * mix(0.75, 1.25, r())
    const stretch = 1 + fast * mix(0.6, 1.9, r())
    const seed = r()
    const lived = life * mix(0.6, 1.35, r() ** 1.5)
    const bite: Puff = {
      kind: 'bite',
      x: x + (r() - 0.5) * size * 0.5,
      y: y + (r() - 0.5) * size * 0.5,
      born: now,
      life: lived,
      radius: size,
      power: power * mix(0.45, 1, fast) * mix(0.6, 1, r()),
      angle: angle + (r() - 0.5) * 0.5,
      stretch,
      seed,
      vx: (r() - 0.5) * 14,
      vy: (r() - 0.5) * 10,
      grow: mix(0.25, 1.1, r()),
    }
    this.puffs.push(bite)
    // A wider, fainter veil of fog around it, lingering longer.
    if (r() < 0.55) {
      this.puffs.push({
        ...bite,
        kind: 'veil',
        radius: size * mix(1.7, 2.3, r()),
        power: power * mix(0.14, 0.3, r()),
        life: lived * mix(1.2, 1.7, r()),
        stretch: mix(1, 1.4, r()),
        grow: mix(0.5, 1.2, r()),
        seed: r(),
      })
    }
    // Fast strokes fling a thin tendril off to the side, which blooms a moment later and drifts away.
    if (r() < tendrils * (0.1 + fast * 0.6)) {
      const side = r() < 0.5 ? -1 : 1
      const reach = size * mix(0.9, 1.9, r())
      this.puffs.push({
        ...bite,
        x: x + Math.cos(angle + (side * Math.PI) / 2) * reach,
        y: y + Math.sin(angle + (side * Math.PI) / 2) * reach,
        born: now + mix(0.05, 0.25, r()),
        radius: size * mix(0.3, 0.55, r()),
        power: bite.power * mix(0.6, 1, r()),
        life: lived * mix(0.5, 0.9, r()),
        stretch: mix(1.5, 2.8, r()),
        angle: angle + side * mix(0.2, 0.9, r()),
        vx: Math.cos(angle + (side * Math.PI) / 2) * mix(6, 22, r()),
        vy: Math.sin(angle + (side * Math.PI) / 2) * mix(6, 22, r()),
        seed: r(),
      })
    }
  }

  /** Oldest out first, per kind, when there are more puffs than the painter has shapes for. */
  private trim(): void {
    const { max } = this.brush
    for (const kind of ['bite', 'veil'] as const) {
      const same = this.puffs.filter((p) => p.kind === kind)
      if (same.length > max) {
        const drop = new Set(same.slice(0, same.length - max))
        this.puffs = this.puffs.filter((p) => !drop.has(p))
      }
    }
  }

  prune(now: number): void {
    this.puffs = this.puffs.filter((p) => now - p.born < p.life)
  }

  /** Something is left to draw or may still be shed. */
  get alive(): boolean {
    return this.puffs.length > 0 || this.moving
  }
}
