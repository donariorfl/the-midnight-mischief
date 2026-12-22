/**
 * The chimney mechanic, as a small pendulum simulation with no rendering in it. A gift hangs from a
 * rope whose top is held by the player's hands (which they can move a little, and so swing the gift),
 * the rope is hauled in while the button is held, the shaft's draught pushes the gift about, and every
 * knock against a wall makes noise. Fill the noise and the owner is up (busted); reach the top and it is
 * a success. Lengths are metres in the asset's glTF space (Y up), times in seconds.
 *
 * Every number marked TUNING is a feel knob, not a rule. What is deliberately NOT decided here: what a
 * gift is worth, what happens after busted, whether there is a retry.
 */

export type Vec3 = [number, number, number]

/** Where the rope's top hangs when the hands are at rest (Anchor_RopeTop in the manifest). */
export const ANCHOR: Vec3 = [0, 9.65, 0.15]
export const WALL = 1.3
/** Reaching this height with the gift's grip point counts as out of the chimney. */
export const SUCCESS_Y = 9.1

export type GiftSpec = {
  name: string
  /** Floor slot (x, z) and the height of the grip point above the floor. */
  slot: [number, number]
  attachY: number
  /** Grip point above the gift's centre: how far the body hangs below the rope. */
  hang: number
  /** Horizontal radius used against the walls. */
  radius: number
  yaw: number
}

/** From chimney_manifest.json: slots, attach heights, hang offsets, collider sizes. */
export const GIFTS: GiftSpec[] = [
  { name: 'Cube', slot: [-0.68, 0.58], attachY: 0.52, hang: 0.26, radius: 0.3, yaw: 0.35 },
  { name: 'Shoebox', slot: [0.62, 0.7], attachY: 0.26, hang: 0.13, radius: 0.4, yaw: -0.5 },
  { name: 'HatBox', slot: [0.02, -0.1], attachY: 0.4, hang: 0.2, radius: 0.3, yaw: 0.9 },
  { name: 'Prism', slot: [-0.52, -0.66], attachY: 0.66, hang: 0.33, radius: 0.3, yaw: 0.2 },
  { name: 'Sack', slot: [0.7, -0.56], attachY: 0.58, hang: 0.33, radius: 0.28, yaw: -0.3 },
]

/** A ledge pokes into the shaft: which wall, how far, and the heights it spans. */
type Ledge = { axis: 'z'; side: -1 | 1; poke: number; y0: number; y1: number }
const LEDGES: Ledge[] = [
  { axis: 'z', side: -1, poke: 0.14, y0: 6.3, y1: 6.65 },
  { axis: 'z', side: 1, poke: 0.1, y0: 3.1, y1: 3.4 },
]

export const TUNING = {
  gravity: 9.81,
  /** How fast the rope is hauled in while the button is held (m/s). */
  haul: 0.85,
  /** Air and rope drag, per second. */
  drag: 0.16,
  /** The shaft's draught pushing the gift about (m/s^2); scaled by difficulty. */
  gust: 2.7,
  /** How far the player's hands can move the rope's top from rest (m). */
  reach: 0.62,
  /** How quickly the hands follow the mouse (1/s): higher is snappier. */
  handsFollow: 7,
  /** Bounce off a wall: 0 = dead, 1 = perfectly springy. */
  bounce: 0.32,
  /** Noise made by a knock: (impactSpeed - quiet) * gain, capped. */
  impactQuiet: 0.18,
  impactGain: 0.3,
  impactCap: 0.55,
  /** Noise per second per m/s of sliding along a wall. */
  scrape: 0.16,
  /** How fast noise dies away when quiet (per second). */
  calm: 0.07,
  flightSeconds: 0.55,
  missSeconds: 1.1,
}

export type Phase = 'aim' | 'flying' | 'latched' | 'missed' | 'success' | 'busted'

export type Sim = {
  phase: Phase
  time: number
  /** Gift being hauled (or flown at), or -1. */
  gift: number
  /** 0.5..1.5: scales the draught and the noise of knocks. Not a rule, a hook for rarity. */
  difficulty: number
  /** Where the hands hold the rope's top now, and where they are heading. */
  hands: Vec3
  handsTarget: [number, number]
  /** Gift grip point, its velocity, and the rope length. */
  p: Vec3
  v: Vec3
  length: number
  /** 0 on the floor, grows as the gift is lifted: drives the visual. */
  hauling: boolean
  noise: number
  /** Last knock, for sound and shake. `at` is the sim time it happened. */
  knock: { at: number; speed: number; normal: Vec3 } | null
  /** Hook flight and miss state. */
  flight: { from: Vec3; to: Vec3; t: number; hit: boolean }
  seed: number
  /** Seconds the player has been hauling, a statistic for the placeholder screens. */
  hauled: number
}

export function createSim(seed = 1, difficulty = 1): Sim {
  return {
    phase: 'aim',
    time: 0,
    gift: -1,
    difficulty,
    hands: [...ANCHOR],
    handsTarget: [0, 0],
    p: [0, 0, 0],
    v: [0, 0, 0],
    length: 0,
    hauling: false,
    noise: 0,
    knock: null,
    flight: { from: [...ANCHOR], to: [...ANCHOR], t: 0, hit: false },
    seed,
    hauled: 0,
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const len3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2])

