import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_TIERS,
  drawItem,
  drawTier,
  makeChart,
  type Pattern,
  type Mode,
  SKILLS,
  type Skill,
  simulate,
  type Tier,
  tierOdds,
} from '../lib/rhythm'
import { Synth } from './audio'
import { Run, type Settings } from './Run'
import './rhythm.css'

const KEY = 'rhythm-lab-settings'
const DEFAULTS: Settings = {
  mode: 'one',
  pattern: 'varied',
  bpm: 96,
  approach: 1.4,
  volumes: { master: 0.7, click: 0.5, hits: 0.7 },
  offsetMs: 0,
  showMs: true,
}

function load(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return saved ? { ...DEFAULTS, ...saved, volumes: { ...DEFAULTS.volumes, ...saved.volumes } } : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

type Screen = 'menu' | 'play' | 'results' | 'calibrate'
type Result = { G: number; flawless: boolean; counts: Record<string, number>; strays: number; bestStacks: number }

const pct = (n: number) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`

/** Tap along to a click and measure how late (or early) your presses land: the input latency of this machine. */
function Calibrate({ done }: { done: (ms: number | null) => void }) {
  const [text, setText] = useState('Press Space or click on every click you hear. Eight clicks.')
  const state = useRef<{ synth: Synth; clicks: number[]; taps: number[] } | null>(null)
  const start = useCallback(() => {
    const synth = new Synth({ master: 0.7, click: 0.9, hits: 0 })
    const at0 = synth.ctx.currentTime + 1
    const clicks = Array.from({ length: 8 }, (_, i) => at0 + i * 0.6)
    clicks.forEach((t) => synth.click(t, 'beat'))
    state.current = { synth, clicks, taps: [] }
    setText('Listening… tap with the clicks.')
    window.setTimeout(
      () => {
        const s = state.current
        if (!s) return
        const errors = s.taps
          .map((t) => t - s.clicks.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)))
          .filter((e) => Math.abs(e) < 0.3)
        s.synth.close()
        state.current = null
        if (errors.length < 4) {
          setText('Too few taps heard. Try again.')
          return
        }
        errors.sort((a, b) => a - b)
        const median = errors[Math.floor(errors.length / 2)]
        const ms = Math.round(median * 1000)
        setText(`Measured ${ms > 0 ? '+' : ''}${ms} ms (positive = you land late). Apply it.`)
        done(ms)
      },
      1000 + 8 * 600 + 600,
    )
  }, [done])
  useEffect(() => {
    const tap = () => {
      const s = state.current
      if (s) s.taps.push(s.synth.ctx.currentTime)
    }
    const key = (e: KeyboardEvent) => e.code === 'Space' && !e.repeat && tap()
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', tap)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', tap)
      state.current?.synth.close()
    }
  }, [])
  return (
    <div className="calibrate">
      <p>{text}</p>
      <button type="button" className="chip" onClick={start}>
        Start the clicks
      </button>
    </div>
  )
}

export default function Lab() {
  const query = useMemo(() => new URLSearchParams(window.location.search), [])
  const debug = query.get('debug') === '1'
  const [settings, setSettings] = useState<Settings>(() => {
    const s = load()
    if (query.get('mode') === 'one' || query.get('mode') === 'two') s.mode = query.get('mode') as Mode
    if (query.get('pattern') === 'steady' || query.get('pattern') === 'varied')
      s.pattern = query.get('pattern') as Pattern
    return s
  })
  const [tiers, setTiers] = useState<Tier[]>(DEFAULT_TIERS)
  const [flawlessBonus, setFlawlessBonus] = useState(1)
  const [screen, setScreen] = useState<Screen>('menu')
  const [result, setResult] = useState<Result | null>(null)
  const [drawn, setDrawn] = useState<{ tier: number; item: string } | null>(null)
  const [notice, setNotice] = useState('')
  const [paused, setPaused] = useState(false)
  const [botName, setBotName] = useState<string | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const run = useRef<Run | null>(null)

  const patch = (next: Partial<Settings>) =>
    setSettings((s) => {
      const merged = { ...s, ...next }
      try {
        localStorage.setItem(KEY, JSON.stringify(merged))
      } catch {
        // Settings just do not persist.
      }
      return merged
    })

  useEffect(() => run.current?.setVolumes(settings.volumes), [settings.volumes])

  const chart = useMemo(
    () => makeChart({ bpm: settings.bpm, pattern: settings.pattern }),
    [settings.bpm, settings.pattern],
  )
  const sims = useMemo(
    () => SKILLS.map((skill) => ({ skill, ...simulate(chart, settings.mode, skill, tiers, flawlessBonus, 1500, 11) })),
    [chart, settings.mode, tiers, flawlessBonus],
  )

  const finish = useCallback(() => {
    const r = run.current
    if (!r) return
    const res = r.session.result()
    const odds = tierOdds(res.G, tiers, res.flawless, flawlessBonus)
    const tier = drawTier(odds, Math.random())
    setDrawn(drawItem(tiers, tier, Math.random()))
    setResult(res)
    r.stop()
    run.current = null
    setScreen('results')
  }, [tiers, flawlessBonus])

  const begin = useCallback(
    async (bot: Skill | null = null) => {
      if (!canvas.current) return
      run.current?.stop()
      setNotice('')
      setPaused(false)
      setBotName(bot?.name ?? null)
      setScreen('play')
      const r = await Run.start(canvas.current, settings, bot, Math.floor(Math.random() * 1e6))
      r.onFinish = finish
      r.onPause = setPaused
      run.current = r
      if (r.audioBlocked) setNotice('Audio is unavailable here: you get the visual metronome only.')
      if (debug)
        (window as unknown as { __rhythm: unknown }).__rhythm = {
          run: r,
          chart: r.chart,
          session: r.session,
          now: () => r.clock.now(),
        }
    },
    [settings, finish, debug],
  )

  useEffect(() => {
    // `?autostart=1&bot=average` starts a bot run at once, for headless checks.
    if (query.get('autostart') !== '1') return
    const bot = SKILLS.find((s) => s.name.toLowerCase() === query.get('bot'))
    void begin(bot ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => () => run.current?.stop(), [])

  const odds = result ? tierOdds(result.G, tiers, result.flawless, flawlessBonus) : []
  const baseOdds = tierOdds(0, tiers)

  return (
    <div className="rhythm">
      <canvas ref={canvas} className="rhythm-canvas" />
      {screen === 'play' && (
        <div className="rhythm-top">
          <span>{botName ? `Bot: ${botName}` : settings.mode === 'one' ? 'One button' : 'Two hands'}</span>
          <span>
            {settings.pattern === 'varied' ? 'Varied' : 'Steady'} · {settings.bpm} BPM
          </span>
          <button type="button" className="chip" onClick={() => run.current?.pause()}>
            Pause (P)
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => {
              run.current?.stop()
              run.current = null
              setScreen('menu')
            }}
          >
            Quit
          </button>
        </div>
      )}
      {notice && screen === 'play' && <p className="rhythm-notice">{notice}</p>}
      {screen === 'menu' && (
        <div className="panel">
          <h1>Rhythm pull lab</h1>
          <p className="lede">
            Temporary prototype to judge the feel. Pulses travel down the rope toward the gloves; pull when a pulse
            meets its ring. The tiers, weights and items below are placeholders, not decisions.
          </p>
          <div className="grid">
            <fieldset>
              <legend>Input</legend>
              {query.get('mode') === 'two' ? (
                <>
                  <label>
                    <input type="radio" checked={settings.mode === 'one'} onChange={() => patch({ mode: 'one' })} /> One
                    button (Space, Enter or click)
                  </label>
                  <label>
                    <input type="radio" checked={settings.mode === 'two'} onChange={() => patch({ mode: 'two' })} /> Two
                    hands (experiment: Z / ← / F and X / → / J, or click the left and right half)
                  </label>
                </>
              ) : (
                <p className="small">
                  One button: Space, Enter or a click, all equal. The challenge is the timing and the pattern, not which
                  hand. (A two-hand experiment is still there with ?mode=two.)
                </p>
              )}
            </fieldset>
            <fieldset>
              <legend>Pattern</legend>
              <label>
                <input
                  type="radio"
                  checked={settings.pattern === 'steady'}
                  onChange={() => patch({ pattern: 'steady' })}
                />{' '}
                Steady (a pull on every beat)
              </label>
              <label>
                <input
                  type="radio"
                  checked={settings.pattern === 'varied'}
                  onChange={() => patch({ pattern: 'varied' })}
                />{' '}
                Varied (quick pairs, off-beats and long heaves)
              </label>
            </fieldset>
            <fieldset>
              <legend>Feel</legend>
              <label>
                Tempo {settings.bpm} BPM
                <input
                  type="range"
                  min={70}
                  max={130}
                  value={settings.bpm}
                  onChange={(e) => patch({ bpm: +e.target.value })}
                />
              </label>
              <label>
                How early you can read a pulse: {settings.approach.toFixed(1)} s
                <input
                  type="range"
                  min={0.8}
                  max={2.4}
                  step={0.1}
                  value={settings.approach}
                  onChange={(e) => patch({ approach: +e.target.value })}
                />
              </label>
              <label className="row">
                <input
                  type="checkbox"
                  checked={settings.showMs}
                  onChange={(e) => patch({ showMs: e.target.checked })}
                />{' '}
                Show early / late in ms
              </label>
            </fieldset>
            <fieldset>
              <legend>Sound (synthesised, no melody)</legend>
              {(['master', 'click', 'hits'] as const).map((k) => (
                <label key={k}>
                  {k === 'master' ? 'Master' : k === 'click' ? 'Metronome tick' : 'Hit sounds'}{' '}
                  {Math.round(settings.volumes[k] * 100)}%
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.volumes[k]}
                    onChange={(e) => patch({ volumes: { ...settings.volumes, [k]: +e.target.value } })}
                  />
                </label>
              ))}
              <label>
                Input latency {settings.offsetMs} ms
                <input
                  type="range"
                  min={-150}
                  max={250}
                  value={settings.offsetMs}
                  onChange={(e) => patch({ offsetMs: +e.target.value })}
                />
              </label>
              <button type="button" className="chip" onClick={() => setScreen('calibrate')}>
                Measure my latency
              </button>
            </fieldset>
          </div>
          <details>
            <summary>Rarity odds (placeholder numbers, editable)</summary>
            <p className="small">
              Chance of a tier at score G = base × e^(k × G), then shared out so they add to 100%. A higher k grows with
              a better score. Every tier stays possible at every score: a perfect run gives the best chance, not a
              guarantee.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Tier</th>
                  <th>base</th>
                  <th>k</th>
                  <th>G 40%</th>
                  <th>G 70%</th>
                  <th>G 100%</th>
                </tr>
              </thead>
              <tbody>
                {tiers.map((t, i) => (
                  <tr key={t.name}>
                    <td>{t.name}</td>
                    <td>
                      <input
                        type="number"
                        value={t.base}
                        min={0}
                        step={1}
                        onChange={(e) =>
                          setTiers(tiers.map((x, j) => (j === i ? { ...x, base: Math.max(0, +e.target.value) } : x)))
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        value={t.k}
                        step={0.1}
                        onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, k: +e.target.value } : x)))}
                      />
                    </td>
                    {[0.4, 0.7, 1].map((g) => (
                      <td key={g}>{pct(tierOdds(g, tiers)[i])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <label className="row">
              Flawless bonus on the top two tiers (×){' '}
              <input
                type="number"
                min={1}
                step={0.05}
                value={flawlessBonus}
                onChange={(e) => setFlawlessBonus(Math.max(1, +e.target.value))}
              />
            </label>
            <button type="button" className="chip" onClick={() => (setTiers(DEFAULT_TIERS), setFlawlessBonus(1))}>
              Reset odds
            </button>
          </details>
          <details open>
            <summary>What players of each skill would get (1500 simulated plays each)</summary>
            <table>
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Mean G</th>
                  <th>Flawless</th>
                  {tiers.map((t) => (
                    <th key={t.name}>{t.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sims.map((s) => (
                  <tr key={s.skill.name}>
                    <td>{s.skill.name}</td>
                    <td>{pct(s.meanG)}</td>
                    <td>{pct(s.flawlessRate)}</td>
                    {s.share.map((x, i) => (
                      <td key={i}>{pct(x)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          <div className="actions">
            <button type="button" className="chip primary" onClick={() => void begin(null)}>
              Play
            </button>
            {SKILLS.map((s) => (
              <button key={s.name} type="button" className="chip" onClick={() => void begin(s)}>
                Watch a {s.name.toLowerCase()} bot
              </button>
            ))}
          </div>
        </div>
      )}
      {screen === 'calibrate' && (
        <div className="panel narrow">
          <h1>Measure latency</h1>
          <Calibrate done={(ms) => ms !== null && patch({ offsetMs: ms })} />
          <button type="button" className="chip" onClick={() => setScreen('menu')}>
            Back
          </button>
        </div>
      )}
      {screen === 'results' && result && drawn && (
        <div className="panel narrow">
          <h1>{result.flawless ? 'Flawless' : 'Done'}</h1>
          <p className="big">Groove {pct(result.G)}</p>
          <p className="small">
            Perfect {result.counts.perfect} · Good {result.counts.good} · Late {result.counts.late} · Miss{' '}
            {result.counts.miss} · Off beat {result.strays} · Best stacks {result.bestStacks}
          </p>
          <table>
            <thead>
              <tr>
                <th>Tier</th>
                <th>Your odds</th>
                <th>At G = 0</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((t, i) => (
                <tr key={t.name} className={i === drawn.tier ? 'hit' : ''}>
                  <td>{t.name}</td>
                  <td>{pct(odds[i])}</td>
                  <td>{pct(baseOdds[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="drawn">
            Drawn: <strong>{tiers[drawn.tier].name}</strong> · {drawn.item}
          </p>
          <p className="small">
            Placeholder: the draw is one random roll with the odds above, then a random pick from that tier's
            placeholder pool. Nothing here is a story, a prize or a rule.
          </p>
          <div className="actions">
            <button type="button" className="chip primary" onClick={() => void begin(null)}>
              Play again
            </button>
            <button type="button" className="chip" onClick={() => setScreen('menu')}>
              Settings
            </button>
          </div>
        </div>
      )}
      {paused && screen === 'play' && <span className="sr-only">Paused</span>}
    </div>
  )
}
