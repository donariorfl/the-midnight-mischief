import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useExit } from '../useExit'
import { idleRitual } from '../lib/ritual'
import { stageEvents } from '../lib/stage'
import { live } from '../scene/ritualState'
import { houseProfile, houseTiers, itemModel, realLongestM } from '../lib/houseLoot'
import { HouseProfile } from './HouseProfile'
import { inventoryUi, recordWin } from '../lib/inventory'
import { type Outcome, OutcomeCard } from './OutcomeCard'
import { mountRooftopGame, type Mounted } from './mount'
import { closeRooftop, openRooftop, rooftopStage } from './runtime'
import { playEffect } from '../ambience/effects'
import './rooftop.css'

/** How much of the width the outcome card covers, as the scene's picture shift. */
const CARD_INSET = 0.14

export function leaveRooftop() {
  live.held = false
  live.ritual = idleRitual()
  stageEvents.leaveChimney()
}

/**
 * Scene 2 of the main flow: the rooftop, with the one-button groove game on it. The scene itself is built once
 * behind the loader (runtime.ts); this only shows it, mounts the game while it is open, and unmounts everything on
 * the way out. Escape or the Back button returns to the valley. It replaces the old chimney claw in the flow.
 */
type RooftopProps = { open: boolean; house: number; onLeave: () => void }

export function Rooftop({ open, house, onLeave }: RooftopProps) {
  // The stage resets its house immediately. Keep the same owner and loot visible during the exit.
  const shownHouse = useExit(open ? house : null)
  return shownHouse === null ? null : <RooftopContent open={open} house={shownHouse} onLeave={onLeave} />
}

function RooftopContent({ open, house, onLeave }: RooftopProps) {
  const [problem, setProblem] = useState<string | null>(null)
  const [deployed, setDeployed] = useState(false)
  /** The profile of the drawn house comes first; the game starts when the player moves on. */
  const [playing, setPlaying] = useState(false)
  /** What the last run came to; the card for it shows until the next run begins. */
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const profile = useExit(!playing || null)
  const card = useExit(outcome)
  const cue = useExit((playing && !deployed) || null)
  const leave = useRef(onLeave)
  leave.current = onLeave
  const scene = useRef<ReturnType<typeof openRooftop>>(null)
  const handle = useRef<Mounted | null>(null)

  // The scene is shown for as long as the rooftop is open, profile or game.
  useEffect(() => {
    if (!open) return
    setProblem(null)
    setDeployed(false)
    setPlaying(false)
    setOutcome(null)
    const opened = openRooftop()
    if (!opened || !rooftopStage()) {
      setProblem('The rooftop was not ready.')
      return
    }
    scene.current = opened
    // Until the first press the hen idles on the ledge: feed it the opening frame so it breathes.
    let frame = 0
    const t0 = performance.now()
    const idle = () => {
      frame = requestAnimationFrame(idle)
      if (handle.current?.game()) return
      opened.host.setFrame({ sceneTime: 0, clock: (performance.now() - t0) / 1000, strokes: [] })
    }
    frame = requestAnimationFrame(idle)
    const key = (event: KeyboardEvent) => {
      if (event.code === 'Escape') leave.current()
    }
    window.addEventListener('keydown', key)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', key)
      scene.current = null
      closeRooftop()
    }
  }, [open])

  // The game exists only while it is being played.
  useEffect(() => {
    const opened = scene.current
    const parent = rooftopStage()
    if (!open || !playing || !opened || !parent) return
    const mounted = mountRooftopGame(opened.host, {
      parent,
      tiers: houseTiers(house),
      onDrawn: (r) => {
        const owner = houseProfile(house)
        const url = owner ? itemModel(owner.key, r.item) : null
        void opened.host.setLoot?.(url, { longest: owner ? realLongestM(owner.key, r.item) : undefined })
      },
      noCard: true,
      onStart: () => {
        playEffect('release')
        setOutcome(null)
        mounted.setInset(0)
      },
      // The card sits on the right; the scene moves over a little so the hen stays clear of it.
      onResult: (r) => {
        playEffect('win')
        // Once per win (a slip never gets here): the item goes into the inventory, and the card says if it is new.
        const owner = houseProfile(house)
        const count = owner ? recordWin(r, owner.key, r.item) : 0
        setOutcome({ kind: 'win', result: r, count })
        mounted.setInset(CARD_INSET)
      },
      onFail: (f) => {
        playEffect('lose')
        setOutcome({ kind: 'slip', failure: f })
      },
    })
    handle.current = mounted
    const begun = () => setDeployed(true)
    const begunKey = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.code === 'Enter') begun()
    }
    window.addEventListener('keydown', begunKey)
    window.addEventListener('pointerdown', begun, { once: true })
    return () => {
      window.removeEventListener('keydown', begunKey)
      window.removeEventListener('pointerdown', begun)
      mounted.dispose()
      handle.current = null
    }
  }, [open, playing, house])

  // The result card is the second place the inventory can be opened from.
  useEffect(() => {
    inventoryUi.setCardUp(open && outcome !== null && !problem)
    return () => inventoryUi.setCardUp(false)
  }, [open, outcome, problem])

  const owner = houseProfile(house)
  // In the body, next to the stage: the app's own root has a stacking order of its own and would hide it.
  return createPortal(
    <div className="rooftop-ui" inert={!open}>
      <div className="rooftop-nav">
        <button className="rooftop-back" type="button" aria-label="Back to the village" onPointerDown={(event) => event.stopPropagation()} onClick={() => leave.current()}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M20 12H4m0 0 7-7m-7 7 7 7" />
          </svg>
        </button>
        {playing && house >= 0 && (
          <div className="rooftop-house" aria-label={owner ? `${owner.name}'s rooftop` : `House ${house}`}>
            <span className="rooftop-house-label">Rooftop</span>
            <span className="rooftop-house-name">{owner ? `${owner.name}’s` : `House ${house}`}</span>
          </div>
        )}
      </div>
      {!problem && profile && (
        <div className="rooftop-popup" inert={playing}>
          <HouseProfile house={house} onStart={() => setPlaying(true)} />
        </div>
      )}
      {card && !problem && (
        <div className="rooftop-popup" inert={!outcome}>
          <OutcomeCard outcome={card} house={house} onRetry={() => handle.current?.retry()} />
        </div>
      )}
      {cue && !problem && <div className="rooftop-cue" inert={deployed}>Press Space or click to deploy</div>}
      {problem && (
        <div className="rooftop-error">
          <div>{problem}</div>
        </div>
      )}
    </div>,
    document.body,
  )
}