export const giftAttachPoint = (gift: number): Vec3 => [GIFTS[gift].slot[0], GIFTS[gift].attachY, GIFTS[gift].slot[1]]

/** The draught: slow, different on each axis, never the same twice (by seed). */
export function gust(time: number, seed: number, amount: number): [number, number] {
  const a = seed * 1.7
  const b = seed * 2.9
  // A slow breathing draught, a quicker flutter on top, and now and then a sharper puff.
  const puff = (t: number, phase: number) => Math.max(0, Math.sin(t * 0.9 + phase)) ** 6
  return [
    amount *
      (Math.sin(time * 0.62 + a) * 0.5 +
        Math.sin(time * 1.73 + b) * 0.3 +
        Math.sin(time * 3.1 + a) * 0.12 +
        puff(time, a) * 0.55),
    amount *
      (Math.sin(time * 0.51 + b + 1) * 0.5 +
        Math.sin(time * 1.37 + a + 2) * 0.3 +
        Math.sin(time * 2.7 + b) * 0.12 -
        puff(time, b) * 0.5),
  ]
}

/** Free width at a height: the plain walls, narrowed by a ledge when the gift is level with one. */
export function limits(centreY: number, radius: number) {
  let minZ = -WALL + radius
  let maxZ = WALL - radius
  // A ledge is a corbel: the gift meets it over a short slope, not a step, so nothing pops as it passes.
  const ramp = 0.3
  const smooth01 = (t: number) => {
    const u = Math.min(1, Math.max(0, t))
    return u * u * (3 - 2 * u)
  }
  for (const ledge of LEDGES) {
    const w = smooth01((centreY - (ledge.y0 - ramp)) / ramp) * smooth01((ledge.y1 + ramp - centreY) / ramp)
    if (w <= 0) continue
    if (ledge.side < 0) minZ = Math.max(minZ, -WALL + ledge.poke * w + radius)
    else maxZ = Math.min(maxZ, WALL - ledge.poke * w - radius)
  }
  return { minX: -WALL + radius, maxX: WALL - radius, minZ, maxZ }
}

/** Throws the hook at gift `index` (it will latch) or, with `index` -1, at a floor point (it will miss). */
export function fire(sim: Sim, index: number, floorPoint?: Vec3): void {
  if (sim.phase !== 'aim') return
  const to = index >= 0 ? giftAttachPoint(index) : (floorPoint ?? [0, 0, 0])
  sim.gift = index
  sim.flight = { from: [...sim.hands], to: [...to], t: 0, hit: index >= 0 }
  sim.phase = 'flying'
}

/** Back to aiming, with everything reset. */
export function reset(sim: Sim): void {
  Object.assign(sim, createSim(sim.seed + 1, sim.difficulty))
}

export type Input = {
  /** Where the hands should go, -1..1 each way (screen right, screen up). */
  hands: [number, number]
  haul: boolean
}

/** Screen up is world -z from the starting camera, so up on the screen moves the hands away from us. */
const handsGoal = (input: Input): [number, number] => [input.hands[0] * TUNING.reach, -input.hands[1] * TUNING.reach]

function knock(sim: Sim, normal: Vec3, speed: number): void {
  const { impactQuiet, impactGain, impactCap } = TUNING
  sim.noise += clamp((speed - impactQuiet) * impactGain, 0, impactCap) * sim.difficulty
  sim.knock = { at: sim.time, speed, normal }
}

