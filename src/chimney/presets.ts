/**
 * Per-house look for the one chimney. These are the five light presets the 3D track suggested for the
 * five gifts (chimney_manifest.json); using them per HOUSE is a placeholder mapping, not a decision.
 */
export type LightPreset = { color: string; intensity: number; flicker: number; drift: number; pulse: number }

export const PRESETS: LightPreset[] = [
  { color: '#ff9a4a', intensity: 1, flicker: 0.05, drift: 0, pulse: 0 },
  { color: '#8fb4ff', intensity: 0.6, flicker: 0, drift: 0.15, pulse: 0 },
  { color: '#ff7a2a', intensity: 0.9, flicker: 0.35, drift: 0, pulse: 0 },
  { color: '#7dffb0', intensity: 0.8, flicker: 0.1, drift: 0, pulse: 0 },
  { color: '#d070ff', intensity: 0.9, flicker: 0, drift: 0, pulse: 0.4 },
]

/** House id to a preset index and a placeholder difficulty: 0.85 for the first, up to 1.15. */
export function houseLook(houseIndex: number) {
  const i = ((houseIndex % PRESETS.length) + PRESETS.length) % PRESETS.length
  return { preset: PRESETS[i], difficulty: 0.85 + i * 0.075 }
}

/** Hook claw closed angles (pair A, pair B) per gift, from the manifest. Open is -0.85. */
export const CLAW_CLOSED: [number, number][] = [
  [-0.189, -0.189],
  [-0.668, 0.008],
  [-0.22, -0.22],
  [0.057, 0.057],
  [0.14, 0.14],
]
export const CLAW_OPEN = -0.85
