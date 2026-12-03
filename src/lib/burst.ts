/**
 * The release: a breath in while the globe gathers (negative), a star and a jump to speed (positive).
 * Time is seconds from the moment the globe starts to melt; -10 means nothing is happening.
 */
import { GATHER } from './motion'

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
