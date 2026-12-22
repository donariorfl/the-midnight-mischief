/**
 * What "ready" means, and how far along it is. Every number here comes from something that really
 * happened (bytes received, the scene committed, a shader compile that resolved, frames drawn);
 * nothing is timed or invented.
 *
 * Scope: the manifest in `manifest.ts`, the valley scene, and the rooftop scene (its module, its files, and the scene
 * itself built and drawn once). Anything not listed there (sound, prize art, a loot pool) is NOT covered and is never
 * reported as loaded.
 */

export type FileProgress = {
  url: string
  received: number
  /** From the server's Content-Length; null when the server did not say. */
  total: number | null
  done: boolean
}

export type Readiness = {
  files: FileProgress[]
  /** Every manifest file downloaded and every manifest font decoded. */
  assetsDone: boolean
  /** The scene finished suspending and was committed, so models and textures are parsed. */
  sceneMounted: boolean
  /** gl.compileAsync resolved for the mounted scene. */
  compiled: boolean
  /** Frames drawn after the compile, which also builds the post-processing passes. */
  frames: number
  /**
   * The rooftop scene: 'off' where this page does not use it, 'pending' until its module is loaded, its files are in and
   * the scene has been built and drawn once, then 'ready'.
   */
  rooftop: 'off' | 'pending' | 'ready'
  failure: string | null
  /** High-water mark, 0..1. Reaches 1 only when ready, and never goes backwards. */
  shown: number
}

/** Share of the bar given to each stage. Downloads dominate; the rest still take real time. */
export const WEIGHTS = { files: 0.5, scene: 0.2, shaders: 0.15, rooftop: 0.15 } as const
/** Frames that must be drawn after the compile before the scene counts as warm. */
export const SHADER_FRAMES = 4

export const initialReadiness = (): Readiness => ({
  files: [],
  assetsDone: false,
  sceneMounted: false,
  compiled: false,
  frames: 0,
  rooftop: 'off',
  failure: null,
  shown: 0,
})

/**
 * Byte progress over all files. A file whose size is unknown counts as the average known file until it
 * finishes, so the bar neither lies about it nor freezes on it.
 */
export function filesFraction(files: FileProgress[]): number {
  if (files.length === 0) return 0
  const known = files.filter((file) => file.total !== null && file.total > 0)
  const average = known.length ? known.reduce((sum, file) => sum + file.total!, 0) / known.length : 1
  let got = 0
  let want = 0
  for (const file of files) {
    const total = file.total && file.total > 0 ? file.total : average
    want += total
    got += file.done ? total : Math.min(file.received, total)
  }
  return want === 0 ? 0 : got / want
}

export function isReady(r: Readiness): boolean {
  return (
    r.failure === null &&
    r.assetsDone &&
    r.sceneMounted &&
    r.compiled &&
    r.frames >= SHADER_FRAMES &&
    r.rooftop !== 'pending'
  )
}

export function fraction(r: Readiness): number {
  const files = r.assetsDone ? 1 : Math.min(0.99, filesFraction(r.files))
  const scene = r.sceneMounted ? 1 : 0
  const shaders = r.compiled ? 0.5 + 0.5 * Math.min(1, r.frames / SHADER_FRAMES) : 0
  // Where the page does not use the rooftop, its share goes back to the valley's own stages, as before it existed.
  if (r.rooftop === 'off') return 0.6 * files + 0.25 * scene + 0.15 * shaders
  const rooftop = r.rooftop === 'pending' ? 0 : 1
  return WEIGHTS.files * files + WEIGHTS.scene * scene + WEIGHTS.shaders * shaders + WEIGHTS.rooftop * rooftop
}

/** Applies a change and keeps `shown` monotonic. */
export function update(r: Readiness, patch: Partial<Omit<Readiness, 'shown'>>): Readiness {
  const next = { ...r, ...patch }
  const shown = isReady(next) ? 1 : Math.min(0.99, Math.max(r.shown, fraction(next)))
  return { ...next, shown }
}

export const percent = (r: Readiness): number => Math.floor(r.shown * 100)

/** Fastest the shown number may climb, in percent per second, so quick loads still count up legibly. */
export const MAX_DISPLAY_RATE = 55

/**
 * One step of the number the visitor sees. It chases the real progress and can never pass it: the display
 * only ever lags the truth, it does not invent any. Fast loads (cache, localhost) therefore count up
 * instead of appearing already done.
 */
export function nextDisplayed(current: number, real: number, dt: number): number {
  if (current >= real) return real
  if (dt <= 0) return current
  const gap = real - current
  if (gap < 0.5) return real
  const step = Math.min(gap, MAX_DISPLAY_RATE * dt, gap * 6 * dt + 8 * dt)
  return current + step
}
