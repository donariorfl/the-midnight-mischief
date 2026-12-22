import type { RooftopHost } from './contract'

/**
 * The rooftop scene (3d-design/midnight) as one long-lived, hidden-until-needed instance.
 *
 * The scene is not imported by name: `import.meta.glob` finds it if the folder is there and yields nothing if it is not,
 * so a checkout without 3d-design still builds and the loader says plainly that the rooftop is missing instead of
 * pretending it is ready. The scene's own files are only ever read, never changed, from here.
 *
 * Lifecycle: `prepareRooftop()` builds it once behind the loader (canvas in a hidden stage, programs compiled, one
 * frame drawn, no animation loop). `openRooftop()` shows it and starts its loop; `closeRooftop()` fades it out and
 * stops the loop, so the valley and the rooftop never render at the same time.
 */
export type RooftopScene = {
  host: RooftopHost
  canvas: HTMLCanvasElement
  start(): void
  stop(): void
  dispose(): void
}

export type RooftopModule = {
  ASSET_URLS: string[]
  createRooftop(options: {
    container?: HTMLElement
    search?: string
    external?: boolean
    standalone?: boolean
    autostart?: boolean
    /** The hen carries a closed sack until `host.setLoot` names the won item. */
    sack?: boolean
    /** The soft night-glow over the scene; `?dream=0` on the page turns it off to compare. */
    dream?: boolean
  }): Promise<RooftopScene>
}

const found = import.meta.glob('../../3d-design/midnight/main.js')

export const rooftopPresent = Object.keys(found).length > 0

export async function loadRooftopModule(): Promise<RooftopModule> {
  const load = Object.values(found)[0]
  if (!load) throw new Error('The rooftop scene is not part of this build.')
  return (await load()) as RooftopModule
}

let building: Promise<RooftopScene> | null = null
let scene: RooftopScene | null = null
let stage: HTMLDivElement | null = null
let stopTimer = 0

/** Fade-out length in ms; the loop keeps running until it ends. */
const FADE_MS = 600

export function prepareRooftop(): Promise<RooftopScene> {
  if (building) return building
  const attempt = (async () => {
    const mod = await loadRooftopModule()
    const root = document.createElement('div')
    root.className = 'rooftop-stage'
    root.dataset.open = 'false'
    document.body.append(root)
    try {
      // An empty `search` keeps the page's own query (?seed, ?debug, ...) away from the scene's preview switches.
      scene = await mod.createRooftop({ container: root, search: '', external: true, autostart: false, sack: true, dream: new URLSearchParams(window.location.search).get('dream') !== '0' })
    } catch (error) {
      root.remove()
      throw error
    }
    stage = root
    return scene
  })()
  building = attempt
  attempt.catch(() => {
    if (building === attempt) building = null
  })
  return attempt
}

/** Where the game's overlay and cards go: inside the stage, so they hide with it. */
export const rooftopStage = () => stage

export function openRooftop(): RooftopScene | null {
  if (!scene || !stage) return null
  window.clearTimeout(stopTimer)
  stage.dataset.open = 'true'
  scene.start()
  return scene
}

export function closeRooftop() {
  if (!stage) return
  stage.dataset.open = 'false'
  window.clearTimeout(stopTimer)
  stopTimer = window.setTimeout(() => scene?.stop(), FADE_MS)
}

/** Frees the GPU side. Not used in the normal flow; for tests and a deliberate teardown. */
export function disposeRooftop() {
  window.clearTimeout(stopTimer)
  scene?.dispose()
  stage?.remove()
  scene = null
  stage = null
  building = null
}
