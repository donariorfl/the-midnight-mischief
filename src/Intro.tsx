import { type CSSProperties, useEffect, useRef, useState } from 'react'
import dots from './assets/dots.svg?no-inline'
import logo from './assets/logo-tm.svg?no-inline'
import { Cta } from './Cta'
import { loadEvents, useReadiness } from './lib/loadState'
import { readDebug } from './lib/stage'
import { prefetchChimney } from './chimney/assets'
import { startSoot } from './soot'
import { isReady, nextDisplayed, percent } from './lib/readiness'
import { live } from './scene/ritualState'
import './intro.css'

/** No progress at all for this long means something is stuck, not slow. */
export const STALL_MS = 30_000
/** How long the finished 100 stays on screen before the landing takes over. */
export const HOLD_100_MS = 700
/** The loader's opening light takes this long; it leaves the page after. */
export const LOADER_LEAVE_MS = 2700
const LEAVE_MS = 1800
const LEAVE_MS_CALM = 200

function Logo() {
  return <img className="loader-logo" src={logo} width={114} height={135.306} alt="The Midnight Mischief logo" />
}

const DIGITS = '0123456789'.split('')

/** One column of an odometer: the digits stand in a strip that slides to show the current one. */
function Digit({ digit }: { digit: number }) {
  return (
    <span className="digit">
      <span className="digit-strip" style={{ transform: `translateY(${-digit * 10}%)` }}>
        {DIGITS.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </span>
    </span>
  )
}

/** The percentage with rolling digits. Columns are keyed from the right, so the units keep their column. */
function RollingPercent({ value }: { value: number }) {
  const digits = String(value).split('').reverse()
  return (
    <span className="rolling" aria-hidden="true">
      {digits.map((d, i) => <Digit key={i} digit={Number(d)} />).reverse()}
      <span className="rolling-sign">%</span>
    </span>
  )
}

/**
 * The number on screen: starts at 0 on the first paint and chases the real progress without passing it.
 * Reduced motion shows the real number as it is, no chase.
 */
function useDisplayedPercent(real: number): number {
  const [shown, setShown] = useState(0)
  const goal = useRef(real)
  goal.current = real
  const value = useRef(0)

  useEffect(() => {
    if (live.calm) {
      setShown(real)
      return
    }
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      // rAF timestamps can be a hair older than performance.now(): never let time run backwards.
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      const next = nextDisplayed(value.current, goal.current, dt)
      if (next !== value.current) {
        value.current = next
        setShown(Math.floor(next))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [real])

  return shown
}

function Loader({ shown, failure, leaving }: { shown: number; failure: string | null; leaving: boolean }) {
  return (
    <div className={`loader${leaving ? ' is-leaving' : ''}`} role="status">
      <div className="loader-mark">
        <Logo />
        {failure ? (
          <div className="loader-failed">
            <p>Loading failed. Check your connection and try again.</p>
            <p className="loader-detail">{failure}</p>
            <Cta onClick={() => window.location.reload()}>Reload</Cta>
          </div>
        ) : (
          <p
            className="loader-percent"
            role="progressbar"
            aria-label="Loading"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={shown}
            aria-valuetext={`${shown}%`}
          >
            <span className="sr-only">{shown}%</span>
            <RollingPercent value={shown} />
          </p>
        )}
      </div>
    </div>
  )
}

/** One span per letter so each can come into focus on its own beat. `from` offsets the running index. */
function Letters({ text, from }: { text: string; from: number }) {
  return (
    <>
      {[...text].map((letter, i) => (
        <span key={i} className="letter" style={{ '--i': from + i } as CSSProperties}>
          {letter}
        </span>
      ))}
    </>
  )
}

function Words({ text, from }: { text: string; from: number }) {
  return (
    <>
      {text.split(' ').map((word, i) => (
        <span key={i} className="word" style={{ '--i': from + i } as CSSProperties}>
          {word}
        </span>
      ))}
    </>
  )
}

const TITLE_LINES = ['The', 'Midnight', 'Mischief']

/** The title drawn once per light layer, so every layer reveals letter for letter together. */
function TitleLines() {
  let index = 0
  return (
    <>
      {TITLE_LINES.map((line) => {
        const from = index
        index += line.length
        return (
          <span key={line} className="line">
            <Letters text={line} from={from} />
          </span>
        )
      })}
    </>
  )
}

function Landing({ leaving, onEnter }: { leaving: boolean; onEnter: () => void }) {
  const root = useRef<HTMLElement>(null)

  // The cursor leaves soot on the headline and the small copy. Off for reduced motion, and once leaving.
  useEffect(() => {
    if (live.calm || leaving || !root.current) return
    return startSoot(root.current)
  }, [leaving])

  return (
    <main ref={root} className={`landing${leaving ? ' is-leaving' : ''}`}>
      <div className="landing-title">
        <div className="title-stack">
          {/* Light spilling onto the snow around the letters. */}
          <div className="title-haze" aria-hidden="true" />
          <div className="title-bloom" aria-hidden="true">
            <TitleLines />
          </div>
          <div className="title-eroded">
            <div className="title-glow" aria-hidden="true">
              <TitleLines />
            </div>
            <h1 className="title" aria-label="The Midnight Mischief">
              <span aria-hidden="true" className="title-letters">
                <TitleLines />
              </span>
            </h1>
            <div className="title-sheen" aria-hidden="true">
              <TitleLines />
            </div>
          </div>
        </div>
        <div className="title-dots-wrap">
          <img className="title-dots" src={dots} width={56} height={15.385} alt="" />
        </div>
      </div>
      <p className="landing-copy">
        <span className="copy-left" aria-label="WE MADE THE NAUGHTY LIST">
          <Words text="WE MADE THE NAUGHTY LIST" from={0} />
        </span>
        <span className="copy-right" aria-label="GOOD THING THEY’RE ASLEEP">
          <Words text="GOOD THING THEY’RE ASLEEP" from={5} />
        </span>
      </p>
      <Cta className="landing-cta" onClick={onEnter} disabled={leaving}>
        Enter the experience
      </Cta>
    </main>
  )
}

/** Loader first, then the landing once the experience is really ready, then out of the way. */
export function Intro() {
  const readiness = useReadiness()
  const realReady = isReady(readiness)
  const shown = useDisplayedPercent(percent(readiness))
  // The landing waits for the count to arrive: the display lags the truth, it never leads it.
  const counted = realReady && shown >= 100
  // ...and 100 gets a beat of its own on screen before anything covers it.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!counted) return
    const timer = setTimeout(() => setHeld(true), live.calm ? 0 : HOLD_100_MS)
    return () => clearTimeout(timer)
  }, [counted])
  const ready = counted && held
  const [phase, setPhase] = useState<'gate' | 'leaving' | 'gone'>('gate')
  const [loaderGone, setLoaderGone] = useState(false)

  useEffect(() => {
    if (realReady || readiness.failure) return
    const timer = setTimeout(() => loadEvents.failed('Loading stopped making progress.'), STALL_MS)
    return () => clearTimeout(timer)
  }, [realReady, readiness.failure, readiness.shown])

  // The loader fades out once the landing is up behind it, then leaves the page.
  useEffect(() => {
    if (!ready) return
    live.arriving = true
    const timer = setTimeout(() => setLoaderGone(true), LOADER_LEAVE_MS)
    return () => clearTimeout(timer)
  }, [ready])

  useEffect(() => {
    if (phase !== 'leaving') return
    const timer = setTimeout(() => setPhase('gone'), live.calm ? LEAVE_MS_CALM : LEAVE_MS)
    return () => clearTimeout(timer)
  }, [phase])

  if (phase === 'gone') return null

  return (
    <div className={`intro${phase === 'leaving' ? ' is-leaving' : ''}`}>
      {ready && (
        <Landing
          leaving={phase === 'leaving'}
          onEnter={() => {
            // From here the globe answers to the visitor.
            live.entered = true
            // Only when the dive is switched on (?dive=1): scene 2's files are warmed in the background a little
            // later. Not part of the loader's readiness, and nothing claims it is loaded.
            if (readDebug(window.location.search).dive) window.setTimeout(prefetchChimney, 5000)
            setPhase('leaving')
          }}
        />
      )}
      {!loaderGone && <Loader shown={shown} failure={readiness.failure} leaving={ready} />}
    </div>
  )
}
