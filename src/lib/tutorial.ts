import { useSyncExternalStore } from 'react'

/** The first-visit walkthrough: shown once after the first "Enter the experience", then remembered. */
export const TUTORIAL_KEY = 'midnight-mischief.tutorial.v1'

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

let seen: boolean | null = null

export function hasSeenTutorial(): boolean {
  if (seen === null) seen = storage()?.getItem(TUTORIAL_KEY) === '1'
  return seen
}

export function markTutorialSeen() {
  seen = true
  try {
    storage()?.setItem(TUTORIAL_KEY, '1')
  } catch {
    // Blocked storage: it will simply show again next visit.
  }
}

/** Tests only: forget the in-memory answer. */
export function resetTutorialCache() {
  seen = null
}

/** `?tutorial=1` shows it every time, for review. */
export const forcedTutorial = (search: string) => new URLSearchParams(search).get('tutorial') === '1'

let ui = { open: false }
const listeners = new Set<() => void>()
const set = (next: typeof ui) => {
  ui = next
  listeners.forEach((l) => l())
}
export const getTutorialUi = () => ui
export const tutorialUi = {
  open: () => set({ open: true }),
  close: () => set({ open: false }),
}
export const useTutorialUi = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    getTutorialUi,
  )
