import { useSyncExternalStore } from 'react'

/**
 * Which part of the experience is on screen. The valley (landing, hold, release) is the first; after the
 * light locks on a house the camera dives toward it and the chimney (scene 2) takes over. One chimney
 * serves every house: the house only chooses the light and, for now, a placeholder difficulty.
 */
export type Stage = 'valley' | 'diving' | 'chimney'

export type StageState = {
  stage: Stage
  /** House the light locked on (an id from windows.json), or -1. */
  house: number
  /** Where that house is on screen when the dive starts, in px: the soot closes over this point. */
  diveCenter: { x: number; y: number }
  /** Dive progress 0..1 while diving. */
  dive: number
}

let state: StageState = { stage: 'valley', house: -1, diveCenter: { x: 0, y: 0 }, dive: 0 }
const listeners = new Set<() => void>()

function set(next: Partial<StageState>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

export const getStage = () => state
export const subscribeStage = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useStage = () => useSyncExternalStore(subscribeStage, getStage)

export const stageEvents = {
  /** The light locked on a house: start the dive toward it. */
  startDive: (house: number, center: { x: number; y: number }) => {
    if (state.stage !== 'valley') return
    set({ stage: 'diving', house, diveCenter: center, dive: 0 })
  },
  setDive: (dive: number) => {
    if (state.stage === 'diving') state = { ...state, dive }
  },
  /** Straight into the chimney, for the debug entry and for when the dive is done. */
  enterChimney: (house = state.house) => set({ stage: 'chimney', house, dive: 1 }),
  /** Back to the valley, ready for another go. */
  leaveChimney: () => set({ stage: 'valley', house: -1, dive: 0 }),
}

/** `?scene=2` opens the old chimney prototype directly (not part of the main flow); `&house=N`, `&gift=N`, `&debug=1` and `&noise=0.8` tune it. */
export function readDebug(search: string) {
  const q = new URLSearchParams(search)
  const num = (key: string) => (q.has(key) && Number.isFinite(Number(q.get(key))) ? Number(q.get(key)) : null)
  return {
    scene2: q.get('scene') === '2',
    /** `?scene=rhythm` opens the rhythm pull lab on its own. */
    rhythm: q.get('scene') === 'rhythm',
    house: num('house'),
    gift: num('gift'),
    panel: q.get('debug') === '1',
    noise: num('noise'),
    /**
     * The dive from a locked house into the rooftop is part of the main flow. `?dive=0` switches it off, to look at
     * the valley alone.
     */
    dive: q.get('dive') !== '0',
    difficulty: num('difficulty'),
  }
}
