/** Which release effect plays. Both are kept while the owner compares them. */

export const LOOKS = ['Warp', 'Flash']

export function readLook(saved: string | null): number {
  const value = Number(saved)
  return saved && Number.isInteger(value) && value >= 0 && value < LOOKS.length ? value : 0
}

/**
 * How blinded the eye is, 0..1, t seconds after the globe starts to melt, at a distance (in screen
 * heights) from it. The shader uses the same curve.
 */
export function flashAmount(t: number, reach: number): number {
  const x = Math.min(1, Math.max(0, (t + 0.04) / 0.18))
  const rise = x * x * (3 - 2 * x)
  return rise * Math.exp(-Math.max(t - 0.16, 0) * (1.35 + reach * 1.6))
}

const STORAGE = 'release-look'

function stored(): string | null {
  try {
    return localStorage.getItem(STORAGE)
  } catch {
    return null
  }
}

/** Read by the scene every frame. */
export const releaseChoice = { look: readLook(stored()) }

export function chooseLook(look: number): void {
  releaseChoice.look = look
  try {
    localStorage.setItem(STORAGE, String(look))
  } catch {
    // Storage blocked: the choice lasts until reload.
  }
}
