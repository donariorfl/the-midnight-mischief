/**
 * The release: a breath in while the globe gathers, a flash that blinds, then the daze while the
 * eyes and head recover. Time is seconds from the moment the globe starts to melt; -10 means nothing
 * is happening.
 */
import { GATHER } from './motion'

export const DAZE_ENDS = 4.4

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/** How hard the lens is pushed: negative draws in, positive kicks out. */
export function burstPush(t: number): number {
  if (t <= -GATHER) return 0
  const inhale = -0.45 * smooth((t + GATHER) / (GATHER * 0.7)) * (1 - smooth((t + 0.06) / 0.14))
  const kick = t <= 0 ? 0 : 1.7 * (1 - Math.exp(-t * 9)) * Math.exp(-t * 3.4)
  return inhale + kick
}

/** How blinded the eye is, 0..1, at a distance (screen heights) from the globe. The shader matches. */
export function flashAmount(t: number, reach: number): number {
  return smooth((t + 0.04) / 0.18) * Math.exp(-Math.max(t - 0.16, 0) * (1.35 + reach * 1.6))
}

/** How dazed, 0..1: arrives as the white thins out, then wears off. */
export function dazeAmount(t: number): number {
  return smooth((t - 0.2) / 0.55) * Math.exp(-Math.max(t - 0.9, 0) * 0.62) * (1 - smooth((t - 3.1) / (DAZE_ENDS - 3.1)))
}
