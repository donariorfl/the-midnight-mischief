export type Quality = { snowCount: number; maxDpr: number; effects: boolean }

/** effects: cursor shadows and bloom. */
export function pickQuality(device: { width: number; coarsePointer: boolean; cores: number }): Quality {
  const light = (device.coarsePointer && device.width < 900) || device.cores <= 4
  return light
    ? { snowCount: 2500, maxDpr: 1.5, effects: false }
    : { snowCount: 7000, maxDpr: 2, effects: true }
}
