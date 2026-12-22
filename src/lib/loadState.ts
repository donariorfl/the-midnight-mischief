import { useSyncExternalStore } from 'react'
import { loadRooftopModule, prepareRooftop } from '../rooftop/runtime'
import { MANIFEST, TITLE_FONT } from './manifest'
import { preload, PreloadError } from './preload'
import { type FileProgress, initialReadiness, type Readiness, SHADER_FRAMES, update } from './readiness'

/** The one live record of how ready the experience is. Written by real events only. */
let state: Readiness = initialReadiness()
const listeners = new Set<() => void>()

function change(patch: Partial<Omit<Readiness, 'shown'>>) {
  const next = update(state, patch)
  if (next === state) return
  state = next
  listeners.forEach((listener) => listener())
}

export const getReadiness = () => state
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useReadiness = () => useSyncExternalStore(subscribe, getReadiness)

export const loadEvents = {
  assetsDone: () => change({ assetsDone: true }),
  sceneMounted: () => change({ sceneMounted: true }),
  compiled: () => change({ compiled: true }),
  frameDrawn: () => {
    if (state.compiled && state.frames < SHADER_FRAMES) change({ frames: state.frames + 1 })
  },
  failed: (reason: string) => change({ failure: state.failure ?? reason }),
}

let started = false

/**
 * Starts the real downloads once. Call as early as possible, before the first render.
 * With `rooftop` (the main flow), the loader also waits for the rooftop scene: its module, its files, and the scene
 * built and drawn once behind the loader. If any of that fails, the loader says so and never reaches 100%.
 */
export function startLoading({ rooftop = false }: { rooftop?: boolean } = {}): void {
  if (started) return
  started = true
  let valley: FileProgress[] = []
  let roof: FileProgress[] = []
  const publish = () => change({ files: [...valley, ...roof] })
  const fail = (error: unknown) => {
    const detail = error instanceof PreloadError || error instanceof Error ? error.message : 'unknown error'
    console.error('Loading failed:', error)
    loadEvents.failed(detail)
  }
  const valleyDone = preload(MANIFEST, (files) => {
    valley = files
    publish()
  })
    // The font file is now in cache; wait until the browser has actually decoded it for the title.
    .then(() => document.fonts.load(TITLE_FONT.load))

  if (!rooftop) {
    valleyDone.then(loadEvents.assetsDone).catch(fail)
    return
  }
  change({ rooftop: 'pending' })
  const roofFiles = loadRooftopModule().then(async (mod) => {
    await preload(mod.ASSET_URLS, (files) => {
      roof = files
      publish()
    })
  })
  Promise.all([valleyDone, roofFiles]).then(loadEvents.assetsDone).catch(fail)
  // The scene is built only once its files are in the cache, so building it does not download anything.
  roofFiles
    .then(() => prepareRooftop())
    .then(() => change({ rooftop: 'ready' }))
    .catch((error: unknown) =>
      fail(error instanceof PreloadError ? error : new Error('The rooftop scene could not start.')),
    )
}

/** For tests only. */
export function resetLoading(): void {
  state = initialReadiness()
  started = false
  listeners.forEach((listener) => listener())
}
