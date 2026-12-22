import { asset } from '../lib/asset'
/** Scene 2's files. NOT in the loader's manifest: they load when the chimney opens (or are prefetched after Enter). */
export const CHIMNEY_URLS = [
  asset('/chimney/chimney_shaft.glb'),
  asset('/chimney/gifts.glb'),
  asset('/chimney/hook.glb'),
  asset('/chimney/rope_sample.glb'),
]

let prefetched = false

/** Quietly warms the browser cache so the chimney opens faster. Best effort: it never blocks or fails anything. */
export function prefetchChimney(): void {
  if (prefetched) return
  prefetched = true
  for (const url of CHIMNEY_URLS) fetch(url, { priority: 'low' } as RequestInit).catch(() => {})
}
