import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Cta } from './Cta'
import deploy from './assets/tutorial/deploy.jpg'
import hold from './assets/tutorial/hold.jpg'
import pull from './assets/tutorial/pull.jpg'
import rarity from './assets/tutorial/rarity.jpg'
import { forcedTutorial, hasSeenTutorial, markTutorialSeen, tutorialUi, useTutorialUi } from './lib/tutorial'
import { getStage, useStage } from './lib/stage'
import { live } from './scene/ritualState'
import { useEntered } from './useEntered'
import { useExit } from './useExit'
import './tutorial.css'

/** How long after Enter the walkthrough waits, so the entrance gets to play first. */
export const TUTORIAL_DELAY_MS = 2600
/** How long a slide takes to give way to the next. */
export const SLIDE_MS = 700

const TIERS = [
  ['Common', '#fff'],
  ['Rare', '#8fb8e0'],
  ['Epic', '#c39be6'],
  ['Legendary', '#f0c35a'],
] as const

const STEPS = [
  { title: 'Hold the glow', text: 'Hold the light, then let go to make a wish. It picks a rooftop.', image: hold, focus: '50% 70%' },
  { title: 'Send in Benjamin', text: 'Press Space to drop him down the chimney, then haul him back up.', image: deploy, focus: '50% 38%' },
  { title: 'Pull on the beat', text: 'Press Space when the pulse meets the ring.', image: pull, focus: '50% 50%' },
  { title: 'Perfect pulls, rarer loot', text: 'The more Perfects you land, the rarer the haul.', image: rarity, focus: '50% 50%' },
] as const

/** A line of words that each come out of a blur on their own beat, as the landing's copy does. */
function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((word, i) => (
        <span key={i} className="tutorial-word" style={{ '--i': i } as CSSProperties}>
          {word}
        </span>
      ))}
    </>
  )
}

/**
 * The first-visit walkthrough, four steps with a picture each. It is a modal: while it is up the valley does not
 * hear Space, clicks or I, and Esc skips it. Seen once, it never comes back (`?tutorial=1` forces it for review).
 */
export function Tutorial() {
  const entered = useEntered()
  const stage = useStage()
  const { open } = useTutorialUi()
  const mounted = useExit(open || null)
  const [step, setStep] = useState(0)
  // The slide being left stays on screen while the next one arrives, so one dissolves into the other.
  const [leaving, setLeaving] = useState<number | null>(null)
  const leaveTimer = useRef<number | undefined>(undefined)
  const go = (to: number) => {
    if (to === step) return
    window.clearTimeout(leaveTimer.current)
    if (live.calm) return setStep(to)
    setLeaving(step)
    setStep(to)
    leaveTimer.current = window.setTimeout(() => setLeaving(null), SLIDE_MS)
  }
  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])
  const dialog = useRef<HTMLDialogElement>(null)
  const forced = forcedTutorial(window.location.search)

  // First time after Enter, in the valley: wait for the entrance, then show it.
  useEffect(() => {
    if (!entered || stage.stage !== 'valley' || (hasSeenTutorial() && !forced)) return
    const timer = setTimeout(() => {
      if (live.entered && getStage().stage === 'valley') {
        setStep(0)
        tutorialUi.open()
      }
    }, live.calm ? 400 : TUTORIAL_DELAY_MS)
    return () => clearTimeout(timer)
  }, [entered, stage.stage, forced])

  // Opened again from the (?) button: always from the first step.
  useEffect(() => {
    if (open) {
      setLeaving(null)
      setStep(0)
    }
  }, [open])

  const finish = () => {
    markTutorialSeen()
    tutorialUi.close()
  }
  const last = STEPS.length - 1
  const next = () => (step >= last ? finish() : go(step + 1))
  const back = () => go(Math.max(0, step - 1))
  const actions = useRef({ next, back, finish })
  actions.current = { next, back, finish }

  useLayoutEffect(() => {
    const el = dialog.current
    if (!mounted || !el) return
    el.showModal()
    el.focus({ preventScroll: true })
    return () => el.close()
  }, [mounted])

  // Capture phase, before the valley's hold and the inventory's own keys: while this is up it owns the keyboard.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!dialog.current?.open) return
      const onButton = (event.target as HTMLElement | null)?.tagName === 'BUTTON'
      if (event.code === 'Escape') {
        actions.current.finish()
      } else if (event.code === 'Space' || event.code === 'Enter' || event.code === 'ArrowRight') {
        if (onButton && event.code !== 'ArrowRight') (event.target as HTMLElement).click()
        else actions.current.next()
      } else if (event.code === 'ArrowLeft') {
        actions.current.back()
      } else if (event.code !== 'Tab') {
        // I, and anything else: the page behind does not hear it.
      }
      if (event.code !== 'Tab') {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])

  if (!mounted) return null
  const current = STEPS[step]
  return (
    <dialog
      ref={dialog}
      className="tutorial"
      data-closing={!open}
      aria-label="How to play"
      onCancel={(event) => {
        event.preventDefault()
        finish()
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="tutorial-stage">
        {/* Slides share one cell: the one leaving blurs out while the one arriving comes in out of focus. */}
        <div className="tutorial-slides">
          {[leaving, step].map((index) =>
            index === null ? null : (
              <Slide key={index} index={index} out={index === leaving && index !== step} />
            ),
          )}
        </div>
        <footer className="tutorial-foot">
          <button type="button" className="tutorial-quiet" onClick={finish}>
            Skip
          </button>
          <div className="tutorial-dots" aria-hidden="true">
            {STEPS.map((_, i) => (
              <i key={i} className={i === step ? 'is-now' : i < step ? 'is-done' : ''} />
            ))}
          </div>
          <div className="tutorial-go">
            {step > 0 && (
              <button type="button" className="tutorial-quiet" onClick={back}>
                Back
              </button>
            )}
            <Cta className="tutorial-next" onClick={next}>
              {step >= last ? 'Got it' : 'Next'}
            </Cta>
          </div>
        </footer>
      </div>
    </dialog>
  )
}

function Slide({ index, out }: { index: number; out: boolean }) {
  const slide = STEPS[index]
  const last = index === STEPS.length - 1
  return (
    <div className={`tutorial-slide${out ? ' is-out' : ''}`} aria-hidden={out} inert={out}>
      <div className="tutorial-shot">
        <img src={slide.image} alt="" draggable={false} style={{ objectPosition: slide.focus }} />
      </div>
      <div className="tutorial-eyebrow" aria-hidden="true">
        {String(index + 1).padStart(2, '0')} <i /> {String(STEPS.length).padStart(2, '0')}
      </div>
      <h2 className="tutorial-title" aria-label={slide.title}>
        <Words text={slide.title} />
      </h2>
      <p className="tutorial-text">{slide.text}</p>
      {/* On every slide so the height never changes between them; only the last one shows it. */}
      <ul className="tutorial-tiers" aria-label="Rarities" aria-hidden={!last} data-on={last}>
        {TIERS.map(([name, color], i) => (
          <li key={name} style={{ '--c': color, '--i': i } as CSSProperties}>
            <b aria-hidden="true" />
            {name}
          </li>
        ))}
      </ul>
    </div>
  )
}
