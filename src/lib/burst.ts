/** Seconds the shatter hangs in near slow motion before flying apart: the hit that sells it. */
export const HIT_STOP = 0.14
const SLOW = 0.18

/** Time as the debris experiences it. */
export function burstClock(since: number): number {
  return since < HIT_STOP ? since * SLOW : HIT_STOP * SLOW + (since - HIT_STOP)
}
