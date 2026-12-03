export type Quality = { snowCount: number; maxDpr: number }

export function pickQuality(device: { width: number; coarsePointer: boolean; cores: number }): Quality {
  const light = (device.coarsePointer && device.width < 900) || device.cores <= 4
  return light ? { snowCount: 2000, maxDpr: 1.5 } : { snowCount: 6000, maxDpr: 2 }
}
