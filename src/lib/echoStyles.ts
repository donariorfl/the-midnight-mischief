/** Looks for the moment the globe is released. Temporary: kept until one is chosen. */

export const ECHO_STYLES = [
  { name: 'Bubbles', note: 'Glass shells with a thin rainbow edge', gift: true },
  { name: 'Pure', note: 'Thin white rings, clean and quiet', gift: false },
  { name: 'Ripple', note: 'No lines, the air ripples like water', gift: false },
  { name: 'Afterimage', note: 'The whole view repeats outward', gift: true },
  { name: 'Aurora', note: 'Soft coloured light with glitter', gift: false },
]

export function readStyle(saved: string | null): number {
  const value = Number(saved)
  return saved && Number.isInteger(value) && value >= 0 && value < ECHO_STYLES.length ? value : 0
}

const STORAGE = 'echo-style'

function stored(): string | null {
  try {
    return localStorage.getItem(STORAGE)
  } catch {
    return null
  }
}

/** Read by the scene every frame. */
export const echoChoice = { style: readStyle(stored()) }

export function chooseStyle(style: number): void {
  echoChoice.style = style
  try {
    localStorage.setItem(STORAGE, String(style))
  } catch {
    // Storage blocked: the choice lasts until reload.
  }
}
