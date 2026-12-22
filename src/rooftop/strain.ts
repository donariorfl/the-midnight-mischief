import { type Chart, type Outcome, type Press, Session, WINDOWS } from '../lib/rhythm'

/**
 * The rope's strain: how close the hen is to slipping. Missing builds it; pulling on the beat eases it. If it
 * fills, the hen is not pulled up and the run is lost (and no reward is shown). There is no noise and no owner:
 * this is only about whether the pulling keeps up. Placeholder numbers, worked out with bots and meant to be tuned.
 *
 * Break-even is a miss rate of about 30%: a player who misses less than that tends to win, one who misses more
 * tends to lose, and four misses in a row always lose.
 */
export const STRAIN = {
  /** Added by a miss; a miss forgiven by the phrase's free pass adds less. */
  miss: 0.22,
  forgiven: 0.1,
  /** Added by a press with no pulse near it (mashing). */
  stray: 0.1,
  /** Taken off by a pull on the beat. */
  perfect: -0.12,
  good: -0.1,
  late: -0.04,
  /** The last pulls can no longer lose the run: the hen is already coming up (the strain is held just under full). */
  safeLast: 4,
  /** The run is lost when the strain reaches this. */
  lose: 1,
}

export function strainDelta(o: Outcome): number {
  if (o.stray) return STRAIN.stray
  if (o.letGo) return 0
  if (o.judgement === 'miss') return o.shielded ? STRAIN.forgiven : STRAIN.miss
  return STRAIN[o.judgement]
}

export function nextStrain(strain: number, o: Outcome, committed: boolean): number {
  const v = Math.max(0, strain + strainDelta(o))
  return committed ? Math.min(v, STRAIN.lose - 0.01) : Math.min(v, STRAIN.lose)
}

/** A whole run with the strain rules and no scene: for tuning with bots and for tests. */
export function playWithStrain(chart: Chart, presses: Press[]) {
  const session = new Session(chart, 'one')
  const n = chart.notes.length
  let strain = 0
  let lostAt = -1
  const apply = (outs: Outcome[], g: number) => {
    for (const o of outs) {
      if (lostAt >= 0) return
      strain = nextStrain(strain, o, g >= chart.notes[n - STRAIN.safeLast].time)
      if (strain >= STRAIN.lose) lostAt = o.note ? o.note.id : session.log.length
    }
  }
  // The clock ticks through the whole song, so a note nobody pulled for is judged when its window passes, in order.
  type Step = { t: number; press?: Press }
  const steps: Step[] = [
    ...presses.map((press) => ({ t: press.t, press })),
    ...chart.notes.map((note) => ({ t: note.time + WINDOWS.late + 0.001 })),
  ].sort((a, b) => a.t - b.t)
  for (const step of steps) {
    if (lostAt >= 0) break
    apply(session.update(step.t), step.t)
    if (lostAt >= 0 || !step.press) continue
    if (step.press.kind === 'press') apply([session.press('L', step.t)], step.t)
    else session.release('L', step.t)
  }
  return { won: lostAt < 0, lostAt, strain, session }
}