/** One physics step. Call with small dt (the caller sub-steps); the sim is deterministic for a seed. */
export function step(sim: Sim, dt: number, input: Input): void {
  sim.time += dt
  // The hands follow the mouse smoothly: the player moves hands, never the gift directly.
  const goal = handsGoal(input)
  const k = 1 - Math.exp(-TUNING.handsFollow * dt)
  sim.hands[0] += (goal[0] - (sim.hands[0] - ANCHOR[0])) * k
  sim.hands[2] += (ANCHOR[2] + goal[1] - sim.hands[2]) * k
  sim.hands[1] = ANCHOR[1]

  if (sim.phase === 'flying') {
    sim.flight.t += dt / TUNING.flightSeconds
    if (sim.flight.t >= 1) {
      sim.flight.t = 1
      if (sim.flight.hit) {
        sim.phase = 'latched'
        sim.p = [...sim.flight.to]
        sim.v = [0, 0, 0]
        sim.length = Math.hypot(sim.p[0] - sim.hands[0], sim.p[1] - sim.hands[1], sim.p[2] - sim.hands[2])
        sim.knock = { at: sim.time, speed: 0.4, normal: [0, 1, 0] }
      } else {
        sim.phase = 'missed'
        sim.flight.t = 0
      }
    }
    return
  }
  if (sim.phase === 'missed') {
    sim.flight.t += dt / TUNING.missSeconds
    if (sim.flight.t >= 1) {
      sim.phase = 'aim'
      sim.gift = -1
    }
    return
  }
  if (sim.phase !== 'latched') return

  const spec = GIFTS[sim.gift]
  const A = sim.hands
  sim.hauling = input.haul
  if (input.haul) {
    sim.length = Math.max(0.15, sim.length - TUNING.haul * dt)
    sim.hauled += dt
  }

  // Forces: gravity, the draught (stronger the higher it is, where the shaft is draughtiest), drag.
  // A gift lying on the floor barely feels it, and does not skate about: it takes the rope to lift it.
  const grounded = sim.p[1] <= spec.attachY + 1e-3
  const [gx, gz] = gust(
    sim.time,
    sim.seed,
    TUNING.gust * sim.difficulty * (grounded ? 0.12 : 0.7 + 0.5 * clamp(sim.p[1] / 9, 0, 1)),
  )
  const damp = Math.exp(-(TUNING.drag + (grounded ? 7 : 0)) * dt)
  sim.v[0] = (sim.v[0] + gx * dt) * damp
  sim.v[1] = (sim.v[1] - TUNING.gravity * dt) * damp
  sim.v[2] = (sim.v[2] + gz * dt) * damp
  const before: Vec3 = [...sim.p]
  sim.p[0] += sim.v[0] * dt
  sim.p[1] += sim.v[1] * dt
  sim.p[2] += sim.v[2] * dt

  // The rope: it can pull but not push. Past its length the gift is drawn back onto the sphere.
  const dx = sim.p[0] - A[0]
  const dy = sim.p[1] - A[1]
  const dz = sim.p[2] - A[2]
  const dist = Math.hypot(dx, dy, dz)
  if (dist > sim.length) {
    const s = sim.length / dist
    sim.p = [A[0] + dx * s, A[1] + dy * s, A[2] + dz * s]
  }

  // Floor: the gift rests on it until the rope lifts it.
  if (sim.p[1] < spec.attachY) {
    sim.p[1] = spec.attachY
  }

  // Velocity is what actually happened: where the rope and the floor left the gift. Without this, gravity
  // would pile up speed in a gift the rope is holding, and the first knock on a wall would be enormous.
  sim.v = [(sim.p[0] - before[0]) / dt, (sim.p[1] - before[1]) / dt, (sim.p[2] - before[2]) / dt]

  // Walls and ledges, against the gift's body, which hangs a little below its grip point.
  let touching = 0
  let slide = 0
  for (let pass = 0; pass < 2; pass++) {
    const centreY = sim.p[1] - spec.hang
    const lim = limits(centreY, spec.radius)
    const velocity = [(sim.p[0] - before[0]) / dt, 0, (sim.p[2] - before[2]) / dt]
    const hits: [number, Vec3, number][] = []
    if (sim.p[0] < lim.minX) hits.push([0, [1, 0, 0], lim.minX])
    if (sim.p[0] > lim.maxX) hits.push([0, [-1, 0, 0], lim.maxX])
    if (sim.p[2] < lim.minZ) hits.push([2, [0, 0, 1], lim.minZ])
    if (sim.p[2] > lim.maxZ) hits.push([2, [0, 0, -1], lim.maxZ])
    for (const [axis, normal, edge] of hits) {
      sim.p[axis] = edge
      const into = -(sim.v[axis] * normal[axis])
      if (into > 0) {
        sim.v[axis] += (1 + TUNING.bounce) * into * normal[axis]
        if (into > TUNING.impactQuiet) knock(sim, normal, into)
      }
      touching++
      slide += Math.abs(axis === 0 ? velocity[2] : velocity[0])
    }
    if (hits.length === 0) break
  }
  if (touching > 0) {
    sim.noise += TUNING.scrape * slide * 0.5 * sim.difficulty * dt
    // Scraping also bleeds speed: a gift dragged along stone slows.
    sim.v[0] *= 1 - 1.2 * dt
    sim.v[2] *= 1 - 1.2 * dt
  }

  sim.noise = clamp(sim.noise - TUNING.calm * dt, 0, 1.5)
  if (sim.noise >= 1) {
    sim.noise = 1
    sim.phase = 'busted'
    return
  }
  if (sim.p[1] >= SUCCESS_Y) {
    sim.phase = 'success'
    sim.hauling = false
  }
}

/** Distance from a point to the closest gift attach point within `tolerance`, else -1: forgiving aim. */
export function pickGift(point: Vec3, tolerance = 0.62): number {
  let best = -1
  let bestD = tolerance
  GIFTS.forEach((_, i) => {
    const a = giftAttachPoint(i)
    const d = Math.hypot(point[0] - a[0], point[2] - a[2])
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  return best
}

/** Point on the hook's path: a quick, slightly arched throw from the hands to the target. */
export function flightPoint(flight: Sim['flight'], from: Vec3 = flight.from): Vec3 {
  const t = 1 - (1 - flight.t) ** 2.2
  const arc = Math.sin(Math.PI * t) * 0.25
  return [
    from[0] + (flight.to[0] - from[0]) * t,
    from[1] + (flight.to[1] - from[1]) * t + arc,
    from[2] + (flight.to[2] - from[2]) * t,
  ]
}

export { len3 }
