import { useSyncExternalStore } from 'react'
import data from '../data/houseLoot.json'

/** What the hen has brought home: how many of each item, keyed `house/id` (e.g. `chloe/eggs`). */
export type Inventory = Record<string, number>

export const STORAGE_KEY = 'midnight-mischief.inventory.v1'

/** Every key that exists in the game, so anything else found in storage (old names, tampering) is dropped. */
const known = new Set<string>(
  (data as { key: string; tiers: Record<string, { id: string }[]> }[]).flatMap((h) =>
    Object.values(h.tiers).flatMap((items) => items.map((i) => `${h.key}/${i.id}`)),
  ),
)

export const itemKey = (houseKey: string, id: string) => `${houseKey}/${id}`
export const isKnown = (key: string) => known.has(key)

/** Reads what is stored. Missing, unreadable or malformed storage is an empty inventory, never an error. */
export function parseInventory(raw: string | null): Inventory {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as { items?: Record<string, unknown> }
    const out: Inventory = {}
    for (const [key, count] of Object.entries(parsed?.items ?? {})) {
      if (known.has(key) && typeof count === 'number' && Number.isFinite(count) && count >= 1) out[key] = Math.floor(count)
    }
    return out
  } catch {
    return {}
  }
}

/** One more of an item: a new object, the old one is left alone. */
export function withLoot(inv: Inventory, key: string): Inventory {
  return known.has(key) ? { ...inv, [key]: (inv[key] ?? 0) + 1 } : inv
}

/** How many different items are held, and how many exist, over some part of the catalogue. */
export function progress(inv: Inventory, keys: string[]): { have: number; total: number } {
  return { have: keys.filter((k) => (inv[k] ?? 0) > 0).length, total: keys.length }
}

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

let current: Inventory | null = null
const listeners = new Set<() => void>()
const counted = new WeakSet<object>()

export function getInventory(): Inventory {
  if (current === null) current = parseInventory(storage()?.getItem(STORAGE_KEY) ?? null)
  return current
}

/**
 * Notes a win once: `win` is the game's result object, so the same result can never be counted twice, and a
 * slip (which has no result) never reaches here. Returns how many of the item are now held.
 */
export function recordWin(win: object, houseKey: string, id: string): number {
  const key = itemKey(houseKey, id)
  if (counted.has(win) || !known.has(key)) return getInventory()[key] ?? 0
  counted.add(win)
  current = withLoot(getInventory(), key)
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify({ version: 1, items: current }))
  } catch {
    // Storage full or blocked: the session still counts, it just will not survive a refresh.
  }
  listeners.forEach((l) => l())
  return current[key]
}

export const subscribeInventory = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const useInventory = () => useSyncExternalStore(subscribeInventory, getInventory)

/** Forgets the in-memory copy so the next read goes back to storage (tests). */
export function resetInventoryCache() {
  current = null
}

/** The inventory screen itself: open or not, and whether the result card is up (the other place it can be opened from). */
let ui: { open: boolean; cardUp: boolean; /** `house/id` of the item whose detail is shown, or null. */ detail: string | null } = { open: false, cardUp: false, detail: null }
const uiListeners = new Set<() => void>()
const setUi = (next: Partial<typeof ui>) => {
  ui = { ...ui, ...next }
  uiListeners.forEach((l) => l())
}
export const getInventoryUi = () => ui
export const inventoryUi = {
  open: () => setUi({ open: true }),
  // Closing the inventory also closes any detail: it always comes back to the grid, never to a stale card.
  close: () => setUi({ open: false, detail: null }),
  toggle: () => setUi(ui.open ? { open: false, detail: null } : { open: true }),
  /** Look at one item; only items already held can be looked at. */
  showDetail: (key: string) => setUi((getInventory()[key] ?? 0) > 0 ? { detail: key } : {}),
  closeDetail: () => setUi({ detail: null }),
  setCardUp: (cardUp: boolean) => setUi({ cardUp }),
}
export const useInventoryUi = () =>
  useSyncExternalStore(
    (l) => {
      uiListeners.add(l)
      return () => void uiListeners.delete(l)
    },
    getInventoryUi,
  )
